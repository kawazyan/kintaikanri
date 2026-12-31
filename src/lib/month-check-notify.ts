import { prisma } from "@/lib/prisma";
import { getLineToken, sendLinePush } from "@/lib/line";
import { answerMessage, monthCheckMessage, monthCheckTarget, pendingMessage, staffCheckMessage, type AnsweredItem } from "@/lib/month-check";
import { loadMonthCheck, signMonthCheckToken } from "@/lib/month-check-data";
import { TRANSFER_NOTIFY_EMPLOYEE_CODE } from "@/lib/transfer-request-notify";
import { jstDayRange, toJstDateValue } from "@/lib/time";

const BASE_URL = "https://kintaikanri-2.vercel.app";

// その日にシフトがある全員が、出勤・退勤の両方を打刻し終えたか。
async function todayAllClockedOut(now: Date): Promise<boolean> {
  const { start, end } = jstDayRange(now);
  const shifts = await prisma.shift.findMany({
    where: { cancelledAt: null, startTime: { gte: start, lt: end }, staff: { status: "ACTIVE", simpleMode: false } },
    select: { staffId: true },
  });
  if (!shifts.length) return false;
  const clocks = await prisma.clockRecord.findMany({ where: { timestamp: { gte: start, lt: end } }, select: { staffId: true, type: true } });
  const done = new Set(clocks.map((c) => `${c.staffId}:${c.type}`));
  return shifts.every((s) => done.has(`${s.staffId}:IN`) && done.has(`${s.staffId}:OUT`));
}

// 同じ宛先・同じ月には1回だけ送る。送れなかったら記録を消して、次の回にやり直す。
// 送信済みの記録は、毎朝の出勤一覧の記録テーブルを使う(dateKeyが日付と重ならない形)。
async function sendOnce(dateKey: string, groupId: string, message: string): Promise<boolean> {
  try {
    await prisma.lineDailySummary.create({ data: { dateKey, groupId } });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") return true;
    throw error;
  }
  if (await sendLinePush(groupId, message.slice(0, 4900), dateKey)) return true;
  await prisma.lineDailySummary.delete({ where: { dateKey } });
  return false;
}

// 月末の打刻チェック。本人の分は各自のグループへ、全員分は振込申請の通知と同じグループへ送る(cronは毎分呼ばれる)。
// 同じ宛先には1日1回まで。未回答の項目がある間は、毎朝また送る。
export async function sendMonthCheck(now: Date): Promise<"skipped" | "sent" | "failed"> {
  if (!getLineToken("default") || !process.env.SESSION_SECRET) return "skipped";
  const today = toJstDateValue(now);
  const isLastDay = toJstDateValue(new Date(now.getTime() + 86_400_000)).slice(0, 7) !== today.slice(0, 7);
  const yearMonth = monthCheckTarget(now, isLastDay && (await todayAllClockedOut(now)));
  if (!yearMonth) return "skipped";

  const target = await prisma.staff.findFirst({ where: { employeeCode: TRANSFER_NOTIFY_EMPLOYEE_CODE }, select: { id: true, lineGroupId: true } });
  if (!target?.lineGroupId) return "skipped";

  const rows = await loadMonthCheck(yearMonth);
  const link = async (staffId: string) => `${BASE_URL}/month-check/${await signMonthCheckToken(staffId, yearMonth)}`;
  let ok = true;

  // 全員分: 初回は一覧、翌日からは未回答の人だけ。
  const prefix = `month-check:${yearMonth}:admin:`;
  const first = !(await prisma.lineDailySummary.findFirst({ where: { dateKey: { startsWith: prefix, lt: `${prefix}${today}` } } }));
  const pending = rows.filter((r) => r.open.length).map((r) => ({ name: r.name, count: r.open.length, hasGroup: !!r.lineGroupId }));
  if (first || pending.length) {
    let message = first
      ? monthCheckMessage(yearMonth, rows.map((r) => r.issues), `${BASE_URL}/admin/month-check`)
      : pendingMessage(yearMonth, pending, `${BASE_URL}/admin/month-check`);
    // 一覧を送るグループの本人の分は、ここにリンクを足す。
    if (rows.some((r) => r.id === target.id && r.open.length)) message += `\n\n▼ご自身の回答\n${await link(target.id)}`;
    if (!(await sendOnce(`${prefix}${today}`, target.lineGroupId, message))) ok = false;
  }

  for (const r of rows) {
    if (!r.open.length || !r.lineGroupId || r.lineGroupId === target.lineGroupId) continue;
    const message = staffCheckMessage(yearMonth, r.name, r.open, today, await link(r.id));
    if (!(await sendOnce(`month-check:${yearMonth}:${r.id}:${today}`, r.lineGroupId, message))) ok = false;
  }
  return ok ? "sent" : "failed";
}

// 本人が回答したら、全体のグループに知らせる(反映の結果も書く)。
export async function notifyAnswers(name: string, yearMonth: string, answers: AnsweredItem[]) {
  if (!getLineToken("default")) return;
  const target = await prisma.staff.findFirst({ where: { employeeCode: TRANSFER_NOTIFY_EMPLOYEE_CODE }, select: { lineGroupId: true } });
  if (!target?.lineGroupId) return;
  const message = answerMessage(name, answers, `${BASE_URL}/admin/month-check?m=${yearMonth}`);
  await sendLinePush(target.lineGroupId, message.slice(0, 4900), `month-check-answer:${name}:${Date.now()}`);
}
