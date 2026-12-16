"use server";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { runExpenseDeadlineReminders } from "@/lib/expense-reminder";

export async function markAllNoticesRead() {
  await requireAdmin();
  await prisma.appNotice.updateMany({ where: { audience: "ADMIN", readAt: null }, data: { readAt: new Date() } });
  revalidatePath("/admin");
  revalidatePath("/admin/notices");
}

// デモ用: 「締切2時間前の案内」を今すぐ出す(締切前で未提出の日すべて)
export async function triggerDeadlineRemindersNow() {
  await requireAdmin();
  await runExpenseDeadlineReminders({ force: true });
  revalidatePath("/admin");
  revalidatePath("/admin/notices");
}
