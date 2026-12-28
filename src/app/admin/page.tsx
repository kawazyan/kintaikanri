import Link from "next/link";
import {
  AlertTriangle,
  Building2,
  Siren,
  CalendarCheck2,
  CalendarDays,
  ChevronRight,
  Clock3,
  DoorOpen,
  ReceiptText,
  UserCheck,
  UserX,
  Users,
} from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getTodayShiftStatusSummary } from "@/lib/attendance";
import { jstDayRange } from "@/lib/time";
import { loadUrgentItems } from "@/lib/urgent-items";
import { AdminNav } from "./admin-nav";

export default async function AdminDashboardPage() {
  await requireAdmin();

  const { start: todayStart, end: todayEnd } = jstDayRange();
  const [staffCount, shiftCount, recordCount, clientCount, pendingExpenses, todaySummary, todayIrregularCount] =
    await Promise.all([
      prisma.staff.count({ where: { status: "ACTIVE" } }),
      prisma.shift.count(),
      prisma.clockRecord.count(),
      prisma.client.count(),
      prisma.expense.count({ where: { status: "SUBMITTED" } }),
      getTodayShiftStatusSummary(),
      prisma.irregularReport.count({ where: { targetDate: { gte: todayStart, lt: todayEnd } } }),
    ]);

  const urgent = await loadUrgentItems();
  const newInvoiceCount = await prisma.receivedInvoice.count({ where: { confirmedAt: null } });
  const urgentCount = urgent.unpaid.length + urgent.amountMissing.length + urgent.orphanClocks.length;
  const yen = (n: number) => `¥${n.toLocaleString("ja-JP")}`;
  const nameOf = (n: string) => n.replace(/[\s\u3000]+/g, " ");
  const monthOf = (ym: string) => `${Number(ym.slice(5))}月分`;
  const mdOf = (d: Date) => new Intl.DateTimeFormat("ja-JP", { timeZone: "Asia/Tokyo", month: "numeric", day: "numeric", weekday: "short" }).format(d);

  const todayTiles = [
    { label: "本日稼働予定", value: todaySummary.scheduledCount, unit: "名", icon: CalendarCheck2, filter: "scheduled" },
    { label: "出勤済み", value: todaySummary.clockedIn.length, unit: "名", icon: UserCheck, filter: "clocked_in" },
    { label: "未出勤", value: todaySummary.notClockedIn.length, unit: "名", icon: UserX, filter: "not_clocked_in" },
    { label: "退勤済み", value: todaySummary.clockedOut.length, unit: "名", icon: DoorOpen, filter: "clocked_out" },
    { label: "イレギュラー報告", value: todayIrregularCount, unit: "件", icon: AlertTriangle, filter: "irregular" },
  ];

  const stats = [
    { label: "在籍スタッフ", value: staffCount, icon: Users, href: "/admin/staff" },
    { label: "登録シフト", value: shiftCount, icon: CalendarDays, href: "/admin/shifts" },
    { label: "打刻記録", value: recordCount, icon: Clock3, href: "/admin/records" },
    { label: "取引先", value: clientCount, icon: Building2, href: "/admin/clients" },
  ];

  return (
    <main className="admin-dashboard mx-auto max-w-[1440px] px-4 py-6 sm:px-7 sm:py-8">
      <AdminNav />

      <h1 className="kj-page-title">管理ダッシュボード</h1>
      <p className="mb-6 text-sm font-medium text-slate-600">勤怠・取引先・請求まで、ここからまとめて管理できます。</p>

      {newInvoiceCount > 0 ? (
        <Link href="/admin/received-invoices" className="mb-6 flex items-center gap-3 rounded-[24px] border-2 border-amber-500 bg-amber-50 p-4 text-slate-900 active:translate-y-0.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500 text-white"><ReceiptText size={20} /></span>
          <span className="min-w-0 flex-1 font-black">請求書が届いています {newInvoiceCount}件<span className="block text-xs font-medium text-slate-600">内容を確認して確定してください</span></span>
          <ChevronRight size={18} className="shrink-0 text-amber-600" />
        </Link>
      ) : null}

      {urgentCount > 0 ? (
        <section className="mb-6 rounded-[24px] border-2 border-red-500 bg-red-50 p-4 shadow-[0_10px_26px_rgba(220,38,38,.18)] sm:p-5" aria-label="急ぎ案件">
          <div className="mb-3 flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-red-600 text-white"><Siren size={20} /></span>
            <p className="text-lg font-black text-red-700">急ぎ案件 <span className="tabular-nums">{urgentCount}</span>件</p>
          </div>
          <ul className="space-y-2">
            {urgent.unpaid.map((i) => (
              <li key={`unpaid-${i.kind}-${i.staffId}-${i.closingYearMonth ?? i.paymentDate.getTime()}`}>
                <Link
                  href={i.kind === "REQUEST" ? "/admin/payments?status=REQUESTING" : `/admin/payments${i.closingYearMonth ? `?month=${i.closingYearMonth}` : ""}`}
                  className="flex items-center gap-3 rounded-2xl border border-red-200 bg-white px-4 py-3 text-sm font-bold text-slate-900 active:translate-y-0.5"
                >
                  <span className="shrink-0 rounded-lg bg-red-600 px-2 py-1 text-xs font-black text-white">{i.isToday ? "今日" : "未振込"}</span>
                  <span className="min-w-0 flex-1">
                    {nameOf(i.name)} {i.isToday ? "への支払日" : "への振込が未完了"}
                    <span className="ml-2 font-black text-red-700">{i.amount === null ? "金額未確定" : yen(i.amount)}</span>
                    <span className="ml-2 text-xs font-medium text-slate-500">
                      ({i.closingYearMonth ? `${monthOf(i.closingYearMonth)}・` : "申請・"}
                      {i.isToday ? "振込したら「振込完了」を押す" : `${i.kind === "REQUEST" ? "希望日" : "支払日"} ${mdOf(i.paymentDate)}`})
                    </span>
                  </span>
                  <ChevronRight size={18} className="shrink-0 text-red-300" />
                </Link>
              </li>
            ))}
            {urgent.amountMissing.map((i) => (
              <li key={`missing-${i.staffId}-${i.closingYearMonth}`}>
                <Link
                  href={`/admin/staff/${i.staffId}`}
                  className="flex items-center gap-3 rounded-2xl border border-red-200 bg-white px-4 py-3 text-sm font-bold text-slate-900 active:translate-y-0.5"
                >
                  <span className="shrink-0 rounded-lg bg-amber-500 px-2 py-1 text-xs font-black text-white">未入力</span>
                  <span className="min-w-0 flex-1">
                    {nameOf(i.name)} への支払い金額が未入力
                    <span className="ml-2 text-xs font-medium text-slate-500">({monthOf(i.closingYearMonth)}・支払日 {mdOf(i.paymentDate)})</span>
                  </span>
                  <ChevronRight size={18} className="shrink-0 text-red-300" />
                </Link>
              </li>
            ))}
            {urgent.orphanClocks.map((i) => (
              <li key={`orphan-${i.staffId}-${i.yearMonth}`}>
                <Link
                  href="/admin/shifts"
                  className="flex items-center gap-3 rounded-2xl border border-red-200 bg-white px-4 py-3 text-sm font-bold text-slate-900 active:translate-y-0.5"
                >
                  <span className="shrink-0 rounded-lg bg-amber-500 px-2 py-1 text-xs font-black text-white">シフトなし</span>
                  <span className="min-w-0 flex-1">
                    {nameOf(i.name)} の打刻がシフトに紐づいていません
                    <span className="ml-2 font-black text-red-700">{i.days}日分</span>
                    <span className="ml-2 text-xs font-medium text-slate-500">({monthOf(i.yearMonth)}・給与と請求から抜けます。シフトを登録してください)</span>
                  </span>
                  <ChevronRight size={18} className="shrink-0 text-red-300" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="admin-dashboard-stats grid grid-cols-2 gap-4 lg:grid-cols-4">
        {stats.map((item, index) => {
          const Icon = item.icon;
          const dark = index === 0;
          return (
            <Link
              key={item.label}
              href={item.href}
              className={`group admin-dashboard-stat rounded-[24px] p-5 shadow-[0_12px_28px_rgba(15,32,54,.13)] transition hover:-translate-y-1 active:translate-y-0.5 ${
                dark ? "border border-[#4e6888] bg-gradient-to-br from-[#27476c] to-[#0d1b30] text-white" : "border border-[#cbd7e5] bg-gradient-to-br from-white to-[#eef3fa] text-slate-950"
              }`}
            >
              <div className="flex items-start justify-between">
                <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${dark ? "bg-white/10" : "bg-slate-100"}`}>
                  <Icon size={21} />
                </span>
                <ChevronRight size={18} className={dark ? "text-slate-400" : "text-slate-300"} />
              </div>
              <p className="mt-5 text-[30px] font-black tabular-nums">{item.value.toLocaleString("ja-JP")}</p>
              <p className={`mt-1 text-sm font-bold ${dark ? "kj-admin-light-copy text-slate-300" : "text-slate-500"}`}>{item.label}</p>
            </Link>
          );
        })}
      </section>

      <section className="mt-5 grid gap-4">
        <Link href="/admin/expenses" className="admin-dashboard-expenses flex items-center gap-4 rounded-[24px] border border-[#cbd7e5] bg-gradient-to-r from-white to-[#eef3fa] p-5 shadow-[0_12px_28px_rgba(15,32,54,.1)] transition hover:-translate-y-0.5 active:translate-y-0.5">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#e3ebf5] text-[#244a76]"><ReceiptText size={25} /></span>
          <div>
            <p className="text-xs font-bold text-slate-500">未確認の経費申請</p>
            <p className="mt-1 text-2xl font-black text-slate-950">{pendingExpenses}件</p>
          </div>
          <ChevronRight className="ml-auto text-slate-300" />
        </Link>
      </section>

      <section className="admin-dashboard-today mt-8 rounded-[28px] border border-[#cbd7e5] bg-white/80 p-4 shadow-[0_14px_30px_rgba(15,32,54,.09)] sm:p-6">
        <p className="mb-3 text-xs font-black tracking-[0.18em] text-[#244a76]">今日の稼働状況</p>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-5">
          {todayTiles.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.filter}
                href={`/admin/today?filter=${item.filter}`}
                className="rounded-[20px] border border-[#d4dfec] bg-gradient-to-br from-white to-[#f1f5fb] p-4 shadow-[0_8px_18px_rgba(15,32,54,.08)] transition hover:-translate-y-1 active:translate-y-0.5"
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100">
                  <Icon size={18} />
                </span>
                <p className="mt-3 text-2xl font-black tabular-nums text-slate-950">
                  {item.value}
                  <span className="ml-0.5 text-xs font-bold text-slate-400">{item.unit}</span>
                </p>
                <p className="mt-1 text-xs font-bold text-slate-500">{item.label}</p>
              </Link>
            );
          })}
        </div>
      </section>
    </main>
  );
}
