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

const clientSelect = { id: true, name: true, invoiceRegNo: true } as const;

// 指定の取引先 → 登録番号 → 会社名の順で探し、なければ支払先として新しく登録する(二重に作らない)。
async function findOrCreateClient(id: string | null, regNo: string | null, name: string) {
  const clients = await prisma.client.findMany({ select: clientSelect });
  return (
    clients.find((c) => c.id === id) ??
    matchVendorClient(clients, regNo, name) ??
    (await prisma.client.create({
      data: { name, clientCode: `PAY-${Date.now()}-${randomBytes(3).toString("hex").toUpperCase()}`, invoiceRegNo: regNo, vendorOnly: true },
      select: clientSelect,
    }))
  );
}

// 取引先に登録番号がなければ入れ、同じ番号でまだ紐づいていない請求書もまとめて紐づける。
async function linkSameVendor(client: { id: string; name: string; invoiceRegNo: string | null }, regNo: string | null) {
  if (!regNo) return;
  if (!client.invoiceRegNo) await prisma.client.update({ where: { id: client.id }, data: { invoiceRegNo: regNo } });
  await prisma.receivedInvoice.updateMany({ where: { clientId: null, registrationNo: regNo, confirmedAt: null }, data: { clientId: client.id, vendorName: client.name } });
}

async function link(id: string, registrationNo: string | null, client: { id: string; name: string; invoiceRegNo: string | null }) {
  await prisma.receivedInvoice.update({ where: { id }, data: { clientId: client.id, vendorName: client.name } });
  await linkSameVendor(client, registrationNo);
  revalidatePath(PATH);
  revalidatePath("/admin/clients");
}

// 「登録してある取引先と紐づける」
export async function linkClient(form: FormData) {
  await requireAdmin();
  const id = text(form, "id");
  const inv = await prisma.receivedInvoice.findUnique({ where: { id }, select: { registrationNo: true } });
  const client = await prisma.client.findUnique({ where: { id: text(form, "clientId") }, select: clientSelect });
  if (inv && client) await link(id, inv.registrationNo, client);
}

// 「新しい取引先として登録する」(同じ登録番号・会社名の取引先があれば、そちらに紐づける)
export async function registerClient(form: FormData) {
  await requireAdmin();
  const id = text(form, "id");
  const name = text(form, "vendorName").slice(0, 100);
  const inv = await prisma.receivedInvoice.findUnique({ where: { id }, select: { registrationNo: true } });
  if (inv && name) await link(id, inv.registrationNo, await findOrCreateClient(null, inv.registrationNo, name));
}

export async function confirmInvoice(form: FormData) {
  await requireAdmin();
  const id = text(form, "id");
  const vendorName = text(form, "vendorName");
  const amount = Number(text(form, "amount").normalize("NFKC").replace(/[,円¥\s]/g, ""));
  const dueDate = text(form, "dueDate");
  if (!vendorName || !Number.isInteger(amount) || amount <= 0 || amount > 2_000_000_000 || !isDate(dueDate)) return;
  // 支払予定日が空なら支払期限(銀行休業日なら直前の営業日)
  const payDate = isDate(text(form, "payDate")) ? text(form, "payDate") : toJstDateValue(toPreviousBankBusinessDay(new Date(`${dueDate}T00:00:00+09:00`)));
  const before = await prisma.receivedInvoice.findUnique({ where: { id }, select: { payDate: true, clientId: true } });
  if (!before) return;

  // 取引先への紐づけ: 紐づけ済みならそのまま。なければ登録番号・会社名で探し、どれもなければ支払先として登録する。
  const regNo = normalizeRegNo(text(form, "registrationNo"));
  const client = await findOrCreateClient(before.clientId, regNo, vendorName);
  await linkSameVendor(client, regNo);

  await prisma.receivedInvoice.update({
    where: { id },
    data: { clientId: client.id, registrationNo: regNo, vendorName, amount, dueDate, payDate, confirmedAt: new Date(), ...(before.payDate !== payDate && { remindedAt: null }) },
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
