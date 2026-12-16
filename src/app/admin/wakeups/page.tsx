import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { AdminNav } from "../admin-nav";
import { jstDayRange } from "@/lib/time";

const hm = (d: Date) => new Intl.DateTimeFormat("ja-JP", { timeZone: "Asia/Tokyo", hour: "2-digit", minute: "2-digit" }).format(d);

export default async function AdminWakeupsPage() {
  await requireAdmin();
  const now = new Date();
  const { start, end } = jstDayRange(now);
  const [shifts, reports] = await Promise.all([
    prisma.shift.findMany({ where: { cancelledAt: null, startTime: { gte: start, lt: end } }, include: { staff: { select: { id: true, name: true } } }, orderBy: { startTime: "asc" } }),
    prisma.wakeUpReport.findMany({ where: { reportedAt: { gte: start, lt: end } } }),
  ]);
  const byStaff = new Map(reports.map((r) => [r.staffId, r]));
  const done = shifts.filter((s) => byStaff.has(s.staffId)).length;

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 text-slate-100">
      <AdminNav />
      <h1 className="text-2xl font-black">起床報告（今日）</h1>
      <p className="mt-1 text-sm text-slate-400">シフトの日の朝に、スタッフが打刻画面の「起床報告」を押すとここに出ます。報告済み {done} / {shifts.length} 名</p>
      <div className="mt-5 overflow-hidden rounded-2xl border border-slate-700">
        <table className="w-full text-sm">
          <thead className="bg-slate-900 text-left text-xs text-slate-400">
            <tr><th className="p-3">スタッフ</th><th className="p-3">店舗・現場</th><th className="p-3">開始</th><th className="p-3">起床報告</th></tr>
          </thead>
          <tbody>
            {shifts.map((s) => {
              const r = byStaff.get(s.staffId);
              const late = !r && now.getTime() > s.startTime.getTime() - 90 * 60 * 1000;
              return (
                <tr key={s.id} className="border-t border-slate-800">
                  <td className="p-3 font-black">{s.staff.name}</td>
                  <td className="p-3 text-slate-300">{s.storeName}</td>
                  <td className="p-3">{hm(s.startTime)}</td>
                  <td className="p-3">
                    {r ? (
                      <span className="rounded-full bg-emerald-500/20 px-2 py-1 text-xs font-black text-emerald-300">{hm(r.reportedAt)} 報告済み</span>
                    ) : (
                      <span className={`rounded-full px-2 py-1 text-xs font-black ${late ? "bg-red-500/20 text-red-300" : "bg-slate-800 text-slate-400"}`}>{late ? "未報告（開始90分前を過ぎています）" : "未報告"}</span>
                    )}
                  </td>
                </tr>
              );
            })}
            {!shifts.length && <tr><td className="p-4 text-slate-400" colSpan={4}>今日のシフトはありません。</td></tr>}
          </tbody>
        </table>
      </div>
    </main>
  );
}
