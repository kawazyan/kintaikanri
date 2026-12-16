import { prisma } from "@/lib/prisma";
import { addNotice } from "@/lib/app-notice";
import { formatDeadline, shiftDeadline } from "@/lib/expense-rules";
import { toJstDateValue } from "@/lib/time";

const TWO_HOURS = 2 * 3600 * 1000;

// 交通費を日ごとに申請する人(1日あたりの交通費が自動で入る人・交通費込みの人は対象外)
export function needsDailyExpense(staff: { dailyTravelInclTax: number | null; travelExpenseIncluded: boolean | null }) {
  return !staff.dailyTravelInclTax && staff.travelExpenseIncluded !== true;
}

// 締切(案件終了日の翌日10時)の2時間前を過ぎても経費を出していない人に、スタッフ画面のトップと通知で案内する。
// 本番では定期実行(cron)。デモではページを開いたときに確認する。force=true は「今すぐ試す」用で、2時間前かどうかに関係なく締切前の未提出すべてに出す。
export async function runExpenseDeadlineReminders(opts: { now?: Date; force?: boolean; staffId?: string } = {}) {
  const now = opts.now ?? new Date();
  const since = new Date(now.getTime() - 40 * 24 * 3600 * 1000);
  const shifts = await prisma.shift.findMany({
    where: {
      cancelledAt: null,
      startTime: { gte: since, lte: now },
      ...(opts.staffId ? { staffId: opts.staffId } : {}),
      clockRecords: { some: { type: "IN" } }, // 出勤した日だけ
    },
    include: { staff: { select: { id: true, name: true, status: true, dailyTravelInclTax: true, travelExpenseIncluded: true } } },
  });
  let sent = 0;
  for (const s of shifts) {
    if (s.staff.status !== "ACTIVE" || !needsDailyExpense(s.staff)) continue;
    const deadline = await shiftDeadline(s);
    if (now >= deadline) continue;
    if (!opts.force && deadline.getTime() - now.getTime() > TWO_HOURS) continue;
    const done = await prisma.expense.count({ where: { shiftId: s.id, status: { not: "REJECTED" } } });
    if (done) continue;
    const day = toJstDateValue(s.startTime);
    await addNotice({
      audience: "STAFF",
      staffId: s.staffId,
      kind: "EXPENSE_DEADLINE_SOON",
      title: "交通費の締切が近づいています",
      body: `${s.staff.name}さん\n${day.slice(5).replace("-", "/")}（${s.storeName}）の交通費がまだ出ていません。\n締切は ${formatDeadline(deadline)} です。締切を過ぎると申請できません。\n交通費がない場合も「交通費なし」で提出してください。`,
      dedupeKey: `deadline:${s.id}`,
    });
    sent++;
  }
  return sent;
}
