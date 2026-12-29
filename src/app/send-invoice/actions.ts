"use server";

import { createHash } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { parseInvoiceText, type ParsedInvoice } from "@/lib/received-invoice-parse";
import { extractPdfText } from "@/lib/received-invoice-text";
import { notifyReceivedInvoice } from "@/lib/received-invoice";
import { matchVendorClient } from "@/lib/received-invoice-client";
import { toJstDateValue } from "@/lib/time";

const MAX_BYTES = 3.5 * 1024 * 1024;
const DAILY_UPLOAD_LIMIT = 50;

// 拡張子ではなく中身の先頭で種類を判定する。
function sniff(b: Buffer) {
  if (b.subarray(0, 5).toString() === "%PDF-") return "application/pdf";
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  return null;
}

export async function uploadInvoice(form: FormData): Promise<{ ok: boolean; message: string }> {
  const file = form.get("file");
  if (!(file instanceof File) || !file.size) return { ok: false, message: "ファイルを選んでください。" };
  if (file.size > MAX_BYTES) return { ok: false, message: "ファイルが大きすぎます(3.5MBまで)。" };
  const contactName = String(form.get("contactName") ?? "").trim().slice(0, 50);
  if (!contactName) return { ok: false, message: "担当者名を入力してください。" };
  const data = Buffer.from(await file.arrayBuffer());
  const mimeType = sniff(data);
  if (!mimeType) return { ok: false, message: "PDFか写真(JPEG・PNG)を選んでください。" };

  const fileHash = createHash("sha256").update(data).digest("hex");
  const done = { ok: true, message: "送信しました。ありがとうございます。" };
  if (await prisma.receivedInvoice.findUnique({ where: { fileHash }, select: { id: true } })) return done;

  const since = new Date(`${toJstDateValue(new Date())}T00:00:00+09:00`);
  if ((await prisma.receivedInvoice.count({ where: { createdAt: { gte: since } } })) >= DAILY_UPLOAD_LIMIT) {
    return { ok: false, message: "現在受け付けできません。担当者へご連絡ください。" };
  }

  let parsed: ParsedInvoice = { vendorName: null, amount: null, dueDate: null, registrationNo: null };
  if (mimeType === "application/pdf") {
    try {
      parsed = parseInvoiceText(await extractPdfText(data));
    } catch (e) {
      console.error("received invoice read failed", e);
    }
  }
  // 登録済みの取引先なら、紐づけて会社名を揃える
  const clients = await prisma.client.findMany({ select: { id: true, name: true, invoiceRegNo: true } });
  const client = matchVendorClient(clients, parsed.registrationNo, parsed.vendorName);
  const created = await prisma.receivedInvoice.create({
    data: { fileName: file.name.slice(0, 120) || "invoice", mimeType, fileData: data, fileHash, contactName, ...parsed, ...(client && { clientId: client.id, vendorName: client.name }) },
    select: { id: true },
  });
  await notifyReceivedInvoice(created.id);
  return done;
}
