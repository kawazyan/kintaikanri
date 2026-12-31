import { jwtVerify, SignJWT } from "jose";
import { prisma } from "@/lib/prisma";
import { askItems, findIssues, itemKey } from "@/lib/month-check";
import { jstMonthRange, toJstDateValue } from "@/lib/time";

// 1か月分の、全員の打刻の抜けと回答。
export async function loadMonthCheck(yearMonth: string, onlyStaffId?: string) {
  const { start, end } = jstMonthRange(yearMonth);
  const staffId = onlyStaffId;
  const [staff, shifts, clocks, irregular, simple, answers] = await Promise.all([
    prisma.staff.findMany({ where: { status: "ACTIVE", simpleMode: false, id: staffId }, select: { id: true, name: true, lineGroupId: true }, orderBy: { employeeCode: "asc" } }),
    prisma.shift.findMany({ where: { staffId, cancelledAt: null, startTime: { gte: start, lt: end } }, select: { staffId: true, startTime: true } }),
    prisma.clockRecord.findMany({ where: { staffId, timestamp: { gte: start, lt: end } }, select: { staffId: true, type: true, timestamp: true } }),
    prisma.irregularReport.findMany({ where: { staffId, reportType: { in: ["ABSENCE", "SAME_DAY_ABSENCE"] }, targetDate: { gte: start, lt: end } }, select: { staffId: true, targetDate: true } }),
    prisma.simpleAttendanceEntry.findMany({ where: { staffId, kind: "ABSENT", date: { startsWith: yearMonth } }, select: { staffId: true, date: true } }),
    prisma.monthCheckAnswer.findMany({ where: { staffId, date: { startsWith: yearMonth } } }),
  ]);
  return staff.map((s) => {
    const issues = findIssues({
      name: s.name,
      shifts: shifts.filter((x) => x.staffId === s.id),
      clocks: clocks.filter((x) => x.staffId === s.id),
      absenceDates: [
        ...irregular.filter((x) => x.staffId === s.id).map((x) => toJstDateValue(x.targetDate)),
        ...simple.filter((x) => x.staffId === s.id).map((x) => x.date),
      ],
    });
    const mine = answers.filter((a) => a.staffId === s.id);
    const answered = new Set(mine.map(itemKey));
    const outDates = new Set(clocks.filter((x) => x.staffId === s.id && x.type === "OUT").map((x) => toJstDateValue(x.timestamp)));
    const shiftDates = new Set(shifts.filter((x) => x.staffId === s.id).map((x) => toJstDateValue(x.startTime)));
    const items = askItems(issues).map((x) => ({ ...x, hasOut: outDates.has(x.date), hasShift: shiftDates.has(x.date) }));
    return { ...s, issues, items, open: items.filter((x) => !answered.has(itemKey(x))), answers: mine };
  });
}

// 本人の回答リンク。署名つきなので、他の人や他の月に書き換えられない。
const key = () => new TextEncoder().encode(`month-check:${process.env.SESSION_SECRET}`);

export async function signMonthCheckToken(staffId: string, yearMonth: string): Promise<string> {
  return new SignJWT({ staffId, yearMonth }).setProtectedHeader({ alg: "HS256" }).setExpirationTime("60d").sign(key());
}

export async function readMonthCheckToken(token: string): Promise<{ staffId: string; yearMonth: string } | null> {
  if (!process.env.SESSION_SECRET) return null;
  try {
    const { payload } = await jwtVerify(token, key(), { algorithms: ["HS256"] });
    return payload as { staffId: string; yearMonth: string };
  } catch {
    return null;
  }
}

// 本人に確認を送った記録(スタッフごと)。
export async function loadMonthCheckSends(yearMonth: string) {
  const prefix = `month-check:${yearMonth}:`;
  const rows = await prisma.lineDailySummary.findMany({ where: { dateKey: { startsWith: prefix } }, select: { dateKey: true, sentAt: true } });
  const sends = new Map<string, { day: string; sentAt: Date }[]>();
  for (const r of rows) {
    const [staffId, day] = r.dateKey.slice(prefix.length).split(":");
    if (staffId === "admin" || !day) continue;
    (sends.get(staffId) ?? sends.set(staffId, []).get(staffId)!).push({ day, sentAt: r.sentAt });
  }
  return sends;
}
