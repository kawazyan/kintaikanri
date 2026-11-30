"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

// 送付済みの請求書の入金状況を記録する(表示だけの記録。請求書の金額・状態・売上・粗利は変えない)。
//   PAID = 入金済(入金額 = 請求の税込合計)
//   DIFF = 相違有(入金額を手入力。税込)
//   NONE = 未入金(記録を消す)
export async function setInvoicePayment(id: string, status: "PAID" | "DIFF" | "NONE", receivedAmount?: number) {
  await requireAdmin();
  const inv = await prisma.invoice.findUnique({ where: { id }, select: { status: true, totalInclTax: true } });
  if (!inv || (inv.status !== "FINALIZED" && inv.status !== "REISSUED")) return { ok: false as const, error: "送付済みの請求書ではありません" };

  if (status === "DIFF") {
    if (receivedAmount === undefined || !Number.isInteger(receivedAmount) || receivedAmount < 0) return { ok: false as const, error: "入金額を、0以上の整数（円）で入力してください" };
    if (receivedAmount === inv.totalInclTax) return { ok: false as const, error: "請求額と同じ金額です。「入金済」を押してください" };
  }
  const data =
    status === "PAID"
      ? { paymentStatus: "PAID", receivedAmount: inv.totalInclTax, paymentUpdatedAt: new Date() }
      : status === "DIFF"
        ? { paymentStatus: "DIFF", receivedAmount: receivedAmount!, paymentUpdatedAt: new Date() }
        : { paymentStatus: null, receivedAmount: null, paymentUpdatedAt: new Date() };
  await prisma.invoice.update({ where: { id }, data });
  revalidatePath("/admin/invoices");
  return { ok: true as const };
}
