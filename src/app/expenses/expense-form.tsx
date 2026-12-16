"use client";

import { useActionState, useMemo, useState } from "react";
import { TRANSPORT_TYPES, GASOLINE_YEN_PER_KM } from "@/lib/expense-constants";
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
    const max = 1280;
    const scale = Math.min(1, max / Math.max(img.width, img.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);
    canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.7);
  } finally {
    URL.revokeObjectURL(url);
  }
}

const field = "mt-1 w-full min-w-0 rounded-xl border border-slate-300 bg-white p-3 text-sm text-slate-900";

export function ExpenseForm(props: {
  action: (prev: ExpenseFormState, formData: FormData) => Promise<ExpenseFormState>;
  sites: Site[];
  shift?: { id: string; dateLabel: string; storeName: string } | null;
  defaults?: Defaults;
  submitLabel: string;
  deadlineLabel?: string | null;
}) {
  const d = props.defaults ?? {};
  const [state, formAction, pending] = useActionState(props.action, { error: null });
  const [category, setCategory] = useState(d.category ?? "TRAVEL");
  const [transport, setTransport] = useState(d.transportType ?? "");
  const [trip, setTrip] = useState(d.tripType ?? "ROUND");
  const initialPick = d.siteName && props.sites.some((s) => s.siteName === d.siteName) ? d.siteName : props.sites.length ? "" : "__new";
  const [sitePick, setSitePick] = useState(initialPick);
  const [siteAddress, setSiteAddress] = useState(d.siteAddress ?? props.sites.find((s) => s.siteName === initialPick)?.siteAddress ?? "");
  const [km, setKm] = useState(d.distanceKm != null ? String(d.distanceKm) : "");
  const [oneWay, setOneWay] = useState(d.oneWayAmount != null ? String(d.oneWayAmount) : "");
  const [amount, setAmount] = useState(d.amountTaxInclusive != null && d.category !== "TRAVEL" ? String(d.amountTaxInclusive) : "");
  const [receipt, setReceipt] = useState<string | null>(d.receiptImage ?? null);
  const [receiptErr, setReceiptErr] = useState<string | null>(null);

  const picked = props.sites.find((s) => s.siteName === sitePick) ?? null;
  const kmLocked = transport === "GASOLINE" && picked?.oneWayKm != null;
  const kmValue = kmLocked ? String(picked!.oneWayKm) : km;
  const mult = trip === "ROUND" ? 2 : 1;

  const total = useMemo(() => {
    if (category !== "TRAVEL") return Number(amount) || 0;
    if (transport === "GASOLINE") return Math.round(GASOLINE_YEN_PER_KM * (Number(kmValue) || 0) * mult);
    if (transport === "NONE") return 0;
    if (transport === "PARKING") return Number(oneWay) || 0;
    return (Number(oneWay) || 0) * mult;
  }, [category, transport, kmValue, oneWay, amount, mult]);

  const needReceipt = category !== "TRAVEL" || RECEIPT_REQUIRED.has(transport);

  return (
    <form action={formAction} className="space-y-4 rounded-3xl bg-white p-5 text-slate-900 shadow-sm ring-1 ring-black/5">
      {props.shift && <input type="hidden" name="shiftId" value={props.shift.id} />}
      <input type="hidden" name="receiptImage" value={receipt ?? ""} />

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
        <>
          <label className="block text-xs font-black">
            交通種別
            <select name="transportType" value={transport} onChange={(e) => setTransport(e.target.value)} required className={field}>
              <option value="" disabled>選んでください</option>
              {TRANSPORT_TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </label>

          {transport && transport !== "NONE" && transport !== "PARKING" && (
            <div className="grid grid-cols-2 gap-2">
              {[
                { v: "ONE_WAY", l: "片道" },
                { v: "ROUND", l: "往復" },
              ].map((o) => (
                <label key={o.v} className={`flex cursor-pointer items-center justify-center rounded-xl border-2 py-3 text-sm font-black ${trip === o.v ? "border-[#b91c1c] bg-red-50 text-[#b91c1c]" : "border-slate-200 text-slate-500"}`}>
                  <input type="radio" name="tripType" value={o.v} checked={trip === o.v} onChange={() => setTrip(o.v)} className="sr-only" />
                  {o.l}
                </label>
              ))}
            </div>
          )}

          {transport === "GASOLINE" && (
            <label className="block text-xs font-black">
              片道のキロ数（km）
              <input
                name="distanceKm"
                type="number"
                step="0.1"
                min="0"
                inputMode="decimal"
                value={kmValue}
                onChange={(e) => setKm(e.target.value)}
                readOnly={kmLocked}
                className={`${field} ${kmLocked ? "bg-slate-100" : ""}`}
              />
              <span className="mt-1 block text-[11px] font-bold text-slate-500">
                {kmLocked ? "この現場は距離が登録済みのため入力不要です。" : "この現場の1回目だけ入力します。次からは自動で入ります。"}
                {` ${GASOLINE_YEN_PER_KM}円 × ${kmValue || 0}km × ${mult === 2 ? "往復2" : "片道1"} で自動計算・領収書は不要です。`}
              </span>
            </label>
          )}

          {transport && transport !== "GASOLINE" && transport !== "NONE" && (
            <label className="block text-xs font-black">
              {transport === "PARKING" ? "金額（税込）" : "片道の金額（税込）"}
              <input name="oneWayAmount" type="number" min="1" inputMode="numeric" value={oneWay} onChange={(e) => setOneWay(e.target.value)} className={field} />
            </label>
          )}
        </>
      ) : (
        <label className="block text-xs font-black">
          税込金額
          <input name="amountTaxInclusive" type="number" min="1" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} className={field} />
        </label>
      )}

      <label className="block text-xs font-black">
        内容・備考{category === "OTHER" ? "（必須）" : "（任意）"}
        <textarea name="description" rows={2} defaultValue={d.description ?? ""} className={field} placeholder="例：〇〇駅〜〇〇駅" />
      </label>

      {(needReceipt || receipt) && (
        <div className="space-y-2">
          <p className="text-xs font-black">
            領収書の写真 {needReceipt ? <span className="text-[#b91c1c]">（必須・添付しないと申請できません）</span> : "（任意）"}
          </p>
          <input
            type="file"
            accept="image/*"
            capture="environment"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              setReceiptErr(null);
              try {
                setReceipt(await shrinkImage(f));
              } catch (err) {
                setReceiptErr(err instanceof Error ? err.message : "画像を読み込めませんでした");
              }
            }}
            className="block w-full text-xs"
          />
          {receiptErr && <p className="text-xs font-bold text-red-600">{receiptErr}</p>}
          {receipt && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={receipt} alt="領収書" className="max-h-48 rounded-xl border object-contain" />
          )}
        </div>
      )}

      <div className="rounded-2xl bg-[#0f1e2d] p-4 text-white">
        <p className="text-xs font-bold text-slate-300">申請金額（税込）</p>
        <p className="mt-1 text-3xl font-black">¥{total.toLocaleString()}</p>
      </div>

      {state.error && <p className="rounded-xl bg-red-50 p-3 text-sm font-bold text-red-700">{state.error}</p>}
      <button disabled={pending} className="w-full rounded-2xl bg-[#b91c1c] py-3 font-black text-white shadow-[0_4px_0_#7f1d1d] disabled:opacity-60">
        {pending ? "送信中…" : props.submitLabel}
      </button>
    </form>
  );
}
