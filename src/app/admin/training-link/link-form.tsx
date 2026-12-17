"use client";

import { useState, useTransition } from "react";
import { issueTrainingLink, type TrainingLinkResult } from "./actions";

export function TrainingLinkForm() {
  const [res, setRes] = useState<TrainingLinkResult>(null);
  const [copied, setCopied] = useState(false);
  const [pending, start] = useTransition();
  return (
    <div className="space-y-4">
      <button
        type="button"
        disabled={pending}
        onClick={() => start(async () => { setCopied(false); setRes(await issueTrainingLink()); })}
        className="rounded-lg bg-blue-600 px-5 py-3 text-sm font-bold text-white disabled:opacity-50"
      >
        {pending ? "作成中…" : "取引先用リンクを作る(3時間有効)"}
      </button>
      {res && "error" in res && <p className="text-sm font-bold text-red-500">{res.error}</p>}
      {res && "url" in res && (
        <div className="space-y-2 rounded-lg border border-slate-300 p-3">
          <p className="text-sm font-bold">{res.expiresAt} までに開いてください(過ぎると開けません)。開いた時点から3時間使えます</p>
          <textarea readOnly value={res.url} rows={4} className="w-full break-all rounded border border-slate-300 p-2 text-xs" onFocus={(e) => e.currentTarget.select()} />
          <button
            type="button"
            onClick={async () => { try { await navigator.clipboard.writeText(res.url); setCopied(true); } catch { setCopied(false); } }}
            className="rounded-md bg-blue-600 px-4 py-2 text-sm font-bold text-white"
          >
            {copied ? "コピーしました" : "リンクをコピー"}
          </button>
        </div>
      )}
    </div>
  );
}
