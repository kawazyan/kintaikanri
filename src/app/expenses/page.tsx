import Link from "next/link";
import { redirect } from "next/navigation";
import { getStaffId } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { currentJstYearMonth, toJstDateValue } from "@/lib/time";
import { BottomTabBar } from "@/components/bottom-tab-bar";
import { SubmitButton } from "@/components/submit-button";
import { deleteSubmittedExpense } from "./actions";
import { formatDeadline, remainingText, shiftDeadline, transportLabel } from "@/lib/expense-rules";
import { needsDailyExpense, runExpenseDeadlineReminders } from "@/lib/expense-reminder";
import { expenseCategoryText } from "@/lib/audit";

const statusLabel = (s: string) => (s === "SUBMITTED" ? "申請中" : s === "APPROVED" ? "承認済み" : s === "REJECTED" ? "却下" : "下書き");
const WD = ["日", "月", "火", "水", "木", "金", "土"];
const dayLabel = (d: Date) => {
  const k = toJstDateValue(d);
  const w = new Date(`${k}T12:00:00+09:00`).getDay();
  return `${Number(k.slice(5, 7))}/${Number(k.slice(8))}（${WD[w]}）`;
};

export default async function ExpensesPage({ searchParams }: { searchParams: Promise<{ done?: string; edited?: string }> }) {
  const staffId = await getStaffId();
  if (!staffId) redirect("/");
  const sp = await searchParams;
  const now = new Date();
  await runExpenseDeadlineReminders({ now, staffId });
  const ym = currentJstYearMonth();
  const since = new Date(now.getTime() - 21 * 24 * 3600 * 1000);
  const [staff, items, shifts, autoRules, notices] = await Promise.all([
    prisma.staff.findUnique({ where: { id: staffId }, select: { dailyTravelInclTax: true, travelExpenseIncluded: true } }),
    prisma.expense.findMany({ where: { staffId, expenseDate: { gte: new Date(now.getTime() - 45 * 24 * 3600 * 1000) } }, orderBy: [{ expenseDate: "desc" }, { createdAt: "desc" }] }),
    prisma.shift.findMany({ where: { staffId, cancelledAt: null, startTime: { gte: since, lte: now } }, orderBy: { startTime: "desc" } }),
    prisma.staffExpenseRule.findMany({ where: { staffId, fromMonth: { lte: ym } } }),
    prisma.appNotice.findMany({ where: { audience: "STAFF", staffId, kind: "EXPENSE_DEADLINE_SOON", readAt: null }, orderBy: { createdAt: "desc" }, take: 3 }),
  ]);
  const daily = staff ? needsDailyExpense(staff) : true;
  const rows = await Promise.all(
    shifts.map(async (s) => {
      const deadline = await shiftDeadline(s);
      const mine = items.filter((x) => x.shiftId === s.id && x.status !== "REJECTED");
      return { s, deadline, mine };
    })
  );
  const monthTotal = items.filter((x) => x.yearMonth === ym && x.status !== "REJECTED").reduce((a, x) => a + x.amountTaxInclusive, 0);

  return (
    <main className="request-screen min-h-dvh text-slate-100">
      <div className="mx-auto max-w-md px-4 pb-28 pt-[calc(100px_+_env(safe-area-inset-top))]">
        <h1 className="text-2xl font-black">経費精算</h1>
        <p className="mt-1 text-sm text-slate-400">出勤した日ごとに申請します。締切は案件終了日の翌日10時です。</p>

        {sp.done && <p className="mt-4 rounded-2xl bg-emerald-50 p-3 text-sm font-black text-emerald-800">申請しました。</p>}
        {sp.edited && <p className="mt-4 rounded-2xl bg-emerald-50 p-3 text-sm font-black text-emerald-800">直しました。管理者に通知が届きます。</p>}

        {notices.map((n) => (
          <div key={n.id} className="mt-4 rounded-2xl border-2 border-red-300 bg-red-50 p-4 text-red-900">
            <p className="text-sm font-black">⚠ {n.title}</p>
            <p className="mt-1 whitespace-pre-line text-xs font-bold">{n.body}</p>
          </div>
        ))}

        <div className="mt-5 rounded-3xl bg-[#0f1e2d] p-5 text-white shadow-lg">
          <p className="text-xs font-bold text-slate-300">今月の申請額（税込）</p>
          <p className="mt-1 text-3xl font-black">¥{monthTotal.toLocaleString()}</p>
          <p className="mt-2 text-xs text-slate-400">ガソリン代は距離から自動計算（領収書不要）。高速代・公共交通機関などは領収書の写真が必要です。</p>
        </div>

        {(!daily || autoRules.length > 0) && (
          <div className="mt-4 rounded-3xl border-2 border-emerald-300 bg-emerald-50 p-4 text-emerald-950">
            <p className="text-sm font-black">✅ 交通費は毎日の出勤から自動で入ります</p>
            <p className="mt-1 text-xs font-bold">高速代・駐車場代など、それ以外にかかった分だけ申請してください。</p>
          </div>
        )}

        <h2 className="mt-6 text-sm font-black text-slate-300">出勤した日（直近3週間）</h2>
        <section className="mt-2 overflow-hidden rounded-3xl bg-white text-slate-900 shadow-sm ring-1 ring-black/5">
          {rows.length ? (
            rows.map(({ s, deadline, mine }) => {
              const closed = now >= deadline;
              return (
                <div key={s.id} className="flex items-center justify-between gap-3 border-b p-4 last:border-0">
                  <div className="min-w-0">
                    <p className="text-sm font-black">{dayLabel(s.startTime)} <span className="ml-1 text-xs font-bold text-slate-500">{s.storeName}</span></p>
                    <p className={`mt-1 text-[11px] font-bold ${closed ? "text-slate-400" : deadline.getTime() - now.getTime() < 2 * 3600 * 1000 ? "text-red-600" : "text-amber-700"}`}>
                      締切 {formatDeadline(deadline)}・{remainingText(deadline, now)}
                    </p>
                    {mine.length > 0 && (
                      <p className="mt-1 text-[11px] font-bold text-emerald-700">
                        申請済み {mine.map((x) => `${x.category === "TRAVEL" ? transportLabel(x.transportType) : expenseCategoryText(x.category)} ¥${x.amountTaxInclusive.toLocaleString()}`).join("・")}
                      </p>
                    )}
                  </div>
                  {closed ? (
                    <span className="shrink-0 rounded-full bg-slate-100 px-3 py-1 text-xs font-black text-slate-400">{mine.length ? "提出済み" : "締切済み"}</span>
                  ) : (
                    <Link href={`/expenses/new?shift=${s.id}`} className={`shrink-0 rounded-full px-3 py-2 text-xs font-black ${mine.length ? "bg-slate-100 text-slate-700" : "bg-[#b91c1c] text-white"}`}>
                      {mine.length ? "追加する" : daily ? "申請する" : "申請する"}
                    </Link>
                  )}
                </div>
              );
            })
          ) : (
            <p className="p-5 text-sm text-slate-400">直近3週間の出勤はありません。</p>
          )}
        </section>
        <Link href="/expenses/new" className="mt-3 block rounded-2xl border border-slate-500 py-3 text-center text-sm font-black text-slate-200">
          シフトにない日の経費を申請する
        </Link>

        <h2 className="mt-6 text-sm font-black text-slate-300">申請した経費</h2>
        <section className="mt-2 overflow-hidden rounded-3xl bg-white text-slate-900 shadow-sm ring-1 ring-black/5">
          {items.length ? (
            items.map((x) => {
              const editable = x.status === "SUBMITTED" && (!x.deadlineAt || now < x.deadlineAt);
              return (
                <div key={x.id} className="border-b p-4 last:border-0">
                  <div className="flex justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-black">
                        {x.category === "TRAVEL" ? transportLabel(x.transportType) : expenseCategoryText(x.category)}
                        {x.tripType && <span className="ml-1 text-xs font-bold text-slate-500">{x.tripType === "ROUND" ? "往復" : "片道"}</span>}
                        <span className="ml-1 text-xs font-bold text-slate-400">{dayLabel(x.expenseDate)}</span>
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        {[x.siteName, x.siteAddress].filter(Boolean).join("・") || x.storeName || "—"}
                        {x.distanceKm != null && `・片道${x.distanceKm}km`}
                      </p>
                      <p className="mt-1 text-[11px] text-slate-400">
                        {x.receiptImage ? "領収書あり" : "領収書なし"}
                        {x.editCount > 0 && `・${x.editCount}回修正`}
                        {x.description && `・${x.description}`}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="font-black">¥{x.amountTaxInclusive.toLocaleString()}</p>
                      <p className="mt-1 text-xs font-bold text-slate-400">{statusLabel(x.status)}</p>
                      {editable && (
                        <div className="mt-2 flex justify-end gap-3">
                          <Link href={`/expenses/${x.id}/edit`} className="text-xs font-black text-blue-600">直す</Link>
                          <form action={deleteSubmittedExpense.bind(null, x.id)}>
                            <SubmitButton className="text-xs font-bold text-red-600">取消</SubmitButton>
                          </form>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          ) : (
            <p className="p-5 text-sm text-slate-400">まだ経費はありません。</p>
          )}
        </section>
      </div>
      <BottomTabBar />
    </main>
  );
}
