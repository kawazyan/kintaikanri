import { prisma } from "@/lib/prisma";
import { planApply, type Plan } from "@/lib/month-check-apply";
import { jstDayRange } from "@/lib/time";

// 今のシフトと打刻を読んで、回答の反映内容を決める。
export async function planFor(t: { staffId: string; date: string; issue: string; choice: string; detail: string | null }): Promise<Plan> {
  const day = (d: string) => jstDayRange(new Date(`${d}T12:00:00+09:00`));
  const { start, end } = day(t.date);
  const moveTo = (t.choice === "ABSENT_SUB" || t.choice === "SHIFT_CHANGE") && t.detail && /^\d{4}-\d{2}-\d{2}$/.test(t.detail) ? day(t.detail) : null;
  const [shifts, clocks, target] = await Promise.all([
    prisma.shift.findMany({ where: { staffId: t.staffId, cancelledAt: null, startTime: { gte: start, lt: end } }, select: { id: true, startTime: true, endTime: true, storeName: true } }),
    prisma.clockRecord.findMany({ where: { staffId: t.staffId, timestamp: { gte: start, lt: end } }, select: { type: true, timestamp: true } }),
    moveTo ? prisma.shift.count({ where: { staffId: t.staffId, cancelledAt: null, startTime: { gte: moveTo.start, lt: moveTo.end } } }) : 0,
  ]);
  return planApply({ ...t, shifts, clocks, targetHasShift: target > 0, now: new Date() });
}
