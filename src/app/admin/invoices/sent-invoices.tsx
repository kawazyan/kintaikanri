"use client";

import { useState } from "react";
import { InvoiceRowCard, type InvoiceRow } from "./invoice-row-card";
import type { MonthProfit } from "@/lib/month-profit";

const yen = (n: number) => `¥${n.toLocaleString("ja-JP")}`;

// 選んだ月の売上・支払い予定・粗利(送付済みの請求が対象。固定費・税金などは含まない)。
function ProfitSummary({ p }: { p: MonthProfit }) {
  const item = (label: string, value: string, sub?: string, tone = "text-[#0f172a]") => (
    <div className="rounded-xl border border-[#cbd5e1] bg-[#ffffff] px-4 py-3">
      <div className="text-xs font-bold text-[#334155]">{label}</div>
      <div className={`mt-1 text-xl font-black ${tone}`}>{value}</div>
      {sub && <div className="mt-1 text-xs text-[#475569]">{sub}</div>}
    </div>
  );
  return (
    <div className="mt-3 rounded-2xl border border-[#cbd5e1] bg-[#f1f5f9] p-3">
      <div className="grid gap-3 sm:grid-cols-3">
        {item("月の合計売上（入金ベース・税抜）", yen(p.salesExTax), `入金 税込 ${yen(p.salesInclTax)}・入金済 ${p.paidCount}件${p.diffCount ? `・相違有 ${p.diffCount}件（入金額で計上）` : ""}`)}
        {item("支払い予定金額", yen(p.payTotal), `スタッフ報酬＋経費 ${yen(p.staffPay)}・別途報酬 ${yen(p.bonus)}・広告費 ${yen(p.adCost)}・外注費 ${yen(p.outsourcing)}`)}
        {item("粗利（税抜）", yen(p.grossProfit), "入金ベース売上 − 支払い予定", p.grossProfit < 0 ? "text-[#be123c]" : "text-[#047857]")}
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        {item("未入金の請求", yen(p.unpaidExTax), `税抜・${p.unpaidCount}件（売上・粗利には入っていません）。請求ベースの売上 ${yen(p.billedExTax)}（税抜）`, p.unpaidCount > 0 ? "text-[#b45309]" : "text-[#0f172a]")}
        {item("支払い済み", yen(p.paidOut), `スタッフ報酬の振込完了＋リファラルのみの人の振込完了。未払い ${yen(Math.max(0, p.payTotal - p.paidOut))}（広告費・外注費は記録がないため支払い済みに含まず）`)}
        {item("実際の手残り（税抜）", yen(p.netCash), "入金ベース売上 − 支払い済み", p.netCash < 0 ? "text-[#be123c]" : "text-[#047857]")}
      </div>
      {p.staffPayUnknown.length > 0 && (
        <p className="mt-2 text-xs font-bold text-[#b45309]">報酬の金額が決まっていないスタッフがいるため、支払い予定に入っていません: {p.staffPayUnknown.join("、")}</p>
      )}
      {p.byStaff.length > 0 && (
        <details className="mt-3 rounded-xl border border-[#cbd5e1] bg-[#ffffff] p-3">
          <summary className="cursor-pointer text-sm font-bold text-[#1e3a8a]">スタッフ別の内訳（粗利の低い順）</summary>
          <div className="mt-2 overflow-x-auto">
            <table className="w-full text-xs text-[#0f172a]">
              <thead>
                <tr className="border-b border-[#cbd5e1] text-[#475569]">
                  <th className="py-1 text-left font-bold">スタッフ</th>
                  <th className="py-1 text-right font-bold">売上（税抜）</th>
                  <th className="py-1 text-right font-bold">報酬</th>
                  <th className="py-1 text-right font-bold">経費</th>
                  <th className="py-1 text-right font-bold">別途報酬</th>
                  <th className="py-1 text-right font-bold">粗利</th>
                </tr>
              </thead>
              <tbody>
                {p.byStaff.map((r) => (
                  <tr key={r.name} className="border-b border-[#e2e8f0]">
                    <td className="py-1">{r.name}</td>
                    <td className="py-1 text-right">{r.sales ? yen(r.sales) : "―"}</td>
                    <td className="py-1 text-right">{r.earnings === null ? "未確定" : r.earnings ? yen(r.earnings) : "―"}</td>
                    <td className="py-1 text-right">{r.expenses ? yen(r.expenses) : "―"}</td>
                    <td className="py-1 text-right">{r.bonus ? yen(r.bonus) : "―"}</td>
                    <td className={`py-1 text-right font-bold ${r.gross !== null && r.gross < 0 ? "text-[#be123c]" : "text-[#047857]"}`}>{r.gross === null ? "―" : yen(r.gross)}</td>
                  </tr>
                ))}
                <tr className="border-b border-[#e2e8f0] text-[#475569]">
                  <td className="py-1">スタッフ以外（外部スタッフ・広告費など）</td>
                  <td className="py-1 text-right">{yen(p.otherSales)}</td>
                  <td className="py-1 text-right" colSpan={3}>広告費 {yen(p.adCost)}・外注費 {yen(p.outsourcing)}</td>
                  <td className="py-1 text-right font-bold">{yen(p.otherSales - p.adCost - p.outsourcing)}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </details>
      )}
      <p className="mt-2 text-xs text-[#475569]">送付済みの請求（訂正版は最新の版）が対象です。売上は入金された分だけ（相違有は入金額）。2026年9月稼働分以前は入金ボタンがないため、請求額を入金済みとして数えます。粗利に固定費・税金などは含みません。</p>
    </div>
  );
}

// 送付済みの請求を、請求の対象月ごとにまとめて表示する。プルダウンで月を選ぶ(最初は一番新しい月)。
export function SentInvoices({ rows, profits = {} }: { rows: InvoiceRow[]; profits?: Record<string, MonthProfit> }) {
  const months = [...new Set(rows.map((r) => r.yearMonth))].sort().reverse();
  const [month, setMonth] = useState(months[0] ?? "");
  // 選んでいた月の請求が削除などでなくなったときは、一番新しい月に戻す。
  const current = month === "ALL" || months.includes(month) ? month : (months[0] ?? "");
  const shown = current === "ALL" ? rows : rows.filter((r) => r.yearMonth === current);
  const label = (ym: string) => `${ym.slice(0, 4)}年${Number(ym.slice(5))}月（${rows.filter((r) => r.yearMonth === ym).length}件）`;

  return (
    <section className="mt-8">
      <div className="flex flex-wrap items-baseline gap-2">
        <h2 className="text-lg font-black">送付済み</h2>
        <span className="rounded-full bg-slate-800 px-2 py-0.5 text-xs font-black text-slate-300">{shown.length}</span>
        <span className="text-xs text-slate-500">月を選んで表示（請求の対象月ごと）</span>
      </div>
      {months.length > 0 && (
        <select value={current} onChange={(e) => setMonth(e.target.value)} className="mt-3 rounded-xl bg-slate-800 px-3 py-2 font-bold">
          {months.map((ym) => (
            <option key={ym} value={ym}>{label(ym)}</option>
          ))}
          <option value="ALL">すべての月（{rows.length}件）</option>
        </select>
      )}
      {current !== "ALL" && profits[current] && <ProfitSummary p={profits[current]} />}
      <div className="mt-3 space-y-3">
        {shown.length === 0 && <p className="rounded-2xl border border-dashed border-slate-700 p-4 text-sm text-slate-500">送付済みの請求はまだありません。</p>}
        {shown.map((r) => (
          <InvoiceRowCard key={r.id} r={r} />
        ))}
      </div>
    </section>
  );
}
