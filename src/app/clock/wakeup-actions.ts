"use server";
import { revalidatePath } from "next/cache";
import { getStaffId } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { jstDayRange, toJstDateValue } from "@/lib/time";

export async function reportWakeUp() {
  const staffId = await getStaffId();
  if (!staffId) return;
  const now = new Date();
  const { start, end } = jstDayRange(now);
  const shift = await prisma.shift.findFirst({ where: { staffId, cancelledAt: null, startTime: { gte: start, lt: end } }, orderBy: { startTime: "asc" } });
  const dateKey = toJstDateValue(now);
  await prisma.wakeUpReport.upsert({
    where: { staffId_dateKey: { staffId, dateKey } },
    create: { staffId, dateKey, shiftId: shift?.id ?? null, reportedAt: now },
    update: {},
  });
  revalidatePath("/clock");
  revalidatePath("/admin/wakeups");
}

export async function markMyNoticeRead(id: string) {
  const staffId = await getStaffId();
  if (!staffId) return;
  await prisma.appNotice.updateMany({ where: { id, staffId, audience: "STAFF" }, data: { readAt: new Date() } });
  revalidatePath("/clock");
}
