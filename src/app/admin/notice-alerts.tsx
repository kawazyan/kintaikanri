import Link from "next/link";
import { BellRing, ChevronRight } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { runExpenseDeadlineReminders } from "@/lib/expense-reminder";
import { jstDayRange } from "@/lib/time";

// 管理画面トップのアラート(経費の編集・締切前の未提出・起床報告の未報告)。本番では同じ内容をメール・公式LINEでも送れる。
export async function AdminNoticeAlerts() {
  await runExpenseDeadlineReminders();
  const { start, end } = jstDayRange();
  const [unread, deadlineSoon, todayShifts, wakeups] = await Promise.all([
    prisma.appNotice.findMany({ where: { audience: "ADMIN", readAt: null }, orderBy: { createdAt: "desc" }, take: 5 }),
    prisma.appNotice.count({ where: { audience: "STAFF", kind: "EXPENSE_DEADLINE_SOON", readAt: null } }),
    prisma.shift.findMany({ where: { cancelledAt: null, startTime: { gte: start, lt: end } }, select: { staffId: true, startTime: true } }),
    prisma.wakeUpReport.findMany({ where: { reportedAt: { gte: start, lt: end } }, select: { staffId: true } }),
  ]);
  const reported = new Set(wakeups.map((w) => w.staffId));
  const notWoken = new Set(todayShifts.filter((s) => !reported.has(s.staffId)).map((s) => s.staffId)).size;
  if (!unread.length && !deadlineSoon && !notWoken) return null;
  return (
    <section className="mb-6 rounded-[24px] border-2 border-amber-400 bg-amber-50 p-4 sm:p-5" aria-label="通知">
      <div className="mb-3 flex items-center gap-2">
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500 text-white"><BellRing size={20} /></span>
        <p className="text-lg font-black text-amber-900">お知らせ</p>
        <Link href="/admin/notices" className="ml-auto text-sm font-black text-amber-800 underline">通知の一覧・メール/LINEの見本</Link>
      </div>
      <ul className="space-y-2">
        {unread.map((n) => (
          <li key={n.id}>
            <Link href="/admin/notices" className="flex items-center gap-3 rounded-2xl border border-amber-200 bg-white px-4 py-3 text-sm font-bold text-slate-900">
              <span className="shrink-0 rounded-lg bg-amber-500 px-2 py-1 text-xs font-black text-white">{n.kind === "EXPENSE_EDITED" ? "経費編集" : "通知"}</span>
              <span className="min-w-0 flex-1">{n.title}<span className="ml-2 text-xs font-medium text-slate-500">{n.body.split("\n")[1] ?? ""}</span></span>
              <ChevronRight size={18} className="shrink-0 text-amber-300" />
            </Link>
          </li>
        ))}
        {deadlineSoon > 0 && (
          <li>
            <Link href="/admin/notices" className="flex items-center gap-3 rounded-2xl border border-amber-200 bg-white px-4 py-3 text-sm font-bold text-slate-900">
              <span className="shrink-0 rounded-lg bg-red-600 px-2 py-1 text-xs font-black text-white">締切前</span>
              <span className="min-w-0 flex-1">交通費の締切2時間前で未提出のスタッフに案内しました（{deadlineSoon}件）</span>
              <ChevronRight size={18} className="shrink-0 text-amber-300" />
            </Link>
          </li>
        )}
        {notWoken > 0 && (
          <li>
            <Link href="/admin/wakeups" className="flex items-center gap-3 rounded-2xl border border-amber-200 bg-white px-4 py-3 text-sm font-bold text-slate-900">
              <span className="shrink-0 rounded-lg bg-slate-700 px-2 py-1 text-xs font-black text-white">起床報告</span>
              <span className="min-w-0 flex-1">今日のシフトで起床報告がまだのスタッフ {notWoken}名</span>
              <ChevronRight size={18} className="shrink-0 text-amber-300" />
            </Link>
          </li>
        )}
      </ul>
    </section>
  );
}
