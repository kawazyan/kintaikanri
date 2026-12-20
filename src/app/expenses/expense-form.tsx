"use client";

import { startTransition, useActionState, useMemo, useState } from "react";
import { TRANSPORT_TYPES, GASOLINE_YEN_PER_KM, transportLabel } from "@/lib/expense-constants";
import type { ExpensePresetOption } from "@/lib/expense-constants";
import type { ExpenseFormState } from "./actions";

type Site = { siteName: string; siteAddress: string | null; oneWayKm: number | null };
type Defaults = {
  category?: string;
  transportType?: string | null;
  tripType?: string | null;
  distanceKm?: number | null;
  oneWayAmount?: number | null;
  amountTaxInclusive?: number | null;
  siteName?: string | null;
  siteAddress?: string | null;
  description?: string | null;
  receiptImage?: string | null;
  itemLabel?: string | null;
};

const RECEIPT_REQUIRED = new Set<string>(TRANSPORT_TYPES.filter((t) => t.receipt).map((t) => t.value));

// 写真を縮小して data URL にする(送信の容量を小さくするため)
async function shrinkImage(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    await new Promise<void>((ok, ng) => {
      img.onload = () => ok();
      img.onerror = () => ng(new Error("画像を読み込めませんでした"));
      img.src = url;
    });
    const max = 1024;
    const scale = Math.min(1, max / Math.max(img.width, img.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);
    canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.6);
  } finally {
    URL.revokeObjectURL(url);
  }
}

const field = "mt-1 w-full min-w-0 rounded-xl border border-slate-300 bg-white p-3 text-sm text-slate-900";

// 交通費の1行(「＋」で行を足せる)
type Line = { key: number; choice: string; trip: string; km: string; oneWay: string; otherLabel: string; receipt: string | null; receiptErr: string | null };

// 金額だけ入れる(片道・往復なし)交通手段
const AMOUNT_ONLY = new Set(["PARKING", "OTHER"]);

export function ExpenseForm(props: {
  action: (prev: ExpenseFormState, formData: FormData) => Promise<ExpenseFormState>;
  sites: Site[];
  presets: ExpensePresetOption[];
  multi?: boolean; // 新規申請だけ行を足せる(修正は1件ずつ)
  shift?: { id: string; dateLabel: string; storeName: string } | null;
  defaults?: Defaults;
  submitLabel: string;
  deadlineLabel?: string | null;
}) {
  const d = props.defaults ?? {};
  const [state, formAction, pending] = useActionState(props.action, { error: null });
  const [category, setCategory] = useState(d.category ?? "TRAVEL");
  const initialPick = d.siteName && props.sites.some((s) => s.siteName === d.siteName) ? d.siteName : props.sites.length ? "" : "__new";
  const [sitePick, setSitePick] = useState(initialPick);
  const [siteAddress, setSiteAddress] = useState(d.siteAddress ?? props.sites.find((s) => s.siteName === initialPick)?.siteAddress ?? "");
  const [amount, setAmount] = useState(d.amountTaxInclusive != null && d.category !== "TRAVEL" ? String(d.amountTaxInclusive) : "");
  const [receipt, setReceipt] = useState<string | null>(d.category && d.category !== "TRAVEL" ? (d.receiptImage ?? null) : null);
  const [receiptErr, setReceiptErr] = useState<string | null>(null);

  // 修正のときは今の内容を1行目に入れる(登録済みの品目は名前と種別で探す)
  const firstChoice = (() => {
    if (!d.transportType) return "";
    if (d.itemLabel && d.transportType !== "OTHER") {
      const p = props.presets.find((x) => x.label === d.itemLabel && x.transportType === d.transportType);
      if (p) return `preset:${p.id}`;
    }
    return d.transportType;
  })();
  const [lines, setLines] = useState<Line[]>([
    {
      key: 0,
      choice: firstChoice,
      trip: d.tripType ?? "ROUND",
      km: d.distanceKm != null ? String(d.distanceKm) : "",
      oneWay: d.oneWayAmount != null ? String(d.oneWayAmount) : "",
      otherLabel: d.transportType === "OTHER" ? (d.itemLabel ?? "") : "",
      receipt: d.category === "TRAVEL" ? (d.receiptImage ?? null) : null,
      receiptErr: null,
    },
  ]);
  const [nextKey, setNextKey] = useState(1);
  const update = (key: number, patch: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  const picked = props.sites.find((s) => s.siteName === sitePick) ?? null;

  // 1行の中身(種別・金額・領収書の要否)
  const resolve = (l: Line) => {
    const preset = l.choice.startsWith("preset:") ? (props.presets.find((p) => `preset:${p.id}` === l.choice) ?? null) : null;
    const type = preset ? preset.transportType : l.choice;
    const mult = l.trip === "ROUND" ? 2 : 1;
    const kmLocked = type === "GASOLINE" && picked?.oneWayKm != null;
    const kmValue = kmLocked ? String(picked!.oneWayKm) : l.km;
    let total = 0;
    if (preset) total = AMOUNT_ONLY.has(type) ? preset.oneWayAmount : preset.oneWayAmount * mult;
    else if (type === "GASOLINE") total = Math.round(GASOLINE_YEN_PER_KM * (Number(kmValue) || 0) * mult);
    else if (type === "NONE" || !type) total = 0;
    else if (AMOUNT_ONLY.has(type)) total = Number(l.oneWay) || 0;
    else total = (Number(l.oneWay) || 0) * mult;
    // 登録済みの区間は金額が決まっているので領収書は不要
    return { preset, type, mult, kmLocked, kmValue, total, needReceipt: !preset && RECEIPT_REQUIRED.has(type) };
  };

  const total = useMemo(() => {
    if (category !== "TRAVEL") return Number(amount) || 0;
    return lines.reduce((s, l) => s + resolve(l).total, 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [category, amount, lines, sitePick]);

  const linesJson = JSON.stringify(
    lines.map((l) => {
      const r = resolve(l);
      return { choice: l.choice, trip: l.trip, km: r.kmValue, oneWay: l.oneWay, otherLabel: l.otherLabel, receipt: l.receipt ?? "" };
    }),
  );

  const receiptPicker = (value: string | null, err: string | null, need: boolean, onPick: (v: string | null, e: string | null) => void) => (
    <div className="space-y-2">
      <p className="text-xs font-black">
        領収書の写真 {need ? <span className="text-[#b91c1c]">（必須・添付しないと申請できません）</span> : "（任意）"}
      </p>
      <input
        type="file"
        accept="image/*"
        capture="environment"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          try {
            onPick(await shrinkImage(f), null);
          } catch (er) {
            onPick(value, er instanceof Error ? er.message : "画像を読み込めませんでした");
          }
        }}
        className="block w-full text-xs"
      />
      {err && <p className="text-xs font-bold text-red-600">{err}</p>}
      {value && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={value} alt="領収書" className="max-h-48 rounded-xl border object-contain" />
      )}
    </div>
  );

  return (
    <form
      // エラーのときに入力が消えないよう 自動のリセットを使わずに送る
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        startTransition(() => formAction(fd));
      }}
      className="space-y-4 rounded-3xl bg-white p-5 text-slate-900 shadow-sm ring-1 ring-black/5">
      {props.shift && <input type="hidden" name="shiftId" value={props.shift.id} />}
      <input type="hidden" name="receiptImage" value={receipt ?? ""} />
      {category === "TRAVEL" && <input type="hidden" name="lines" value={linesJson} />}

      {props.shift ? (
        <div className="rounded-2xl bg-slate-50 p-3 text-sm">
          <p className="text-xs font-black text-slate-500">シフトから自動で入りました</p>
          <p className="mt-1 font-black">{props.shift.dateLabel}</p>
          <p className="text-slate-600">店舗：{props.shift.storeName}</p>
        </div>
      ) : (
        <label className="block text-xs font-black">
          日付（その日ごとに申請します）
          <input type="date" name="expenseDate" required className={field} />
        </label>
      )}
      {props.deadlineLabel && <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs font-bold text-amber-800">締切：{props.deadlineLabel}（過ぎると申請も修正もできません）</p>}

      <label className="block text-xs font-black">
        区分
        <select name="category" value={category} onChange={(e) => setCategory(e.target.value)} className={field}>
          <option value="TRAVEL">交通費</option>
          <option value="LODGING">宿泊費</option>
          <option value="OTHER">その他経費</option>
        </select>
      </label>

      {/* 現場: 2回目からは過去に行った現場をプルダウンで選べる */}
      <div className="space-y-2">
        <p className="text-xs font-black">現場（会場）</p>
        {props.sites.length > 0 && (
          <select
            name="sitePick"
            value={sitePick}
            onChange={(e) => {
              setSitePick(e.target.value);
              const s = props.sites.find((x) => x.siteName === e.target.value);
              setSiteAddress(s?.siteAddress ?? "");
            }}
            className={field}
          >
            <option value="" disabled>過去に行った現場から選ぶ</option>
            {props.sites.map((s) => (
              <option key={s.siteName} value={s.siteName}>
                {s.siteName}
                {s.oneWayKm != null ? `（片道${s.oneWayKm}km）` : ""}
              </option>
            ))}
            <option value="__new">＋ 新しい現場を入力する</option>
          </select>
        )}
        {sitePick === "__new" && (
          <input name="siteName" defaultValue={d.siteName ?? props.shift?.storeName ?? ""} placeholder="現場名（例：〇〇モール 催事場）" className={field} />
        )}
        <input
          name="siteAddress"
          value={siteAddress}
          onChange={(e) => setSiteAddress(e.target.value)}
          placeholder="場所・住所（例：〇〇市〇〇町1-2-3）"
          className={field}
          readOnly={sitePick !== "__new" && !!picked?.siteAddress}
        />
        {sitePick === "__new" && <p className="text-[11px] text-slate-500">1回目だけ手入力です。次からはプルダウンで選べます。</p>}
      </div>

      {category === "TRAVEL" ? (
        <div className="space-y-3">
          {lines.map((l, i) => {
            const r = resolve(l);
            return (
              <div key={l.key} className="space-y-3 rounded-2xl border border-slate-200 p-3">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-black">交通種別{lines.length > 1 ? ` ${i + 1}` : ""}</p>
                  {lines.length > 1 && (
                    <button type="button" onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))} className="rounded-lg px-2 py-1 text-xs font-black text-slate-500 ring-1 ring-slate-300">
                      この行を消す
                    </button>
                  )}
                </div>
                <select value={l.choice} onChange={(e) => update(l.key, { choice: e.target.value })} className={field} aria-label="交通種別">
                  <option value="" disabled>選んでください</option>
                  {props.presets.length > 0 && (
                    <optgroup label="登録済みの区間（金額は自動）">
                      {props.presets.map((p) => (
                        <option key={p.id} value={`preset:${p.id}`}>
                          {p.label}（{transportLabel(p.transportType)}・片道¥{p.oneWayAmount.toLocaleString()}）
                        </option>
                      ))}
                    </optgroup>
                  )}
                  <optgroup label="交通手段">
                    {TRANSPORT_TYPES.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </optgroup>
                </select>

                {r.type === "OTHER" && !r.preset && (
                  <label className="block text-xs font-black">
                    交通手段の名前（必須）
                    <input value={l.otherLabel} onChange={(e) => update(l.key, { otherLabel: e.target.value })} placeholder="例：レンタサイクル" className={field} />
                  </label>
                )}

                {r.type && r.type !== "NONE" && !AMOUNT_ONLY.has(r.type) && (
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      { v: "ONE_WAY", l: "片道" },
                      { v: "ROUND", l: "往復" },
                    ].map((o) => (
                      <button
                        type="button"
                        key={o.v}
                        onClick={() => update(l.key, { trip: o.v })}
                        className={`rounded-xl border-2 py-3 text-sm font-black ${l.trip === o.v ? "border-[#b91c1c] bg-red-50 text-[#b91c1c]" : "border-slate-200 text-slate-500"}`}
                      >
                        {o.l}
                      </button>
                    ))}
                  </div>
                )}

                {r.preset && (
                  <p className="rounded-xl bg-slate-50 px-3 py-2 text-xs font-bold text-slate-600">
                    登録の金額で自動計算します：片道¥{r.preset.oneWayAmount.toLocaleString()}
                    {AMOUNT_ONLY.has(r.type) ? "" : ` × ${r.mult === 2 ? "往復2" : "片道1"}`} ＝ ¥{r.total.toLocaleString()}・領収書は不要です
                  </p>
                )}

                {!r.preset && r.type === "GASOLINE" && (
                  <label className="block text-xs font-black">
                    片道のキロ数（km）
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      inputMode="decimal"
                      value={r.kmValue}
                      onChange={(e) => update(l.key, { km: e.target.value })}
                      readOnly={r.kmLocked}
                      className={`${field} ${r.kmLocked ? "bg-slate-100" : ""}`}
                    />
                    <span className="mt-1 block text-[11px] font-bold text-slate-500">
                      {r.kmLocked ? "この現場は距離が登録済みのため入力不要です。" : "この現場の1回目だけ入力します。次からは自動で入ります。"}
                      {` ${GASOLINE_YEN_PER_KM}円 × ${r.kmValue || 0}km × ${r.mult === 2 ? "往復2" : "片道1"} で自動計算・領収書は不要です。`}
                    </span>
                  </label>
                )}

                {!r.preset && r.type && r.type !== "GASOLINE" && r.type !== "NONE" && (
                  <label className="block text-xs font-black">
                    {AMOUNT_ONLY.has(r.type) ? "金額（税込）" : "片道の金額（税込）"}
                    <input type="number" min="1" inputMode="numeric" value={l.oneWay} onChange={(e) => update(l.key, { oneWay: e.target.value })} className={field} />
                  </label>
                )}

                {(r.needReceipt || l.receipt) && receiptPicker(l.receipt, l.receiptErr, r.needReceipt, (v, e) => update(l.key, { receipt: v, receiptErr: e }))}

                {lines.length > 1 && <p className="text-right text-xs font-black text-slate-600">この行 ¥{r.total.toLocaleString()}</p>}
              </div>
            );
          })}
          {props.multi && (
            <button
              type="button"
              onClick={() => {
                setLines((ls) => [...ls, { key: nextKey, choice: "", trip: "ROUND", km: "", oneWay: "", otherLabel: "", receipt: null, receiptErr: null }]);
                setNextKey((k) => k + 1);
              }}
              className="w-full rounded-2xl border-2 border-dashed border-slate-300 py-3 text-sm font-black text-slate-600"
            >
              ＋ 交通手段を追加
            </button>
          )}
        </div>
      ) : (
        <label className="block text-xs font-black">
          税込金額
          <input name="amountTaxInclusive" type="number" min="1" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} className={field} />
        </label>
      )}

      <label className="block text-xs font-black">
        内容・備考{category === "OTHER" ? "（必須）" : ""}
        <textarea name="description" rows={2} defaultValue={d.description ?? ""} className={field} placeholder="例：〇〇駅〜〇〇駅" />
      </label>

      {category !== "TRAVEL" &&
        receiptPicker(receipt, receiptErr, true, (v, e) => {
          setReceipt(v);
          setReceiptErr(e);
        })}

      <div className="rounded-2xl bg-[#0f1e2d] p-4 text-white">
        <p className="text-xs font-bold text-slate-300">申請金額（税込）{category === "TRAVEL" && lines.length > 1 ? `・${lines.length}件の合計` : ""}</p>
        <p className="mt-1 text-3xl font-black">¥{total.toLocaleString()}</p>
      </div>

      {state.error && <p className="rounded-xl bg-red-50 p-3 text-sm font-bold text-red-700">{state.error}</p>}
      <button disabled={pending} className="w-full rounded-2xl bg-[#b91c1c] py-3 font-black text-white shadow-[0_4px_0_#7f1d1d] disabled:opacity-60">
        {pending ? "送信中…" : props.submitLabel}
      </button>
    </form>
  );
}
