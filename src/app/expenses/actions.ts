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
  transportLabel,
  tripMultiplier,
} from "@/lib/expense-rules";
import { addNotice } from "@/lib/app-notice";
import { toJstDateValue } from "@/lib/time";

export type ExpenseFormState = { error: string | null };

type Parsed = {
  category: "TRAVEL" | "LODGING" | "OTHER";
  transportType: string | null;
  tripType: string | null;
  distanceKm: number | null;
  oneWayAmount: number | null;
  amount: number;
  siteName: string | null;
  siteAddress: string | null;
  description: string | null;
  receiptImage: string | null;
};

function parseForm(formData: FormData): Parsed | string {
  const category = String(formData.get("category") || "TRAVEL") as Parsed["category"];
  if (!["TRAVEL", "LODGING", "OTHER"].includes(category)) return "区分を選んでください。";
  const description = String(formData.get("description") || "").trim() || null;
  const sitePick = String(formData.get("sitePick") || "");
  const siteName = (sitePick && sitePick !== "__new" ? sitePick : String(formData.get("siteName") || "")).trim() || null;
  const siteAddress = String(formData.get("siteAddress") || "").trim() || null;
  const receiptRaw = String(formData.get("receiptImage") || "");
  const receiptImage = receiptRaw.startsWith("data:image/") ? receiptRaw : null;

  let transportType: string | null = null;
  let tripType: string | null = null;
  let distanceKm: number | null = null;
  let oneWayAmount: number | null = null;
  let amount = 0;

  if (category === "TRAVEL") {
    transportType = String(formData.get("transportType") || "");
    if (!TRANSPORT_TYPES.some((t) => t.value === transportType)) return "交通種別を選んでください。";
    tripType = String(formData.get("tripType") || "ROUND") === "ONE_WAY" ? "ONE_WAY" : "ROUND";
    if (transportType === "GASOLINE") {
      distanceKm = Number(formData.get("distanceKm"));
      if (!Number.isFinite(distanceKm) || distanceKm <= 0) return "片道のキロ数を入力してください。";
      amount = gasolineAmount(distanceKm, tripType);
    } else if (transportType === "NONE") {
      amount = 0;
      tripType = null;
    } else {
      oneWayAmount = Number(formData.get("oneWayAmount"));
      if (!Number.isInteger(oneWayAmount) || oneWayAmount <= 0) return transportType === "PARKING" ? "金額を入力してください。" : "片道の金額を入力してください。";
      if (transportType === "PARKING") tripType = null; // 駐車場は片道・往復なし
      amount = oneWayAmount * tripMultiplier(tripType);
    }
    if (!siteName) return "現場名を入力してください。";
  } else {
    amount = Number(formData.get("amountTaxInclusive"));
    if (!Number.isInteger(amount) || amount <= 0) return "税込金額を入力してください。";
    if (category === "OTHER" && !description) return "その他経費は内容を入力してください。";
  }
  if (receiptRequired(category, transportType) && !receiptImage) {
    return `${category === "TRAVEL" ? transportLabel(transportType) : expenseCategoryText(category)}は領収書の写真が必要です。添付しないと申請できません。`;
  }
  return { category, transportType, tripType, distanceKm, oneWayAmount, amount, siteName, siteAddress, description, receiptImage };
}

// 行ったことのある現場として覚える(2回目からプルダウンで選べる・距離も入力不要になる)
async function rememberSite(staffId: string, p: Parsed) {
  if (!p.siteName) return;
  const cur = await prisma.staffSite.findUnique({ where: { staffId_siteName: { staffId, siteName: p.siteName } } });
  if (!cur) {
    await prisma.staffSite.create({ data: { staffId, siteName: p.siteName, siteAddress: p.siteAddress, oneWayKm: p.distanceKm } });
  } else if ((!cur.siteAddress && p.siteAddress) || (cur.oneWayKm == null && p.distanceKm != null)) {
    await prisma.staffSite.update({
      where: { id: cur.id },
      data: { siteAddress: cur.siteAddress ?? p.siteAddress, oneWayKm: cur.oneWayKm ?? p.distanceKm },
    });
  }
}

function summary(x: { category: string; transportType: string | null; tripType: string | null; distanceKm: number | null; amountTaxInclusive: number }) {
  const t = x.category === "TRAVEL" ? transportLabel(x.transportType) : expenseCategoryText(x.category as "TRAVEL");
  const trip = x.tripType === "ROUND" ? "往復" : x.tripType === "ONE_WAY" ? "片道" : "";
  const km = x.distanceKm != null ? `片道${x.distanceKm}km` : "";
  return [t, trip, km, yenText(x.amountTaxInclusive)].filter(Boolean).join("・");
}

export async function createExpense(_prev: ExpenseFormState, formData: FormData): Promise<ExpenseFormState> {
  const staffId = await getStaffId();
  if (!staffId) return { error: "ログインが必要です。" };
  const p = parseForm(formData);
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

  const tax = splitInclusiveTax(p.amount, 10);
  const created = await prisma.expense.create({
    data: {
      staffId,
      yearMonth: dateKey.slice(0, 7),
      expenseDate: new Date(`${dateKey}T12:00:00+09:00`),
      category: p.category,
      description: p.description,
      amountTaxInclusive: p.amount,
      amountExTax: tax.amountEx,
      taxAmount: tax.tax,
      taxRate: 10,
      status: "SUBMITTED",
      submittedAt: new Date(),
      transportType: p.transportType,
      tripType: p.tripType,
      distanceKm: p.distanceKm,
      oneWayAmount: p.oneWayAmount,
      storeName,
      siteName: p.siteName,
      siteAddress: p.siteAddress,
      shiftId,
      receiptImage: p.receiptImage,
      deadlineAt: deadline,
    },
  });
  await rememberSite(staffId, p);
  await recordAudit({
    staffId, category: "EXPENSE", action: "EXPENSE_SUBMITTED", yearMonth: created.yearMonth,
    summary: `経費を申請(${dateKey}・${summary(created)}${p.siteName ? `・${p.siteName}` : ""})`,
    after: { amountTaxInclusive: p.amount }, actor: { type: "STAFF" },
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
  const p = parseForm(formData);
  if (typeof p === "string") return { error: p };

  const tax = splitInclusiveTax(p.amount, 10);
  const next = await prisma.expense.update({
    where: { id },
    data: {
      category: p.category,
      description: p.description,
      amountTaxInclusive: p.amount,
      amountExTax: tax.amountEx,
      taxAmount: tax.tax,
      transportType: p.transportType,
      tripType: p.tripType,
      distanceKm: p.distanceKm,
      oneWayAmount: p.oneWayAmount,
      siteName: p.siteName,
      siteAddress: p.siteAddress,
      receiptImage: p.receiptImage ?? cur.receiptImage,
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
