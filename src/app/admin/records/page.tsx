import { mapUrl } from "@/lib/geocode";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { currentJstYearMonth, formatJst, jstDayRange, jstMonthRange, yearMonthLabel } from "@/lib/time";
import { loadStaffAttendanceDetail } from "@/lib/staff-month-summary";
import { AttendancePanel } from "./attendance-panel";
import { AdminNav } from "../admin-nav";
import { bulkApproveMissedClockOut, deleteClockRecord } from "./actions";
import type { Prisma } from "@prisma/client";

const FIELD_CLASS =
  "rounded-lg border border-slate-700 bg-slate-900/60 px-2 py-1 text-slate-100 focus:border-blue-500 focus:outline-none";

export default async function AdminRecordsPage({
  searchParams,
}: {
  searchParams: Promise<{ staffId?: string; month?: string; date?: string; unlinkedOnly?: string; approved?: string; skipped?: string; reasons?: string }>;
}) {
  await requireAdmin();
  const { staffId, month: monthRaw, date, unlinkedOnly, approved, skipped, reasons } = await searchParams;
  const month = monthRaw && /^\d{4}-\d{2}$/.test(monthRaw) ? monthRaw : undefined;

  const where: Prisma.ClockRecordWhereInput = {};
  if (staffId) where.staffId = staffId;
  // 日付を指定したときは日付を優先し、日付が空なら月で絞り込む(月だけの指定もできる)。
  if (date) {
    const { start, end } = jstDayRange(new Date(`${date}T00:00:00+09:00`));
    where.timestamp = { gte: start, lt: end };
  } else if (month) {
    const { start, end } = jstMonthRange(month);
    where.timestamp = { gte: start, lt: end };
  }

  const [fetched, staffList] = await Promise.all([
    prisma.clockRecord.findMany({
      where,
      include: {
        staff: true,
        shift: { select: { staffId: true, cancelledAt: true, cancellationReason: true } },
      },
      orderBy: { timestamp: "desc" },
      // 「集計対象外のみ」はDBのwhereでは絞り込めない条件(紐付き先シフトの
      // スタッフ不一致)を含むため、取得件数を広げて取得後にJS側で判定する。
      take: unlinkedOnly === "1" || (month && !date) ? 1000 : 200,
    }),
    prisma.staff.findMany({ orderBy: { employeeCode: "asc" } }),
  ]);

  // 集計対象外になる3パターン: ①シフト外(未紐付け) ②紐付き先シフトが
  // キャンセル済み ③紐付き先シフトが別のスタッフのもの(打刻自体は
  // staffId通りでも、紐付け先の取り違えで本人の集計に反映されない)。
  const isUncounted = (r: (typeof fetched)[number]) =>
    !r.shiftId || !!r.shift?.cancelledAt || (!!r.shift && r.shift.staffId !== r.staffId);
  const records = unlinkedOnly === "1" ? fetched.filter(isUncounted).slice(0, 200) : fetched;

  // スタッフを選んだときは、そのスタッフの月の勤怠(出勤日数・打刻漏れ・定時超過打刻・欠勤・遅刻/早退の申請)を上に表示する。
  // 対象の月は、日付を指定していればその日の月、月の指定があればその月、どちらもなければ今月。
  const summaryMonth = date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date.slice(0, 7) : (month ?? currentJstYearMonth());
  const selectedStaff = staffId ? staffList.find((s) => s.id === staffId) : undefined;
  const attendance = selectedStaff ? await loadStaffAttendanceDetail(selectedStaff.id, summaryMonth) : null;

  // 退勤打刻漏れ: シフトに紐づく出勤打刻があり、同じシフトに退勤打刻がなく、シフトがすでに終わっているもの。
  // 絞り込み条件(スタッフ・月・日付)に合わせて表示する。承認時にサーバー側でも再判定する。
  const nowForMissed = new Date();
  const inCandidates = await prisma.clockRecord.findMany({
    where: { ...where, type: "IN", shiftId: { not: null }, shift: { cancelledAt: null, endTime: { lte: nowForMissed } } },
    include: { staff: true, shift: true },
    orderBy: { timestamp: "desc" },
    take: 500,
  });
  const outShiftIds = new Set(
    (
      await prisma.clockRecord.findMany({
        where: { type: "OUT", shiftId: { in: inCandidates.map((r) => r.shiftId as string) } },
        select: { shiftId: true },
      })
    ).map((r) => r.shiftId),
  );
  const missedOut = inCandidates.filter(
    (r) => r.shift && r.shift.staffId === r.staffId && r.timestamp < r.shift.endTime && !outShiftIds.has(r.shiftId),
  );

  return (
    <main className="mx-auto max-w-5xl px-4 py-8">
      <AdminNav />
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="kj-page-title">
          打刻記録一覧
        </h1>
        <Link
          href="/admin/records/new"
          className="rounded-lg bg-gradient-to-r from-blue-600 to-cyan-500 px-3 py-1.5 text-sm text-white shadow-md shadow-blue-950/50 active:scale-[0.98]"
        >
          + 打刻を代わりに登録
        </Link>
        <form method="get" className="flex flex-wrap items-end gap-3 text-sm text-slate-400">
          <label className="flex flex-col gap-1">
            スタッフ
            <select id="staffId" name="staffId" defaultValue={staffId ?? ""} className={FIELD_CLASS}>
              <option value="">全員</option>
              {staffList.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}({s.employeeCode}){s.status === "RETIRED" ? " - 退職済み" : ""}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            月
            <input type="month" name="month" defaultValue={month ?? ""} className={FIELD_CLASS} />
          </label>
          <label className="flex flex-col gap-1">
            日付(指定すると月より優先)
            <input type="date" name="date" defaultValue={date ?? ""} className={FIELD_CLASS} />
          </label>
          <label className="flex items-center gap-1.5 pb-1.5 text-slate-300">
            <input type="checkbox" name="unlinkedOnly" value="1" defaultChecked={unlinkedOnly === "1"} />
            集計対象外のみ(シフト外／キャンセル済み／スタッフ不一致)
          </label>
          <button
            type="submit"
            className="rounded-lg bg-gradient-to-r from-blue-600 to-cyan-500 px-3 py-1.5 text-white shadow-md shadow-blue-950/50 active:scale-[0.98]"
          >
            絞り込み
          </button>
          <Link href="/admin/records" className="text-blue-400 underline">
            クリア
          </Link>
        </form>
      </div>

      {approved !== undefined && (
        <p className="mb-4 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-300">
          {approved}件を定時で承認しました。
          {Number(skipped ?? 0) > 0 && ` ${skipped}件は対象外のため飛ばしました(${reasons ?? ""})。`}
        </p>
      )}

      <section className="mb-4 rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
        <h2 className="mb-1 text-sm font-bold text-slate-200">退勤打刻漏れ({missedOut.length}件)</h2>
        <p className="mb-3 text-xs text-slate-500">
          出勤打刻だけで退勤がないシフトです(絞り込み条件に連動)。承認すると、シフトの終了時刻(定時)で退勤を自動登録します。チェックを外した分は承認されません。
        </p>
        {missedOut.length === 0 ? (
          <p className="text-sm text-slate-500">退勤打刻漏れはありません。</p>
        ) : (
          <form action={bulkApproveMissedClockOut}>
            <input type="hidden" name="staffId" value={staffId ?? ""} />
            <input type="hidden" name="month" value={month ?? ""} />
            <input type="hidden" name="date" value={date ?? ""} />
            <input type="hidden" name="unlinkedOnly" value={unlinkedOnly ?? ""} />
            <ul className="mb-3 divide-y divide-slate-800/60 text-sm text-slate-200">
              {missedOut.map((r) => (
                <li key={r.id}>
                  <label className="flex flex-wrap items-center gap-x-3 gap-y-1 py-1.5">
                    <input type="checkbox" name="ids" value={r.id} defaultChecked />
                    <span>
                      {r.staff.name}({r.staff.employeeCode})
                    </span>
                    <span>出勤 {formatJst(r.timestamp)}</span>
                    <span className="text-slate-400">→ 定時退勤 {formatJst(r.shift!.endTime)}</span>
                    <span className="text-slate-500">{r.shift!.storeName}</span>
                  </label>
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                name="operatorName"
                placeholder="処理者名"
                className="w-28 rounded border border-slate-700 bg-slate-900/60 px-2 py-1 text-sm text-slate-100 placeholder:text-slate-500"
              />
              <button
                type="submit"
                className="rounded-lg bg-gradient-to-r from-blue-600 to-cyan-500 px-3 py-1.5 text-sm text-white shadow-md shadow-blue-950/50 active:scale-[0.98]"
              >
                チェックした分を定時で一括承認
              </button>
            </div>
          </form>
        )}
      </section>

      {selectedStaff && attendance ? (
        <AttendancePanel staffName={selectedStaff.name} monthLabel={yearMonthLabel(summaryMonth)} detail={attendance} />
      ) : (
        <p className="mb-4 text-xs text-slate-500">スタッフを選んで絞り込むと、そのスタッフの月の勤怠(出勤日数・打刻漏れ・欠勤など)がここに表示されます。</p>
      )}

      <div className="overflow-x-auto rounded-2xl border border-slate-800 bg-slate-900/40 backdrop-blur-sm">
        <table className="kj-mobile-records w-full min-w-[900px] text-left text-sm">
          <thead>
            <tr className="border-b border-slate-800 text-slate-500">
              <th className="py-2 pr-3 pl-4">スタッフ</th>
              <th className="py-2 pr-3">種別</th>
              <th className="py-2 pr-3">日時</th>
              <th className="py-2 pr-3">店舗</th>
              <th className="py-2 pr-3">シフト</th>
              <th className="py-2 pr-3">位置情報</th>
              <th className="py-2 pr-3">修正</th>
              <th className="py-2 pr-3"></th>
            </tr>
          </thead>
          <tbody>
            {records.map((r) => (
              <tr key={r.id} className="border-b border-slate-800/60 text-slate-200">
                <td className="py-2 pr-3 pl-4">
                  {r.staff.name}({r.staff.employeeCode})
                </td>
                <td className="py-2 pr-3">{r.type === "IN" ? "出勤" : "退勤"}</td>
                <td className="py-2 pr-3">{formatJst(r.timestamp)}</td>
                <td className="py-2 pr-3">{r.storeName ?? "-"}</td>
                <td className="py-2 pr-3">
                  {!r.shiftId ? (
                    <span className="rounded bg-red-500/10 px-2 py-0.5 text-xs font-medium text-red-400">
                      シフト外
                    </span>
                  ) : r.shift && r.shift.staffId !== r.staffId ? (
                    <span
                      className="rounded bg-red-500/10 px-2 py-0.5 text-xs font-medium text-red-400"
                      title="紐付いているシフトが別のスタッフのものです"
                    >
                      スタッフ不一致
                    </span>
                  ) : r.shift?.cancelledAt ? (
                    <span
                      className="rounded bg-red-500/10 px-2 py-0.5 text-xs font-medium text-red-400"
                      title={r.shift.cancellationReason ?? ""}
                    >
                      シフトがキャンセル済み
                    </span>
                  ) : (
                    "-"
                  )}
                </td>
                <td className="py-2 pr-3">
                  {r.latitude != null && r.longitude != null ? (
                    <a href={mapUrl(r.latitude, r.longitude)} target="_blank" rel="noreferrer" className="block max-w-[240px] text-blue-300 underline">
                      {r.address ?? `${r.latitude.toFixed(5)}, ${r.longitude.toFixed(5)}`}
                    </a>
                  ) : (
                    "未取得"
                  )}
                </td>
                <td className="py-2 pr-3 text-slate-500">{r.editedByAdmin ? "管理者修正済" : ""}</td>
                <td className="py-2 pr-3 whitespace-nowrap">
                  <Link href={`/admin/records/${r.id}`} className="text-blue-400 underline">
                    編集
                  </Link>{" "}
                  <form
                    action={deleteClockRecord.bind(null, r.id)}
                    className="inline-flex items-center gap-1"
                  >
                    <input
                      type="text"
                      name="operatorName"
                      placeholder="処理者名"
                      className="w-20 rounded border border-slate-700 bg-slate-900/60 px-1 py-0.5 text-xs text-slate-100 placeholder:text-slate-500"
                    />
                    <button type="submit" className="text-red-400 underline">
                      削除
                    </button>
                  </form>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {records.length === 0 && (
          <p className="p-4 text-sm text-slate-500">打刻記録がありません。</p>
        )}
      </div>
    </main>
  );
}
