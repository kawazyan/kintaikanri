import Link from "next/link";
import { AlarmClock, PlayCircle, ReceiptText, ChevronRight } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { jstDayRange, toJstDateValue } from "@/lib/time";
import { runExpenseDeadlineReminders } from "@/lib/expense-reminder";
import { SubmitButton } from "@/components/submit-button";
import { reportWakeUp, markMyNoticeRead } from "./wakeup-actions";

const hm = (d: Date) => new Intl.DateTimeFormat("ja-JP", { timeZone: "Asia/Tokyo", hour: "2-digit", minute: "2-digit" }).format(d);

// JOYXSEED向けデモで追加: 起床報告・スタッフあてのお知らせ・研修動画と経費精算への入口
export async function StaffExtras({ staffId }: { staffId: string }) {
  await runExpenseDeadlineReminders({ staffId });
  const now = new Date();
  const { start, end } = jstDayRange(now);
  const [todayShift, report, notices] = await Promise.all([
    prisma.shift.findFirst({ where: { staffId, cancelledAt: null, startTime: { gte: start, lt: end } }, orderBy: { startTime: "asc" } }),
    prisma.wakeUpReport.findUnique({ where: { staffId_dateKey: { staffId, dateKey: toJstDateValue(now) } } }),
    prisma.appNotice.findMany({ where: { staffId, audience: "STAFF", readAt: null }, orderBy: { createdAt: "desc" }, take: 5 }),
  ]);

  return (
    <div className="flex flex-col gap-3">
      {notices.map((n) => (
        <section key={n.id} className="rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-slate-900 shadow-sm">
          <p className="text-sm font-black text-amber-800">⚠ {n.title}</p>
          <p className="mt-1 whitespace-pre-line text-xs text-slate-700">{n.body}</p>
          <div className="mt-2 flex gap-2">
            {n.kind === "EXPENSE_DEADLINE_SOON" && (
              <Link href="/expenses" className="rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-black text-white">経費精算を開く</Link>
            )}
            <form action={markMyNoticeRead.bind(null, n.id)}>
              <SubmitButton className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-600">確認した</SubmitButton>
            </form>
          </div>
        </section>
      ))}

      {todayShift && (
        <section className="rounded-2xl bg-white/95 px-4 py-3 text-slate-900 shadow-sm">
          <div className="flex items-center gap-3">
            <AlarmClock className="shrink-0 text-blue-600" size={28} />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-black">起床報告</p>
              <p className="text-xs text-slate-500">今日 {hm(todayShift.startTime)}〜 {todayShift.storeName}</p>
            </div>
            {report ? (
              <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-black text-emerald-700">{hm(report.reportedAt)} 報告済み</span>
            ) : (
              <form action={reportWakeUp}>
                <SubmitButton className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-black text-white">起きました</SubmitButton>
              </form>
            )}
          </div>
        </section>
      )}

      <div className="grid grid-cols-2 gap-3">
        <Link href="/training" className="flex items-center gap-2 rounded-2xl bg-white/95 px-3 py-3 text-slate-900 shadow-sm">
          <PlayCircle className="shrink-0 text-rose-600" size={26} />
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-black">研修動画</span>
            <span className="block text-[11px] text-slate-500">仕事の流れを確認</span>
          </span>
          <ChevronRight size={14} className="text-slate-400" />
        </Link>
        <Link href="/expenses" className="flex items-center gap-2 rounded-2xl bg-white/95 px-3 py-3 text-slate-900 shadow-sm">
          <ReceiptText className="shrink-0 text-emerald-600" size={26} />
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-black">経費精算</span>
            <span className="block text-[11px] text-slate-500">締切は翌日10時</span>
          </span>
          <ChevronRight size={14} className="text-slate-400" />
        </Link>
      </div>
    </div>
  );
}
