"use server";

import { revalidatePath } from "next/cache";
import type { Prisma } from "@prisma/client";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { buildInvoiceDraft, computeManualStaff, statementBillableExTax, type StatementSnapshot } from "@/lib/invoice-draft";
import { normName, otherClientContracts, recipientPresetsOf, type BillingTerms } from "@/lib/billing-terms";
import { buildInvoiceLines, manualUnitExTax } from "@/lib/invoice-lines";
import { monthEndOf, nextMonthEnd, splitEmails } from "@/lib/invoice-defaults";
import { DEFAULT_EXTRA_INVOICE_NOTE, INVOICE_KIND_EXTRA, extraInvoiceNumber, extraSubject, isExtraInvoice } from "@/lib/invoice-kind";
import { createCorrectionDraft } from "@/lib/invoice-correction";
import { approveDraftInvoice, previewInvoiceMail, resendSentInvoice, sendApprovedInvoice } from "@/lib/invoice-send";
import { buildManualStaffNoShift, validateExternalStaffName, validateManualStaffNoShift } from "@/lib/invoice-manual-staff";
import { addTax, computeInvoiceTotals, splitInclusiveTax } from "@/lib/billing";

export type CreateDraftResult = { ok: true; id: string } | { ok: false; error: string };

// 下書き作成。業務上のエラー(承認済みの稼働依頼がない等)は画面に例外を投げず、メッセージで返す。
export async function createInvoiceDraft(formData: FormData): Promise<CreateDraftResult> {
  await requireAdmin();
  const clientId = String(formData.get("clientId") || "");
  const yearMonth = String(formData.get("yearMonth") || "");
  // 請求先(店舗): 取引先に店舗が登録されているときは、選んだ店舗(空=会社あて)。店舗を選ばずに作ると、宛名・送信先が入らないので、選び忘れを防ぐ。
  const branchRaw = String(formData.get("branch") || "").trim();
  const noBranch = branchRaw === "__NONE__"; // 「店舗を指定しない(会社あて)」
  const branch = noBranch ? "" : branchRaw;
  try {
    if (!branch && !noBranch && clientId) {
      const c = await prisma.client.findUnique({ where: { id: clientId }, select: { billingTerms: true } });
      if (recipientPresetsOf(c?.billingTerms as BillingTerms | null).length) {
        return { ok: false, error: "この取引先は店舗ごとに請求先が登録されています。請求先（店舗）を選んでください（会社あてで作る場合は「店舗を指定しない」を選びます）。" };
      }
    }
    const { id } = await buildInvoiceDraft(clientId, yearMonth, { carryOver: formData.get("carryOver") === "on", allowEmpty: true, branch: branch || null });
    revalidatePath("/admin/invoices");
    return { ok: true, id };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "請求下書きを作成できませんでした。" };
  }
}

// 別途請求(営業協力費など、スタッフの稼働とは別の請求)の下書きを、既存の取引先に新しく作る。
// 稼働分の請求とは別の請求として扱う(版管理・月初の自動作成・修正の引き継ぎに影響しない)。金額・品目の詳細は、作成後に「修正」画面で入力する。
export async function createExtraInvoice(formData: FormData): Promise<CreateDraftResult> {
  await requireAdmin();
  const clientId = String(formData.get("clientId") || "");
  const yearMonth = String(formData.get("yearMonth") || "");
  const label = String(formData.get("label") || "").trim();
  if (!clientId) return { ok: false, error: "取引先を選んでください。" };
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(yearMonth)) return { ok: false, error: "対象月を選んでください。" };
  if (!label) return { ok: false, error: "品目名を入力してください（例: 営業協力費）。" };
  if (label.length > 40) return { ok: false, error: "品目名は40文字以内で入力してください。" };
  try {
    const client = await prisma.client.findUnique({ where: { id: clientId }, select: { name: true } });
    if (!client) return { ok: false, error: "取引先が見つかりません。" };
    // 品目は手入力の1行(金額0円)で始める。0円のままでは承認・送付できない。内訳書(スタッフの稼働表)は付けない。
    const statement: StatementSnapshot = {
      clientName: client.name,
      yearMonth,
      staff: [],
      clientExtras: [],
      manualLines: [{ label, quantity: 1, unitPriceExTax: 0 }],
      manualTaxMode: "EX",
      manualShowAttendance: false,
    };
    const lines = buildInvoiceLines(statement, false);
    const created = await prisma.invoice.create({
      data: {
        clientId,
        yearMonth,
        invoiceNumber: extraInvoiceNumber(yearMonth),
        revision: 1,
        kind: INVOICE_KIND_EXTRA,
        ...computeInvoiceTotals(lines),
        statement: statement as object,
        subject: extraSubject(yearMonth, label),
        note: DEFAULT_EXTRA_INVOICE_NOTE,
        lines: { create: lines },
      },
    });
    revalidatePath("/admin/invoices");
    return { ok: true, id: created.id };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "別途請求の下書きを作成できませんでした。" };
  }
}

export type ActionResult = { ok: true; message: string } | { ok: false; error: string };

// 請求書(下書き)の画面から、契約にいないスタッフを追加する。承認すると、この内容が取引先の契約に自動登録される。
// 請求書に書いた内容が正。月額は欠勤控除する前の税抜額。掛け持ちは可。他の取引先の契約と同じ店舗で重なる場合は追加しない。
export async function addStaffToDraft(
  id: string,
  input: { staffId: string; storeName: string; rateExTax: number; absenceDeduction: "YES" | "NO" }
): Promise<ActionResult> {
  await requireAdmin();
  const invoice = await prisma.invoice.findUnique({ where: { id }, select: { status: true, kind: true, clientId: true, yearMonth: true, statement: true } });
  if (!invoice) return { ok: false, error: "請求書が見つかりません。" };
  if (isExtraInvoice(invoice.kind)) return { ok: false, error: "別途請求にはスタッフを追加できません。" };
  if (invoice.status !== "DRAFT") return { ok: false, error: "スタッフを追加できるのは下書きの請求だけです。" };
  const snapshot = invoice.statement as unknown as StatementSnapshot | null;
  if (!snapshot) return { ok: false, error: "稼働明細書のデータがありません。請求下書きを作り直してください。" };

  const storeName = input.storeName.trim();
  if (!storeName) return { ok: false, error: "店舗名を入力してください。" };
  if (!Number.isInteger(input.rateExTax) || input.rateExTax <= 0) return { ok: false, error: "月額（税抜）は1以上の整数で入力してください。" };
  if (input.absenceDeduction !== "YES" && input.absenceDeduction !== "NO") return { ok: false, error: "欠勤控除の有無を選んでください。" };

  const person = await prisma.staff.findUnique({ where: { id: input.staffId }, select: { name: true } });
  if (!person) return { ok: false, error: "スタッフが見つかりません。" };
  if (snapshot.staff.some((s) => normName(s.name) === normName(person.name))) return { ok: false, error: `${person.name}さんはすでにこの請求に入っています。` };

  // 掛け持ちは可。ただし他の取引先の契約と同じ店舗で重なる場合は追加しない(二重請求を防ぐ)。
  const clients = await prisma.client.findMany({ select: { id: true, name: true, billingTerms: true } });
  const { others, conflict } = otherClientContracts(clients, invoice.clientId, invoice.yearMonth, person.name, storeName);
  if (conflict) return { ok: false, error: `${person.name}さんは他の取引先「${conflict}」の契約と、同じ店舗（${storeName}）で重なっているため、追加できません。契約を確認してください。` };

  const { staff, warnings } = await computeManualStaff(invoice.clientId, invoice.yearMonth, person.name, { storeName, rateExTax: input.rateExTax, absenceDeduction: input.absenceDeduction });
  if (!staff) return { ok: false, error: `${person.name}さんの${invoice.yearMonth}の稼働実績（出勤打刻のある、どの契約・稼働依頼にも入っていないシフト）がありません。` };

  const next: StatementSnapshot = {
    ...snapshot,
    staff: [...snapshot.staff, staff],
    warnings: [
      ...(snapshot.warnings ?? []),
      ...warnings,
      ...(others.length ? [`${staff.name}さんは他の取引先（${others.join("・")}）にも契約があります。追加した稼働日（${staff.dates.length}日）が、この取引先の分で合っているか確認してください。`] : []),
    ],
    // 追加したスタッフは「自動計算の元の値」にも入れる(次の作り直しで、手で直した項目と取り違えないため)。
    ...(snapshot.baseline
      ? { baseline: { ...snapshot.baseline, staff: [...snapshot.baseline.staff, { name: staff.name, dates: staff.dates, dayPlaces: staff.dayPlaces, serviceExTax: staff.serviceExTax, serviceCalc: staff.serviceCalc, travel: staff.travel }] } }
      : {}),
  };
  const unitPrice = statementBillableExTax(next);
  const totals = computeInvoiceTotals([{ quantity: 1, unitPriceExTax: unitPrice }]);
  const t = addTax(unitPrice);
  await prisma.$transaction([
    prisma.invoice.update({
      where: { id },
      data: { subtotalExTax: totals.subtotalExTax, taxAmount: totals.taxAmount, totalInclTax: totals.totalInclTax, statement: next },
    }),
    prisma.invoiceLine.deleteMany({ where: { invoiceId: id } }),
    prisma.invoiceLine.create({
      data: {
        invoiceId: id,
        sortOrder: 10,
        itemType: "SERVICE",
        label: "業務委託費一式",
        description: "内訳は別紙「稼働明細書」のとおり",
        unitPriceExTax: unitPrice,
        quantity: 1,
        subtotalExTax: unitPrice,
        taxAmount: t.tax,
        totalInclTax: t.amountIncl,
      },
    }),
  ]);
  revalidatePath(`/admin/invoices/${id}`);
  revalidatePath("/admin/invoices");
  return { ok: true, message: `${staff.name}さんを追加しました（${staff.days}日・業務委託費 ¥${staff.serviceExTax.toLocaleString("ja-JP")}）。承認すると契約に自動登録されます。${others.length ? `他の取引先（${others.join("・")}）にも契約があるため、稼働日を確認してください。` : ""}` };
}

// 下書きに、シフト・稼働依頼に紐付かないスタッフを手入力で追加する(稼働実績がなくてもよい)。金額は空(0)でもよい(承認・送付は金額が入るまで止まる)。
// 稼働日・金額は、あとから「修正」画面で入力・変更する。契約には自動登録しない。
// staffId を渡すと勤怠に登録済みのスタッフ、externalName を渡すと勤怠に登録していない人(パートナー会社のスタッフなど)を追加する。
export async function addManualStaffNoShift(
  id: string,
  input: { staffId?: string; externalName?: string; carrier?: string; storeName: string; serviceExTax: number; dates?: string[] }
): Promise<ActionResult> {
  await requireAdmin();
  const invoice = await prisma.invoice.findUnique({ where: { id }, select: { status: true, kind: true, yearMonth: true, statement: true, client: { select: { billingTerms: true } } } });
  if (!invoice) return { ok: false, error: "請求書が見つかりません。" };
  if (isExtraInvoice(invoice.kind)) return { ok: false, error: "別途請求にはスタッフを追加できません。" };
  if (invoice.status !== "DRAFT") return { ok: false, error: "スタッフを追加できるのは下書きの請求だけです。" };
  const snapshot = invoice.statement as unknown as StatementSnapshot | null;
  if (!snapshot) return { ok: false, error: "稼働明細書のデータがありません。請求下書きを作り直してください。" };
  const problem = validateManualStaffNoShift(input, invoice.yearMonth);
  if (problem) return { ok: false, error: problem };
  let person: { name: string };
  let external = false;
  if (input.staffId) {
    const found = await prisma.staff.findUnique({ where: { id: input.staffId }, select: { name: true } });
    if (!found) return { ok: false, error: "スタッフが見つかりません。" };
    person = found;
    if (snapshot.staff.some((s) => normName(s.name) === normName(person.name))) return { ok: false, error: `${person.name}さんはすでにこの請求に入っています。` };
  } else if (input.externalName?.trim()) {
    // 勤怠に登録していない人(パートナー会社のスタッフなど)。名前は手入力。
    const registered = await prisma.staff.findMany({ select: { name: true } });
    const nameProblem = validateExternalStaffName(input.externalName, snapshot.staff.map((s) => s.name), registered.map((r) => r.name));
    if (nameProblem) return { ok: false, error: nameProblem };
    person = { name: input.externalName.trim() };
    external = true;
  } else {
    return { ok: false, error: "スタッフを選ぶか、名前を入力してください。" };
  }

  const staff = buildManualStaffNoShift({ name: person.name, storeName: input.storeName, serviceExTax: input.serviceExTax, dates: input.dates, external, carrier: input.carrier });
  const next: StatementSnapshot = {
    ...snapshot,
    staff: [...snapshot.staff, staff],
    ...(snapshot.baseline
      ? { baseline: { ...snapshot.baseline, staff: [...snapshot.baseline.staff, { name: staff.name, dates: staff.dates, dayPlaces: staff.dayPlaces, serviceExTax: staff.serviceExTax, serviceCalc: staff.serviceCalc, travel: staff.travel }] } }
      : {}),
  };
  const split = !!((invoice.client.billingTerms ?? {}) as BillingTerms).splitInvoiceLines;
  const lines = buildInvoiceLines(next, split);
  const totals = computeInvoiceTotals(lines, next.taxRounding);
  await prisma.$transaction([
    prisma.invoice.update({ where: { id }, data: { subtotalExTax: totals.subtotalExTax, taxAmount: totals.taxAmount, totalInclTax: totals.totalInclTax, statement: next } }),
    prisma.invoiceLine.deleteMany({ where: { invoiceId: id } }),
    prisma.invoiceLine.createMany({ data: lines.map((l) => ({ ...l, invoiceId: id })) }),
  ]);
  revalidatePath(`/admin/invoices/${id}`);
  revalidatePath("/admin/invoices");
  return { ok: true, message: `${person.name}さん${external ? "（勤怠未登録）" : ""}を手入力で追加しました（稼働${staff.days}日・${input.serviceExTax > 0 ? `業務委託費 ¥${input.serviceExTax.toLocaleString("ja-JP")}` : "金額は未入力"}）。稼働日・金額は「修正」画面で入力できます。` };
}

// 「承認」: 下書き → 承認済み(メールは送らない)。
export async function approveInvoice(id: string, approverName: string): Promise<ActionResult> {
  await requireAdmin();
  try {
    const { registered, notes } = await approveDraftInvoice(id, approverName);
    revalidatePath(`/admin/invoices/${id}`);
    revalidatePath("/admin/invoices");
    revalidatePath("/admin/clients");
    const extra = [registered.length ? `契約を自動登録しました: ${registered.join(" / ")}` : "", ...notes].filter(Boolean).join(" ");
    return { ok: true, message: `承認しました。承認済みの一覧から送信できます。${extra ? ` ${extra}` : ""}` };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "承認に失敗しました。" };
  }
}

// 「送信」: 承認済み → 送付済み(取引先へメール送信。管理者CC)。
export async function sendInvoice(id: string): Promise<ActionResult> {
  await requireAdmin();
  try {
    const { to, cc } = await sendApprovedInvoice(id);
    revalidatePath(`/admin/invoices/${id}`);
    revalidatePath("/admin/invoices");
    return { ok: true, message: `送信しました（宛先: ${to.join(", ")}${cc.length ? ` / CC: ${cc.join(", ")}` : ""}）` };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "送信に失敗しました。" };
  }
}

// 送信・再送の前に、実際に送られる件名・本文・宛先・添付を返す(確認画面用。何も送らず、DBも変えない)。
// toDetails: 宛先ごとの名前(エリアに登録した担当者だけ名前が付く。名前がないときは null)。
export type MailPreview = { mode: "send" | "resend"; subject: string; text: string; to: string[]; toDetails?: { email: string; name: string | null }[]; cc: string[]; bcc: string[]; attachments: string[]; isCorrection: boolean };
export async function previewMail(id: string, mode: "send" | "resend", to?: string[]): Promise<{ ok: true; preview: MailPreview } | { ok: false; error: string }> {
  await requireAdmin();
  try {
    return { ok: true, preview: await previewInvoiceMail(id, mode, to) };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "送信内容の確認に失敗しました。" };
  }
}

// 「再送」: 送付済みの請求を、同じ内容で選んだ宛先へもう一度メール送信する(金額・状態は変えない)。
// saveTo: 追加した宛先の保存先。CLIENT=取引先の宛先 / INVOICE=この請求だけ / null=保存しない。
export async function resendInvoice(id: string, to: string[], saveTo: "CLIENT" | "INVOICE" | null): Promise<ActionResult> {
  await requireAdmin();
  try {
    const r = await resendSentInvoice(id, to, saveTo);
    revalidatePath(`/admin/invoices/${id}`);
    revalidatePath("/admin/invoices");
    revalidatePath("/admin/clients");
    const saved = r.saved && r.added.length ? ` 追加した宛先（${r.added.join(", ")}）を${r.saved === "CLIENT" ? "取引先" : "この請求"}の宛先に保存しました。` : "";
    return { ok: true, message: `再送しました（宛先: ${r.to.join(", ")}${r.cc.length ? ` / CC: ${r.cc.join(", ")}` : ""}）。${saved}` };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "再送に失敗しました。" };
  }
}

// 「削除」: 下書き・承認済みはそのまま削除できる。確定済み・送付済みの請求は、
// 取り返しがつかないため、請求番号を入力して確認した場合だけ削除する(メールを実際に送った記録も消える)。
export async function deleteInvoice(id: string, confirmInvoiceNumber?: string): Promise<ActionResult> {
  await requireAdmin();
  const invoice = await prisma.invoice.findUnique({ where: { id }, select: { status: true, invoiceNumber: true } });
  if (!invoice) return { ok: false, error: "請求書が見つかりません。" };
  if (invoice.status !== "DRAFT" && invoice.status !== "APPROVED" && confirmInvoiceNumber?.trim() !== invoice.invoiceNumber) {
    return { ok: false, error: "確定済み・送付済みの請求を削除するには、請求番号を正しく入力してください。" };
  }
  await prisma.invoice.delete({ where: { id } });
  revalidatePath("/admin/invoices");
  return { ok: true, message: "削除しました。" };
}

export type InvoiceEditPayload = {
  addressee: string;
  // 送信先メールアドレス(1件ずつ。空なら取引先の登録を使う)。
  recipientEmails?: string[];
  // お支払(振込)期限 YYYY-MM-DD。空なら自動(稼働月の翌月末)。
  dueDate?: string;
  subject: string;
  note: string;
  // 稼働明細書(スタッフの並びは作成時のまま)。請求書は「業務委託費一式」1行のみで、金額は明細書の合計から自動計算する。
  // dayPlaces: 稼働日(YYYY-MM-DD) → その日の稼働場所。変更した日は、シフトと打刻履歴の店舗名にも反映する。
  // travelCalc: 交通費相当額の計算方法(1文)。travelLines: 行に分けた交通費(あれば合計はこちらの金額の合計になる)。
  staff: {
    dates: string[];
    dayPlaces?: Record<string, string>;
    serviceExTax: number;
    serviceCalc: string;
    travelInclTax: number;
    // 税別で入力したときだけ入る(交通費相当額の税別の金額。これを優先し、税込は税別×1.1(切り捨て)で出す)。
    travelExTax?: number;
    travelCalc?: string;
    travelLines?: { label: string; calc: string; amountExTax: number }[];
  }[];
  // 取引先全体の項目(新幹線代・広告原価・商材仕入れ代原価など)。金額は税抜。
  clientExtras: { label: string; amountExTax: number; calc?: string; store?: string; period?: string }[];
  // 明細書データがない古い請求だけ使う(業務委託費一式の税抜金額)。
  amountExTax?: number;
  // 請求書の品目。AUTO=「業務委託費一式」(取引先の設定によっては自動で分けた行) / MANUAL=手入力(manualLines)。明細書データがある請求だけ。
  lineMode?: "AUTO" | "MANUAL";
  // unitPrice = 入力した単価(manualTaxMode が EX なら税別、INCL なら税込)。calc = 請求内訳書の「計算方法」。
  manualLines?: { label: string; calc?: string; quantity: number; unitPrice: number }[];
  manualTaxMode?: "EX" | "INCL";
  manualShowAttendance?: boolean;
};

// 「修正」画面の保存。請求書は税率(10%固定)と発行日(稼働月の月末日に自動)以外を直せる。
// 請求書の品目は「業務委託費一式」のみ。内訳(計算方法・交通費など)は稼働明細書で直す。
// approveAfter=true(下書きのみ)のときは、保存後にそのまま承認まで行う。メール送信は別操作。
export async function saveInvoiceEdit(
  id: string,
  payload: InvoiceEditPayload,
  approveAfter: boolean,
  approverName: string
): Promise<ActionResult> {
  await requireAdmin();
  const invoice = await prisma.invoice.findUnique({ where: { id }, select: { status: true, kind: true, yearMonth: true, statement: true, client: { select: { billingTerms: true } } } });
  if (!invoice) return { ok: false, error: "請求書が見つかりません。" };
  if (invoice.status !== "DRAFT" && invoice.status !== "APPROVED") return { ok: false, error: "送付済みの請求は修正できません。" };
  // 別途請求は、品目の手入力だけ(スタッフの稼働表・共通の項目・稼働表の内訳はない)。
  const isExtra = isExtraInvoice(invoice.kind);

  const addressee = payload.addressee.trim();
  const subject = payload.subject.trim();
  if (!addressee) return { ok: false, error: "宛名を入力してください。" };
  if (!subject) return { ok: false, error: "件名を入力してください。" };
  // 送信先: 入力があれば形式を確認し、重複を除いて保存する(空なら取引先の登録を使う)。
  const recipientList = [...new Set((payload.recipientEmails ?? []).flatMap((x) => splitEmails(x)))];
  const badRecipient = recipientList.find((x) => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x));
  if (badRecipient) return { ok: false, error: `送信先のメールアドレスの形式が正しくありません: ${badRecipient}` };
  // お支払(振込)期限: 空=自動(翌月末)。日付は、発行日(稼働月の月末日)以降で、実在する日付だけ。自動と同じ日付なら「自動」として保存する。
  let dueDate: string | null = null;
  const dueRaw = payload.dueDate?.trim();
  if (dueRaw) {
    const valid = /^\d{4}-\d{2}-\d{2}$/.test(dueRaw) && !Number.isNaN(new Date(`${dueRaw}T00:00:00Z`).getTime()) && new Date(`${dueRaw}T00:00:00Z`).toISOString().slice(0, 10) === dueRaw;
    if (!valid) return { ok: false, error: "お支払期限は、正しい日付で入力してください。" };
    if (dueRaw < monthEndOf(invoice.yearMonth)) return { ok: false, error: `お支払期限は、請求書の発行日（${monthEndOf(invoice.yearMonth)}）より前にはできません。` };
    dueDate = dueRaw === nextMonthEnd(monthEndOf(invoice.yearMonth)) ? null : dueRaw;
  }

  const snapshot = invoice.statement as unknown as StatementSnapshot | null;
  if (isExtra && !snapshot) return { ok: false, error: "別途請求のデータがありません。削除して、作り直してください。" };
  let nextStatement: StatementSnapshot | undefined;
  let unitPrice: number;
  // 稼働場所を変更した日のシフト・打刻履歴の更新(請求書の保存と同じトランザクションで実行する)
  const placeSyncOps: Prisma.PrismaPromise<unknown>[] = [];
  if (snapshot) {
    if (payload.staff.length !== snapshot.staff.length) return { ok: false, error: "稼働明細書のスタッフ数が一致しません。画面を開き直してください。" };
    const datesByStaff: string[][] = [];
    for (let i = 0; i < snapshot.staff.length; i++) {
      const dates = [...new Set(payload.staff[i].dates.map((d) => d.trim()).filter(Boolean))].sort();
      for (const d of dates) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || !d.startsWith(`${invoice.yearMonth}-`)) {
          return { ok: false, error: `${snapshot.staff[i].name}さんの稼働日「${d}」は、対象月（${invoice.yearMonth}）の日付で入力してください。` };
        }
      }
      const svc = payload.staff[i].serviceExTax;
      if (!Number.isInteger(svc) || svc < 0) return { ok: false, error: `${snapshot.staff[i].name}さんの業務委託費（税抜）は0以上の整数で入力してください。` };
      for (const l of payload.staff[i].travelLines ?? []) {
        if (!l.label.trim()) return { ok: false, error: `${snapshot.staff[i].name}さんの交通費相当額の内訳に、項目名のない行があります。名前を入力するか、行を削除してください。` };
        if (!Number.isInteger(l.amountExTax) || l.amountExTax < 0) return { ok: false, error: `${snapshot.staff[i].name}さんの交通費相当額「${l.label.trim()}」の金額（税抜）は0以上の整数で入力してください。` };
      }
      datesByStaff.push(dates);
    }
    const clientExtras: StatementSnapshot["clientExtras"] = [];
    for (const e of isExtra ? [] : (payload.clientExtras ?? [])) {
      const label = e.label.trim();
      if (!label && !e.amountExTax) continue; // 空行は無視
      if (!label) return { ok: false, error: "共通の項目に、名前のない行があります。名前を入力するか、行を削除してください。" };
      if (!Number.isInteger(e.amountExTax) || e.amountExTax < 0) return { ok: false, error: `共通の項目「${label}」の金額（税抜）は0以上の整数で入力してください。` };
      // 店舗別の内訳書の店舗(区分)名は画面で直さないので、元の行(同じ店舗・期間、なければ同じ項目名)から引き継ぐ。
      const prev = (snapshot?.clientExtras ?? []).find((p) => (e.store?.trim() && p.store === e.store.trim() && p.period === e.period?.trim()) || p.label === label);
      clientExtras.push({ label, amountExTax: e.amountExTax, amountInclTax: addTax(e.amountExTax).amountIncl, ...(e.calc?.trim() ? { calc: e.calc.trim() } : {}), ...(e.store?.trim() && e.period?.trim() ? { store: e.store.trim(), period: e.period.trim() } : {}), ...(prev?.section ? { section: prev.section } : {}), ...(prev?.category ? { category: prev.category } : {}) });
    }
    // 稼働場所: 稼働日ごとに整える。空欄の日は「稼働店舗 要確認」と表示される(元の値は残さない)。
    const dayPlacesByStaff: Record<string, string>[] = snapshot.staff.map((st, i) => {
      const input = payload.staff[i].dayPlaces ?? st.dayPlaces ?? {};
      return Object.fromEntries(datesByStaff[i].flatMap((d) => (input[d]?.trim() ? [[d, input[d].trim()]] : [])));
    });
    for (let i = 0; i < snapshot.staff.length; i++) {
      const st = snapshot.staff[i];
      const changed = Object.entries(dayPlacesByStaff[i]).filter(([d, place]) => (st.dayPlaces?.[d] ?? "") !== place);
      if (!changed.length || st.external) continue; // 勤怠に登録していない人はシフトがないので、請求書の表記だけを変える
      const people = await prisma.staff.findMany({ where: { name: st.name }, select: { id: true } });
      if (people.length !== 1) return { ok: false, error: `${st.name}さんを社内スタッフから特定できないため、稼働場所をシフトへ反映できません。` };
      for (const [d, place] of changed) {
        const dayStart = new Date(`${d}T00:00:00+09:00`);
        const dayEnd = new Date(dayStart.getTime() + 24 * 60 * 60 * 1000);
        const shiftWhere = { staffId: people[0].id, cancelledAt: null, startTime: { gte: dayStart, lt: dayEnd } };
        placeSyncOps.push(prisma.clockRecord.updateMany({ where: { shift: shiftWhere }, data: { storeName: place } }));
        placeSyncOps.push(prisma.shift.updateMany({ where: shiftWhere, data: { storeName: place } }));
      }
    }
    // 品目の手入力: 空の行は無視する。MANUALなのに行がない、数量・単価が不正なときは保存しない。
    let manualLines: StatementSnapshot["manualLines"];
    const taxMode: "EX" | "INCL" = payload.manualTaxMode === "INCL" ? "INCL" : "EX";
    if (isExtra || payload.lineMode === "MANUAL") {
      manualLines = [];
      for (const m of payload.manualLines ?? []) {
        const label = m.label.trim();
        if (!label && !m.unitPrice) continue;
        if (!label) return { ok: false, error: "品目に、名前のない行があります。名前を入力するか、行を削除してください。" };
        if (!Number.isInteger(m.quantity) || m.quantity < 1) return { ok: false, error: `品目「${label}」の数量は1以上の整数で入力してください。` };
        if (!Number.isInteger(m.unitPrice) || m.unitPrice < 0) return { ok: false, error: `品目「${label}」の単価は0以上の整数で入力してください。` };
        const calc = m.calc?.trim();
        manualLines.push({ label, quantity: m.quantity, unitPriceExTax: manualUnitExTax(taxMode, m.unitPrice), ...(taxMode === "INCL" ? { unitPriceInclTax: m.unitPrice } : {}), ...(calc ? { calc } : {}) });
      }
      if (!manualLines.length) return { ok: false, error: "品目を手入力にする場合は、品目を1行以上入力してください。" };
    }
    const { manualLines: _dropManual, manualTaxMode: _dropMode, manualShowAttendance: _dropAtt, ...snapshotBase } = snapshot;
    void _dropManual; void _dropMode; void _dropAtt;
    nextStatement = {
      ...snapshotBase,
      ...(manualLines ? { manualLines, manualTaxMode: taxMode, manualShowAttendance: !isExtra && payload.manualShowAttendance !== false } : {}),
      clientExtras,
      staff: snapshot.staff.map((st, i) => {
        const dates = datesByStaff[i];
        const dayPlaces = dayPlacesByStaff[i];
        // 行に分けた交通費(店舗別・新幹線代など)は、金額(税抜)の合計が交通費相当額になる。
        const tLines = (payload.staff[i].travelLines ?? [])
          .map((l) => ({ label: l.label.trim(), calc: l.calc.trim(), amountExTax: l.amountExTax }))
          .filter((l) => l.label);
        const useLines = payload.staff[i].travelLines !== undefined;
        const raw = payload.staff[i].travelInclTax;
        const lineEx = tLines.reduce((a, l) => a + l.amountExTax, 0);
        const enteredEx = payload.staff[i].travelExTax;
        const useEx = !useLines && enteredEx !== undefined && Number.isFinite(enteredEx);
        const exIn = useEx ? Math.max(0, Math.trunc(enteredEx)) : 0;
        const incl = useLines ? addTax(lineEx).amountIncl * (lineEx > 0 ? 1 : 0) : useEx ? addTax(exIn).amountIncl : Number.isFinite(raw) ? Math.max(0, Math.trunc(raw)) : 0;
        const ex = useLines ? lineEx : useEx ? exIn : incl > 0 ? splitInclusiveTax(incl).amountEx : 0;
        // 1文の計算方法: 金額を変えたのに古い文のままのときは、自動表示に戻す。
        const calcText = payload.staff[i].travelCalc?.trim();
        const calc = calcText === undefined ? (st.travel.calc && st.travel.amountInclTax === incl ? st.travel.calc : undefined)
          : calcText && !(incl !== st.travel.amountInclTax && calcText === st.travel.calc) ? calcText : undefined;
        const mode: StatementSnapshot["staff"][number]["travel"]["mode"] =
          incl === 0 ? "NONE" : st.travel.mode === "NONE" ? "ACTUAL" : st.travel.mode;
        return {
          ...st,
          dates,
          dayPlaces,
          places: Object.keys(dayPlaces).length ? [...new Set(dates.map((d) => dayPlaces[d]).filter(Boolean))] : st.places,
          days: dates.length,
          serviceExTax: payload.staff[i].serviceExTax,
          serviceCalc: payload.staff[i].serviceCalc.trim() || st.serviceCalc,
          travel: {
            mode,
            amountExTax: ex,
            amountInclTax: incl,
            ...(calc && !useLines ? { calc } : {}),
            ...(useLines
              ? tLines.length ? { lines: tLines } : {}
              : st.travel.lines?.length && st.travel.amountInclTax === incl && payload.staff[i].travelLines === undefined ? { lines: st.travel.lines } : {}),
          },
        };
      }),
    };
    unitPrice = statementBillableExTax(nextStatement);
  } else {
    const v = payload.amountExTax;
    if (v == null || !Number.isInteger(v) || v < 0) return { ok: false, error: "業務委託費一式の金額（税抜）は0以上の整数で入力してください。" };
    unitPrice = v;
  }

  // 請求書の品目: 取引先の設定がONなら「稼働費用（スタッフ名）」「交通費相当額」などに分ける。それ以外は「業務委託費一式」。
  const split = !!((invoice.client.billingTerms ?? {}) as BillingTerms).splitInvoiceLines;
  const lines = nextStatement ? buildInvoiceLines(nextStatement, split) : buildInvoiceLines({ staff: [], clientExtras: [{ label: "業務委託費一式", amountExTax: unitPrice, amountInclTax: addTax(unitPrice).amountIncl }] }, false);
  const totals = computeInvoiceTotals(lines, (nextStatement ?? (invoice.statement as unknown as StatementSnapshot | null))?.taxRounding);
  await prisma.$transaction([
    ...placeSyncOps,
    prisma.invoice.update({
      where: { id },
      data: {
        addressee,
        recipientEmails: recipientList.length ? recipientList.join(", ") : null,
        dueDate,
        subject,
        note: payload.note,
        subtotalExTax: totals.subtotalExTax,
        taxAmount: totals.taxAmount,
        totalInclTax: totals.totalInclTax,
        ...(nextStatement ? { statement: nextStatement } : {}),
      },
    }),
    prisma.invoiceLine.deleteMany({ where: { invoiceId: id } }),
    prisma.invoiceLine.createMany({ data: lines.map((l) => ({ ...l, invoiceId: id })) }),
  ]);
  revalidatePath(`/admin/invoices/${id}`);
  revalidatePath("/admin/invoices");

  if (!approveAfter || invoice.status !== "DRAFT") return { ok: true, message: "修正を保存しました。" };
  return approveInvoice(id, approverName);
}

// 「訂正版を作成」: 送付済みの請求を、そのまま写した新しい版(訂正版・下書き)にする。
// 送付済みの請求は書き換えず残す(送付した記録を守るため)。訂正版を直して承認・送信する。
export async function createCorrection(id: string): Promise<CreateDraftResult> {
  await requireAdmin();
  try {
    const r = await createCorrectionDraft(id);
    revalidatePath("/admin/invoices");
    revalidatePath(`/admin/invoices/${id}`);
    return { ok: true, id: r.id };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "訂正版の作成に失敗しました。" };
  }
}
