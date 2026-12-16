"use client";
import { useActionState, useState } from "react";
import { importShifts, type ImportState } from "./actions";

const init: ImportState = { rows: [], created: 0, done: false };

export function ShiftImportForm({ sample }: { sample: string }) {
  const [state, action, pending] = useActionState(importShifts, init);
  const [csv, setCsv] = useState("");
  const okCount = state.rows.filter((r) => r.ok).length;

  async function onFile(f: File | undefined) {
    if (!f) return;
    setCsv(await f.text());
  }

  return (
    <form action={action} className="mt-5 space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <label className="cursor-pointer rounded-lg bg-blue-600 px-4 py-2 text-sm font-black text-white">
          CSVファイルを選ぶ
          <input type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
        </label>
        <button type="button" onClick={() => setCsv(sample)} className="rounded-lg border border-slate-600 px-4 py-2 text-sm font-black">見本のデータを入れる</button>
        <a href="/demo/shift-import-sample.csv" download className="text-sm font-bold text-blue-300 underline">ひな形（CSV）をダウンロード</a>
      </div>
      <textarea
        name="csv"
        value={csv}
        onChange={(e) => setCsv(e.target.value)}
        rows={9}
        placeholder="日付,社員コード,氏名,現場名,現場住所,開始,終了"
        className="w-full rounded-xl border border-slate-700 bg-slate-950 p-3 font-mono text-xs text-slate-100"
      />
      <div className="flex flex-wrap gap-3">
        <button name="commit" value="0" disabled={pending || !csv} className="rounded-lg border border-slate-500 px-4 py-2 text-sm font-black disabled:opacity-40">確認する（まだ登録しない）</button>
        <button name="commit" value="1" disabled={pending || !csv} className="rounded-lg bg-emerald-500 px-4 py-2 text-sm font-black text-slate-950 disabled:opacity-40">この内容で取り込む</button>
      </div>
      {pending && <p className="text-sm text-slate-400">処理中…</p>}
      {state.rows.length > 0 && (
        <div className="rounded-2xl border border-slate-700 bg-slate-900 p-4">
          <p className="font-black">
            {state.done ? `${state.created}件のシフトを登録しました。` : `確認結果：登録できる行 ${okCount}件 / エラー・スキップ ${state.rows.length - okCount}件`}
          </p>
          <ul className="mt-3 space-y-1 text-sm">
            {state.rows.map((r) => (
              <li key={r.line} className={r.ok ? "text-emerald-300" : "text-red-300"}>
                {r.line}行目：{r.ok ? "○ " : "× "}{r.message}
              </li>
            ))}
          </ul>
          {state.done && <p className="mt-3 text-xs text-slate-400">取り込んだシフトはスタッフの経費精算画面に「申請する」として出ます。現場名と住所は経費の現場の候補に入ります。</p>}
        </div>
      )}
    </form>
  );
}
