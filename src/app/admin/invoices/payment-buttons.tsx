"use client";

import { useState, useTransition } from "react";
import { setInvoicePayment } from "./payment-actions";

const yen = (n: number) => `¥${n.toLocaleString("ja-JP")}`;

// 請求書の1行の入金状況ボタン(入金済／相違有・金額手入力／未入金)。押すとすぐ記録する。
export function PaymentButtons({ id, total, status, receivedAmount }: { id: string; total: number; status: string | null; receivedAmount: number | null }) {
  const [pending, start] = useTransition();
  const [editing, setEditing] = useState(false);
  const [amount, setAmount] = useState(status === "DIFF" && receivedAmount !== null ? String(receivedAmount) : "");
  const [error, setError] = useState("");

  const run = (s: "PAID" | "DIFF" | "NONE", amt?: number) =>
    start(async () => {
      setError("");
      const r = await setInvoicePayment(id, s, amt);
      if (!r.ok) setError(r.error);
      else setEditing(false);
    });

  const cur = status === "PAID" ? "PAID" : status === "DIFF" ? "DIFF" : "NONE";
  const base = "rounded-lg px-3 py-1.5 text-xs font-black disabled:opacity-50";
  const on = (k: string, color: string) => (cur === k && !editing ? `${color} text-white` : "border border-slate-500 bg-transparent text-slate-300");

  return (
    <div className="w-full">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-bold text-slate-400">入金</span>
        <button type="button" disabled={pending} onClick={() => run("PAID")} className={`${base} ${on("PAID", "bg-emerald-600")}`}>入金済</button>
        <button type="button" disabled={pending} onClick={() => setEditing(true)} className={`${base} ${cur === "DIFF" || editing ? "bg-amber-500 text-white" : "border border-slate-500 bg-transparent text-slate-300"}`}>相違有（金額手入力）</button>
        <button type="button" disabled={pending} onClick={() => run("NONE")} className={`${base} ${on("NONE", "bg-slate-600")}`}>未入金</button>
      </div>
      {cur === "PAID" && !editing && <p className="mt-1 text-xs font-bold text-emerald-500">入金済 {yen(total)}</p>}
      {cur === "DIFF" && !editing && receivedAmount !== null && (
        <p className="mt-1 text-xs font-bold text-amber-400">
          入金 {yen(receivedAmount)}／請求 {yen(total)}（差額 {receivedAmount - total > 0 ? "+" : "−"}{yen(Math.abs(receivedAmount - total))}）
        </p>
      )}
      {editing && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <span className="text-xs text-slate-400">入金額（税込）</span>
          <input inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d]/g, ""))} placeholder="例 436000" className="w-32 rounded-lg border border-slate-500 bg-slate-800 px-2 py-1 text-right text-sm text-slate-100" />
          <span className="text-xs text-slate-400">円</span>
          <button type="button" disabled={pending || amount === ""} onClick={() => run("DIFF", Number(amount))} className={`${base} bg-slate-100 text-slate-900`}>保存</button>
          <button type="button" disabled={pending} onClick={() => setEditing(false)} className="text-xs text-slate-400 underline">やめる</button>
        </div>
      )}
      {error && <p className="mt-1 text-xs font-bold text-red-400">{error}</p>}
    </div>
  );
}
