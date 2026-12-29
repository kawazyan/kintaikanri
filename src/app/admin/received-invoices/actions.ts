"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { toPreviousBankBusinessDay } from "@/lib/bank-day";
import { toJstDateValue } from "@/lib/time";

const PATH = "/admin/received-invoices";
const text = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const isDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s);

export async function confirmInvoice(form: FormData) {
  await requireAdmin();
  const id = text(form, "id");
  const vendorName = text(form, "vendorName");
  const amount = Number(text(form, "amount").normalize("NFKC").replace(/[,円¥\s]/g, ""));
  const dueDate = text(form, "dueDate");
  if (!vendorName || !Number.isInteger(amount) || amount <= 0 || amount > 2_000_000_000 || !isDate(dueDate)) return;
  // 支払予定日が空なら支払期限(銀行休業日なら直前の営業日)
  const payDate = isDate(text(form, "payDate")) ? text(form, "payDate") : toJstDateValue(toPreviousBankBusinessDay(new Date(`${dueDate}T00:00:00+09:00`)));
  const before = await prisma.receivedInvoice.findUnique({ where: { id }, select: { payDate: true } });
  if (!before) return;
  await prisma.receivedInvoice.update({
    where: { id },
    data: { vendorName, amount, dueDate, payDate, confirmedAt: new Date(), ...(before.payDate !== payDate && { remindedAt: null }) },
  });
  revalidatePath(PATH);
}

export async function setPaid(form: FormData) {
  await requireAdmin();
  const paid = text(form, "paid") === "1";
  const date = text(form, "paidDate");
  await prisma.receivedInvoice.updateMany({
    where: { id: text(form, "id"), confirmedAt: { not: null } },
    data: { paidDate: paid ? (isDate(date) ? date : toJstDateValue(new Date())) : null },
  });
  revalidatePath(PATH);
}

export async function deleteInvoice(form: FormData) {
  await requireAdmin();
  await prisma.receivedInvoice.deleteMany({ where: { id: text(form, "id") } });
  revalidatePath(PATH);
}
