"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { syncGuaranteeManualPay } from "@/lib/guarantee";
import { operatorNameFrom, recordAudit, yenText, ymText } from "@/lib/audit";

const YM = /^\d{4}-(0[1-9]|1[0-2])$/;
const num = (v: FormDataEntryValue | null) => Number(String(v ?? "").replace(/[,，\s]/g, ""));

// その勤務月に他社から振り込まれた手取り額を入れる。当社の振込額は自動で計算して、支払い金額(手入力)に入る。
export async function saveGuaranteeNet(staffId: string, formData: FormData) {
  await requireAdmin();
  const operatorName = operatorNameFrom(formData);
  const workMonth = String(formData.get("workMonth") ?? "");
  const net = num(formData.get("net"));
  if (!YM.test(workMonth) || !Number.isInteger(net) || net < 0 || net > 100_000_000) return;
  if (!(await prisma.staffGuarantee.findUnique({ where: { staffId } }))) return;
  const done = await prisma.fixedPaymentCompletion.findUnique({ where: { staffId_closingYearMonth: { staffId, closingYearMonth: workMonth } } });
  if (done) return; // 振込完了を記録した月は変えない
  const before = await prisma.staffGuaranteeMonth.findUnique({ where: { staffId_workMonth: { staffId, workMonth } } });
  await prisma.staffGuaranteeMonth.upsert({
    where: { staffId_workMonth: { staffId, workMonth } },
    update: { netAmount: net },
    create: { staffId, workMonth, netAmount: net },
  });
  await syncGuaranteeManualPay(staffId);
  await recordAudit({
    staffId, category: "AMOUNT_SETTING", action: "SET_GUARANTEE_NET",
    summary: `${ymText(workMonth)}分の他社手取りを変更: ${before ? yenText(before.netAmount) : "未入力"} → ${yenText(net)}`,
    before: { net: before?.netAmount ?? null }, after: { net }, yearMonth: workMonth, actor: { type: "ADMIN", operatorName },
  });
  revalidatePath("/admin/payments");
}

export async function addAdvance(staffId: string, formData: FormData) {
  await requireAdmin();
  const operatorName = operatorNameFrom(formData);
  const yearMonth = String(formData.get("yearMonth") ?? "");
  const amount = num(formData.get("amount"));
  const note = String(formData.get("note") ?? "").trim() || null;
  if (!YM.test(yearMonth) || !Number.isInteger(amount) || amount <= 0 || amount > 100_000_000) return;
  await prisma.staffAdvance.create({ data: { staffId, yearMonth, amount, note } });
  await syncGuaranteeManualPay(staffId);
  await recordAudit({
    staffId, category: "AMOUNT_SETTING", action: "ADD_ADVANCE",
    summary: `前借りを登録: ${ymText(yearMonth)} ${yenText(amount)}`, after: { yearMonth, amount }, actor: { type: "ADMIN", operatorName },
  });
  revalidatePath("/admin/payments");
}

export async function deleteAdvance(staffId: string, advanceId: string, formData: FormData) {
  await requireAdmin();
  const operatorName = operatorNameFrom(formData);
  const a = await prisma.staffAdvance.findUnique({ where: { id: advanceId } });
  if (!a || a.staffId !== staffId) return;
  await prisma.staffAdvance.delete({ where: { id: advanceId } });
  await syncGuaranteeManualPay(staffId);
  await recordAudit({
    staffId, category: "AMOUNT_SETTING", action: "DELETE_ADVANCE",
    summary: `前借りを削除: ${ymText(a.yearMonth)} ${yenText(a.amount)}`, before: { yearMonth: a.yearMonth, amount: a.amount }, actor: { type: "ADMIN", operatorName },
  });
  revalidatePath("/admin/payments");
}
