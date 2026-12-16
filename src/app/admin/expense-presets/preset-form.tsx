"use client";

import { useActionState } from "react";
import { PRESET_TRANSPORT_TYPES } from "@/lib/expense-constants";
import { addPreset } from "./actions";

const field = "mt-1 w-full rounded-xl border border-slate-600 bg-slate-950 p-3 text-sm text-slate-100";

export function PresetForm({ staff }: { staff: { id: string; name: string }[] }) {
  const [state, action, pending] = useActionState(addPreset, { error: null });
  return (
    <form action={action} className="grid gap-3 rounded-2xl border border-slate-700 bg-slate-900 p-4 sm:grid-cols-2">
      <label className="block text-xs font-black text-slate-300 sm:col-span-2">
        区間・品目の名前
        <input name="label" placeholder="例：サンプル駅〜青海駅" className={field} />
      </label>
      <label className="block text-xs font-black text-slate-300">
        交通手段
        <select name="transportType" defaultValue="TRAIN" className={field}>
          {PRESET_TRANSPORT_TYPES.map((t) => (
            <option key={t.value} value={t.value}>{t.label}</option>
          ))}
        </select>
      </label>
      <label className="block text-xs font-black text-slate-300">
        片道の金額（税込）
        <input name="oneWayAmount" type="number" min="1" inputMode="numeric" placeholder="例：480" className={field} />
      </label>
      <label className="block text-xs font-black text-slate-300 sm:col-span-2">
        使えるスタッフ
        <select name="staffId" defaultValue="" className={field}>
          <option value="">全員</option>
          {staff.map((s) => (
            <option key={s.id} value={s.id}>{s.name} だけ</option>
          ))}
        </select>
      </label>
      {state.error && <p className="rounded-xl bg-red-500/15 p-3 text-sm font-bold text-red-300 sm:col-span-2">{state.error}</p>}
      {state.ok && <p className="rounded-xl bg-emerald-500/15 p-3 text-sm font-bold text-emerald-300 sm:col-span-2">{state.ok}</p>}
      <button disabled={pending} className="rounded-xl bg-[#b91c1c] py-3 font-black text-white disabled:opacity-60 sm:col-span-2">
        {pending ? "登録中…" : "登録する"}
      </button>
    </form>
  );
}
