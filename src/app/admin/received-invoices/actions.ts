"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { toPreviousBankBusinessDay } from "@/lib/bank-day";
import { toJstDateValue } from "@/lib/time";
import { randomBytes } from "node:crypto";
import { matchVendorClient, normalizeRegNo } from "@/lib/received-invoice-client";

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

  // 取引先への紐づけ: 選んだ会社 → 登録番号 → 会社名の順。どれもなければ支払先として新しく登録する。
  const regNo = normalizeRegNo(text(form, "registrationNo"));
  const picked = text(form, "clientId");
  const clients = await prisma.client.findMany({ select: { id: true, name: true, invoiceRegNo: true } });
  const client =
    clients.find((c) => c.id === picked) ??
    (picked === "new" ? null : matchVendorClient(clients, regNo, vendorName)) ??
    (await prisma.client.create({
      data: { name: vendorName, clientCode: `PAY-${Date.now()}-${randomBytes(3).toString("hex").toUpperCase()}`, invoiceRegNo: regNo, vendorOnly: true },
      select: { id: true, name: true, invoiceRegNo: true },
    }));
  if (regNo && !client.invoiceRegNo) await prisma.client.update({ where: { id: client.id }, data: { invoiceRegNo: regNo } });
  // 同じ登録番号でまだ紐づいていない請求書も、まとめて紐づける
  if (regNo) {
    await prisma.receivedInvoice.updateMany({ where: { clientId: null, registrationNo: regNo, confirmedAt: null }, data: { clientId: client.id, vendorName: client.name } });
  }

  await prisma.receivedInvoice.update({
    where: { id },
    data: { clientId: client.id, registrationNo: regNo, vendorName: picked && picked !== "new" ? client.name : vendorName, amount, dueDate, payDate, confirmedAt: new Date(), ...(before.payDate !== payDate && { remindedAt: null }) },
  });
  revalidatePath(PATH);
  revalidatePath("/admin/clients");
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
