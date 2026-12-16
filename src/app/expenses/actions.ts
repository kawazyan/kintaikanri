"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getStaffId } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { splitInclusiveTax } from "@/lib/billing";
import { expenseCategoryText, recordAudit, yenText } from "@/lib/audit";
import {
  TRANSPORT_TYPES,
  deadlineFromCaseEnd,
  formatDeadline,
  gasolineAmount,
  receiptRequired,
  shiftDeadline,
  expenseItemText,
  transportLabel,
  tripMultiplier,
} from "@/lib/expense-rules";
import { addNotice } from "@/lib/app-notice";
import { toJstDateValue } from "@/lib/time";

export type ExpenseFormState = { error: string | null };

type Item = {
  transportType: string | null;
  itemLabel: string | null;
  tripType: string | null;
  distanceKm: number | null;
  oneWayAmount: number | null;
  amount: number;
  receiptImage: string | null;
};

type Parsed = {
  category: "TRAVEL" | "LODGING" | "OTHER";
  siteName: string | null;
  siteAddress: string | null;
  description: string | null;
  items: Item[];
};

const AMOUNT_ONLY = new Set(["PARKING", "OTHER"]);
const MAX_LINES = 10;

function asReceipt(v: unknown) {
  const s = typeof v === "string" ? v : "";
  return s.startsWith("data:image/") ? s : null;
}

// 交通費の1行を読む(事前登録の品目は登録の金額で計算する)
function parseLine(raw: Record<string, unknown>, presets: { id: string; label: string; transportType: string; oneWayAmount: number }[], n: string): Item | string {
  const choice = String(raw.choice ?? "");
  const receiptImage = asReceipt(raw.receipt);
  let tripType: string | null = String(raw.trip ?? "ROUND") === "ONE_WAY" ? "ONE_WAY" : "ROUND";
  if (choice.startsWith("preset:")) {
    const p = presets.find((x) => `preset:${x.id}` === choice);
    if (!p) return `交通種別${n}の登録区間が見つかりません。選び直してください。`;
    if (AMOUNT_ONLY.has(p.transportType)) tripType = null;
    const amount = p.oneWayAmount * tripMultiplier(tripType);
    if (receiptRequired("TRAVEL", p.transportType) && !receiptImage) return `交通種別${n}（${p.label}）は領収書の写真が必要です。添付しないと申請できません。`;
    return { transportType: p.transportType, itemLabel: p.label, tripType, distanceKm: null, oneWayAmount: p.oneWayAmount, amount, receiptImage };
  }
  const transportType = choice;
  if (!TRANSPORT_TYPES.some((t) => t.value === transportType)) return `交通種別${n}を選んでください。`;
  let itemLabel: string | null = null;
  let distanceKm: number | null = null;
  let oneWayAmount: number | null = null;
  let amount = 0;
  if (transportType === "GASOLINE") {
    distanceKm = Number(raw.km);
    if (!Number.isFinite(distanceKm) || distanceKm <= 0) return `交通種別${n}の片道のキロ数を入力してください。`;
    amount = gasolineAmount(distanceKm, tripType);
  } else if (transportType === "NONE") {
    tripType = null;
  } else {
    if (transportType === "OTHER") {
      itemLabel = String(raw.otherLabel ?? "").trim().slice(0, 40) || null;
      if (!itemLabel) return `交通種別${n}の「その他」は交通手段の名前を入力してください。`;
    }
    oneWayAmount = Number(raw.oneWay);
    const amountOnly = AMOUNT_ONLY.has(transportType);
    if (!Number.isInteger(oneWayAmount) || oneWayAmount <= 0) return `交通種別${n}の${amountOnly ? "金額" : "片道の金額"}を入力してください。`;
    if (amountOnly) tripType = null;
    amount = oneWayAmount * tripMultiplier(tripType);
  }
  if (receiptRequired("TRAVEL", transportType) && !receiptImage) {
    return `交通種別${n}（${itemLabel ?? transportLabel(transportType)}）は領収書の写真が必要です。添付しないと申請できません。`;
  }
  return { transportType, itemLabel, tripType, distanceKm, oneWayAmount, amount, receiptImage };
}

async function parseForm(formData: FormData, staffId: string): Promise<Parsed | string> {
  const category = String(formData.get("category") || "TRAVEL") as Parsed["category"];
  if (!["TRAVEL", "LODGING", "OTHER"].includes(category)) return "区分を選んでください。";
  const description = String(formData.get("description") || "").trim() || null;
  const sitePick = String(formData.get("sitePick") || "");
  const siteName = (sitePick && sitePick !== "__new" ? sitePick : String(formData.get("siteName") || "")).trim() || null;
  const siteAddress = String(formData.get("siteAddress") || "").trim() || null;

  if (category === "TRAVEL") {
    let rows: unknown;
    try {
      rows = JSON.parse(String(formData.get("lines") || "[]"));
    } catch {
      return "交通種別を読み取れませんでした。もう一度入力してください。";
    }
    if (!Array.isArray(rows) || rows.length === 0) return "交通種別を選んでください。";
    if (rows.length > MAX_LINES) return `交通手段は1回に${MAX_LINES}件までです。`;
    const presets = await prisma.expensePreset.findMany({ where: { OR: [{ staffId: null }, { staffId }] } });
    const items: Item[] = [];
    for (let i = 0; i < rows.length; i++) {
      const r = parseLine((rows[i] ?? {}) as Record<string, unknown>, presets, rows.length > 1 ? ` ${i + 1}` : "");
      if (typeof r === "string") return r;
      items.push(r);
    }
    if (!siteName) return "現場名を入力してください。";
    return { category, siteName, siteAddress, description, items };
  }
  const amount = Number(formData.get("amountTaxInclusive"));
  if (!Number.isInteger(amount) || amount <= 0) return "税込金額を入力してください。";
  if (category === "OTHER" && !description) return "その他経費は内容を入力してください。";
  const receiptImage = asReceipt(formData.get("receiptImage"));
  if (receiptRequired(category, null) && !receiptImage) return `${expenseCategoryText(category)}は領収書の写真が必要です。添付しないと申請できません。`;
  return {
    category, siteName, siteAddress, description,
    items: [{ transportType: null, itemLabel: null, tripType: null, distanceKm: null, oneWayAmount: null, amount, receiptImage }],
  };
}

// 行ったことのある現場として覚える(2回目からプルダウンで選べる・距離も入力不要になる)
async function rememberSite(staffId: string, p: Parsed) {
  if (!p.siteName) return;
  const distanceKm = p.items.find((x) => x.distanceKm != null)?.distanceKm ?? null;
  const cur = await prisma.staffSite.findUnique({ where: { staffId_siteName: { staffId, siteName: p.siteName } } });
  if (!cur) {
    await prisma.staffSite.create({ data: { staffId, siteName: p.siteName, siteAddress: p.siteAddress, oneWayKm: distanceKm } });
  } else if ((!cur.siteAddress && p.siteAddress) || (cur.oneWayKm == null && distanceKm != null)) {
    await prisma.staffSite.update({
      where: { id: cur.id },
      data: { siteAddress: cur.siteAddress ?? p.siteAddress, oneWayKm: cur.oneWayKm ?? distanceKm },
    });
  }
}

function summary(x: { category: string; transportType: string | null; itemLabel: string | null; tripType: string | null; distanceKm: number | null; amountTaxInclusive: number }) {
  const t = x.category === "TRAVEL" ? expenseItemText(x) : expenseCategoryText(x.category as "TRAVEL");
  const trip = x.tripType === "ROUND" ? "往復" : x.tripType === "ONE_WAY" ? "片道" : "";
  const km = x.distanceKm != null ? `片道${x.distanceKm}km` : "";
  return [t, trip, km, yenText(x.amountTaxInclusive)].filter(Boolean).join("・");
}

export async function createExpense(_prev: ExpenseFormState, formData: FormData): Promise<ExpenseFormState> {
  const staffId = await getStaffId();
  if (!staffId) return { error: "ログインが必要です。" };
  const p = await parseForm(formData, staffId);
  if (typeof p === "string") return { error: p };

  const shiftId = String(formData.get("shiftId") || "") || null;
  let dateKey: string;
  let deadline: Date;
  let storeName: string | null = null;
  if (shiftId) {
    const shift = await prisma.shift.findFirst({ where: { id: shiftId, staffId, cancelledAt: null } });
    if (!shift) return { error: "シフトが見つかりません。" };
    dateKey = toJstDateValue(shift.startTime);
    storeName = shift.storeName;
    deadline = await shiftDeadline(shift);
  } else {
    dateKey = String(formData.get("expenseDate") || "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return { error: "日付を入れてください。" };
    if (new Date(`${dateKey}T00:00:00+09:00`) > new Date()) return { error: "これからの日付の経費は申請できません。" };
    deadline = deadlineFromCaseEnd(dateKey);
  }
  if (new Date() >= deadline) {
    return { error: `締切（${formatDeadline(deadline)}）を過ぎているため申請できません。さかのぼっての入力はできません。` };
  }

  // 交通手段ごとに1件ずつ登録する(「＋」で足した行もそれぞれ1件)
  const created = await prisma.$transaction(
    p.items.map((it) => {
      const tax = splitInclusiveTax(it.amount, 10);
      return prisma.expense.create({
        data: {
          staffId,
          yearMonth: dateKey.slice(0, 7),
          expenseDate: new Date(`${dateKey}T12:00:00+09:00`),
          category: p.category,
          description: p.description,
          amountTaxInclusive: it.amount,
          amountExTax: tax.amountEx,
          taxAmount: tax.tax,
          taxRate: 10,
          status: "SUBMITTED",
          submittedAt: new Date(),
          transportType: it.transportType,
          itemLabel: it.itemLabel,
          tripType: it.tripType,
          distanceKm: it.distanceKm,
          oneWayAmount: it.oneWayAmount,
          storeName,
          siteName: p.siteName,
          siteAddress: p.siteAddress,
          shiftId,
          receiptImage: it.receiptImage,
          deadlineAt: deadline,
        },
      });
    }),
  );
  await rememberSite(staffId, p);
  await recordAudit({
    staffId, category: "EXPENSE", action: "EXPENSE_SUBMITTED", yearMonth: dateKey.slice(0, 7),
    summary: `経費を申請(${dateKey}・${created.map(summary).join(" / ")}${p.siteName ? `・${p.siteName}` : ""})`,
    after: { amountTaxInclusive: created.reduce((t, x) => t + x.amountTaxInclusive, 0) }, actor: { type: "STAFF" },
  });
  revalidatePath("/expenses");
  redirect("/expenses?done=1");
}

export async function updateExpense(id: string, _prev: ExpenseFormState, formData: FormData): Promise<ExpenseFormState> {
  const staffId = await getStaffId();
  if (!staffId) return { error: "ログインが必要です。" };
  const cur = await prisma.expense.findFirst({ where: { id, staffId }, include: { staff: { select: { name: true } } } });
  if (!cur) return { error: "経費が見つかりません。" };
  if (cur.status !== "SUBMITTED") return { error: "承認・却下された経費は直せません。管理者に連絡してください。" };
  if (cur.deadlineAt && new Date() >= cur.deadlineAt) return { error: `締切（${formatDeadline(cur.deadlineAt)}）を過ぎているため直せません。` };
  const p = await parseForm(formData, staffId);
  if (typeof p === "string") return { error: p };
  if (p.items.length !== 1) return { error: "修正は1件ずつです。交通手段を足すときは新しく申請してください。" };
  const it = p.items[0];

  const tax = splitInclusiveTax(it.amount, 10);
  const next = await prisma.expense.update({
    where: { id },
    data: {
      category: p.category,
      description: p.description,
      amountTaxInclusive: it.amount,
      amountExTax: tax.amountEx,
      taxAmount: tax.tax,
      transportType: it.transportType,
      itemLabel: it.itemLabel,
      tripType: it.tripType,
      distanceKm: it.distanceKm,
      oneWayAmount: it.oneWayAmount,
      siteName: p.siteName,
      siteAddress: p.siteAddress,
      receiptImage: it.receiptImage ?? cur.receiptImage,
      editCount: { increment: 1 },
      lastEditedAt: new Date(),
    },
  });
  await rememberSite(staffId, p);
  const day = toJstDateValue(cur.expenseDate).slice(5).replace("-", "/");
  const change = `${summary(cur)} → ${summary(next)}`;
  // 管理者に通知(管理画面のトップにアラート。本番ではメール・公式LINEにも送る)
  await addNotice({
    audience: "ADMIN",
    staffId,
    kind: "EXPENSE_EDITED",
    title: `経費が編集されました（${cur.staff.name}）`,
    body: `${cur.staff.name}さんが ${day} の経費を直しました。\n${change}\n${cur.amountTaxInclusive !== next.amountTaxInclusive ? `金額が ${yenText(cur.amountTaxInclusive)} から ${yenText(next.amountTaxInclusive)} に変わりました。` : "金額は変わっていません。"}`,
  });
  await recordAudit({
    staffId, category: "EXPENSE", action: "EXPENSE_EDITED", yearMonth: cur.yearMonth,
    summary: `経費を修正(${day}・${change})`,
    before: { amountTaxInclusive: cur.amountTaxInclusive }, after: { amountTaxInclusive: next.amountTaxInclusive }, actor: { type: "STAFF" },
  });
  revalidatePath("/expenses");
  revalidatePath("/admin/expenses");
  redirect("/expenses?edited=1");
}

export async function deleteSubmittedExpense(id: string) {
  const staffId = await getStaffId();
  if (!staffId) throw new Error("ログインが必要です。");
  const cur = await prisma.expense.findFirst({ where: { id, staffId } });
  if (!cur || cur.status !== "SUBMITTED") return;
  if (cur.deadlineAt && new Date() >= cur.deadlineAt) return;
  await prisma.expense.delete({ where: { id } });
  revalidatePath("/expenses");
}
