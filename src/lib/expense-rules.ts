import { prisma } from "@/lib/prisma";
import { toJstDateValue } from "@/lib/time";

// ===== 経費精算のルール(JOYXSEED向けデモ) =====

export { TRANSPORT_TYPES, GASOLINE_YEN_PER_KM, transportLabel, receiptRequired, tripMultiplier, gasolineAmount, expenseItemText, PRESET_TRANSPORT_TYPES } from "@/lib/expense-constants";
export type { ExpensePresetOption } from "@/lib/expense-constants";
export type { TransportType } from "@/lib/expense-constants";

// ===== 締切: 案件終了日の翌日10時(JST)。過ぎたら申請も修正もできない =====
// 案件終了日 = スポットはその日。帯(BAND)は同じ月・同じ店舗の最後のシフトの日。
export async function caseEndDateKey(shift: { staffId: string; storeName: string; startTime: Date; workType: string }) {
  const dayKey = toJstDateValue(shift.startTime);
  if (shift.workType !== "BAND") return dayKey;
  const ym = dayKey.slice(0, 7);
  const [y, m] = ym.split("-").map(Number);
  const start = new Date(`${ym}-01T00:00:00+09:00`);
  const end = new Date(Date.UTC(y, m, 1) - 9 * 3600 * 1000);
  const last = await prisma.shift.findFirst({
    where: { staffId: shift.staffId, storeName: shift.storeName, cancelledAt: null, startTime: { gte: start, lt: end } },
    orderBy: { startTime: "desc" },
    select: { startTime: true },
  });
  return last ? toJstDateValue(last.startTime) : dayKey;
}

export function deadlineFromCaseEnd(caseEndKey: string) {
  const d = new Date(`${caseEndKey}T10:00:00+09:00`);
  return new Date(d.getTime() + 24 * 3600 * 1000);
}

export async function shiftDeadline(shift: { staffId: string; storeName: string; startTime: Date; workType: string }) {
  return deadlineFromCaseEnd(await caseEndDateKey(shift));
}

export function formatDeadline(d: Date) {
  const s = new Intl.DateTimeFormat("ja-JP", { timeZone: "Asia/Tokyo", month: "numeric", day: "numeric", weekday: "short", hour: "2-digit", minute: "2-digit" }).format(d);
  return s;
}

export function remainingText(deadline: Date, now = new Date()) {
  const ms = deadline.getTime() - now.getTime();
  if (ms <= 0) return "締切済み";
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  if (h >= 24) return `あと${Math.floor(h / 24)}日${h % 24}時間`;
  return h > 0 ? `あと${h}時間${m}分` : `あと${m}分`;
}
