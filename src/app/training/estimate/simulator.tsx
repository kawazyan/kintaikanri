"use client";

import Link from "next/link";
import dynamic from "next/dynamic";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { BarChart3, X, ChevronDown, ChevronLeft, ClipboardPlus, Copy, CloudDownload, CloudUpload, FileText, Grip, HelpCircle, Link2, ListChecks, Pencil, RotateCcw, PlayCircle, Search, Smartphone, SquareDashed } from "lucide-react";
import {
  AU_CALL_OPTIONS,
  CALL_OPTIONS,
  CAMPAIGNS,
  CAMPAIGN_TABS,
  brandOfMode,
  isChangeMode,
  devicesFor,
  findDevice,
  DEVICE_MODES,
  discountsFor,
  OPTIONS,
  OPTION_KIND_LABEL,
  type OptionKind,
  PAYMENT_COUNTS,
  PAYMENT_PROGRAMS,
  UQ_OPTION_IDS,
  PLANS,
  SUPPORTED_MODE,
  isNewContractMode,
  isSupportedMode,
  type CampaignTab,
  type PaymentProgram,
} from "@/lib/au-estimate-data";
import { calcEstimate, newEstimateInput, yen, type EstimateInput } from "@/lib/au-estimate-calc";
import { COLLECTION_CATEGORIES, COLLECTION_COUNTS, COLLECTION_MAX, TAG_FAMILIES, categoryOf, collectionTags, familyOf, makerOfTag, COLLECTION_MAKERS, type CollectionItem } from "@/lib/au-collection";

const SLOT_COUNT = 5;
type Slot = { mode: string; input: EstimateInput };
/** 最終回支払金額は機種と契約区分(機変/MNP・新規・番号移行)で違うので、公式の表から出す。無ければ手入力 */
/** 機種変更のときだけ使えるキャンペーン(ずっとauでありがとう割など)を、機変以外の区分では外す */
/** au マネ活特典は、マネ活のプラン(マネ活2系)のときだけ出る */
const isManePlan = (planId: string | null) => PLANS.find((p) => p.id === planId)?.kind === "moneykatsu";
/** キャンペーンが、いまの区分・ブランド・プランに合うか(適用条件に合うものだけ出す) */
const campaignApplies = (c: (typeof CAMPAIGNS)[number], mode: string, planId: string | null) =>
  (!c.onlyChange || isChangeMode(mode)) && (!c.brand || (c.brand === "UQ") === (brandOfMode(mode) === "UQ")) && (c.tab !== "au マネ活特典" || isManePlan(planId));
const campaignsFor = (mode: string, ids: string[], planId: string | null) => ids.filter((id) => { const c = CAMPAIGNS.find((x) => x.id === id); return !!c && campaignApplies(c, mode, planId); });

function effInput(s: Slot): EstimateInput {
  // 緑チェックを外した項目は、表示は残すが金額には入れない
  const off = s.input.offIds;
  const base = {
    ...s.input,
    campaignIds: campaignsFor(s.mode, s.input.campaignIds, s.input.planId).filter((id) => !off.includes(`cp:${id}`)),
    optionIds: s.input.optionIds.filter((id) => !off.includes(`opt:${id}`)),
    collection: s.input.collection.filter((c) => !off.includes(`col:${c.id}`)),
    removedIncluded: [...s.input.removedIncluded, ...off.filter((k) => k.startsWith("inc:")).map((k) => k.slice(4))],
  };
  if (!isSupportedMode(s.mode)) return base;
  const d = findDevice(s.mode, s.input.deviceName);
  const own = isNewContractMode(s.mode) ? d?.finalNew : d?.finalChange;
  const auto = d && own != null && d.price != null && d.price === s.input.price ? own : null;
  return { ...base, needResidual: true, residual: s.input.residual ?? auto };
}
const freshSlot = (): Slot => ({ mode: SUPPORTED_MODE, input: newEstimateInput() });

/** 入力内容はブラウザのタブを閉じるまで残す(sessionStorage)。サーバーには何も送らない */
const STORE_KEY = "au-estimate-training-v2";
function loadSaved(): { slots: Slot[]; active: number } | null {
  try {
    const raw = sessionStorage.getItem(STORE_KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as { slots?: Slot[]; active?: number };
    if (!Array.isArray(v.slots) || v.slots.length !== SLOT_COUNT) return null;
    // 項目が増えた新しい版でも壊れないよう、足りない項目は初期値で埋める
    const slots = v.slots.map((x) => ({ mode: typeof x?.mode === "string" ? x.mode : SUPPORTED_MODE, input: { ...newEstimateInput(), ...(x?.input ?? {}) } }));
    return { slots, active: typeof v.active === "number" && v.active >= 0 && v.active < SLOT_COUNT ? v.active : 0 };
  } catch {
    return null;
  }
}

const parseYen = (s: string): number | null => {
  const d = s.replace(/[^\d]/g, "");
  return d === "" ? null : Number(d);
};

type ModalKind = null | "discount" | "payment" | "plan" | "options" | "campaign" | "collection";

/** ブラウザ側だけで描画する(保存済みの入力を最初の描画から使うため) */
export const EstimateSimulator = dynamic(() => Promise.resolve(EstimateSimulatorInner), { ssr: false });

function EstimateSimulatorInner({ standalone = false }: { standalone?: boolean }) {
  const [saved] = useState(loadSaved);
  const [slots, setSlots] = useState<Slot[]>(() => saved?.slots ?? Array.from({ length: SLOT_COUNT }, freshSlot));
  const [active, setActive] = useState(saved?.active ?? 0);
  const [modal, setModal] = useState<ModalKind>(null);
  const [planFilter, setPlanFilter] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [howto, setHowto] = useState(false);
  useEffect(() => {
    try {
      sessionStorage.setItem(STORE_KEY, JSON.stringify({ slots, active }));
    } catch {
      /* 保存できない環境では何もしない */
    }
  }, [slots, active]);

  const slot = slots[active];
  const supported = isSupportedMode(slot.mode);
  const input = slot.input;
  const result = useMemo(() => calcEstimate(effInput(slot)), [slot]);

  const patch = (p: Partial<EstimateInput>) =>
    setSlots((all) => all.map((s, i) => (i === active ? { ...s, input: { ...s.input, ...p } } : s)));
  // au↔UQ を切り替えたら、機種とプラン(と割引)を選び直す
  const setMode = (mode: string) =>
    setSlots((all) =>
      all.map((s, i) => {
        if (i !== active) return s;
        if (brandOfMode(mode) === brandOfMode(s.mode)) return { ...s, mode, input: { ...s.input, residual: null, campaignIds: campaignsFor(mode, s.input.campaignIds, s.input.planId) } };
        return { mode, input: newEstimateInput() };
      }),
    );

  const plan = PLANS.find((p) => p.id === input.planId);
  const device = result.device;
  /** +1collection のうち、緑チェックが入っている(金額に入る)商品 */
  const colOn = input.collection.filter((c) => !input.offIds.includes(`col:${c.id}`));

  const toggleOff = (key: string) => patch({ offIds: input.offIds.includes(key) ? input.offIds.filter((k) => k !== key) : [...input.offIds, key] });

  const onDevice = (name: string) => {
    const d = findDevice(slot.mode, name);
    patch({ deviceName: name, price: d?.price ?? null, residual: null });
  };

  const copyToNext = () => {
    const next = slots.findIndex((s, i) => i !== active && !s.input.deviceName && !s.input.planId);
    if (next < 0) return setNotice("コピー先の空きタブがありません");
    setSlots((all) => all.map((s, i) => (i === next ? { mode: slot.mode, input: structuredClone(slot.input) } : s)));
    setNotice(`タブ${next + 1}にコピーしました`);
  };
  const reset = () => setSlots((all) => all.map((s, i) => (i === active ? freshSlot() : s)));

  const tabTotal = (s: Slot) => {
    const r = calcEstimate(effInput(s));
    return r.monthlyTotal == null && !r.device ? null : r;
  };

  return (
    <main className="min-h-screen bg-white pb-10 text-[16.8px] font-bold text-slate-900" style={{ "--spacing": "0.3rem" } as React.CSSProperties}>
      {/* 訓練用であることの表示(常に出す) */}
      <div className="sticky top-0 z-30 flex items-center gap-2 bg-slate-900 px-3 py-2 text-[12px] font-bold leading-snug text-white md:text-[14.4px]">
        {!standalone && <Link href="/menu" className="flex items-center gap-1 rounded-md bg-white/10 px-2 py-1"><ChevronLeft size={17} />戻る</Link>}
        <span className="shrink-0 whitespace-nowrap rounded bg-amber-400 px-1.5 py-0.5 text-[12px] font-black text-slate-900">訓練用</span>
        <span className="min-w-0 md:truncate">実際のシステムではありません。入力内容はこのブラウザ内だけで保持され、ブラウザを閉じると消えます。</span>
      </div>

      <div className="flex justify-end px-2 pt-2 md:px-[14.4px]">
        <button type="button" onClick={() => setHowto(true)} className="flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-[#0b5fc4] px-4 py-2 text-[16px] font-bold text-white shadow-sm active:brightness-90 md:w-auto">
          <PlayCircle size={22} />使い方説明動画を見る
        </button>
      </div>
      {howto && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3" onClick={() => setHowto(false)}>
          <div className="w-full max-w-[860px] rounded-2xl bg-white p-3 shadow-2xl md:p-5" onClick={(e) => e.stopPropagation()}>
            <div className="mb-2 flex items-center justify-between gap-2">
              <p className="text-[18px] font-black text-slate-900">使い方説明動画(冒頭のみ)</p>
              <button type="button" aria-label="閉じる" onClick={() => setHowto(false)} className="rounded-md bg-slate-200 p-1.5 text-slate-700"><X size={20} /></button>
            </div>
            <video
              src="/training/estimate-howto-preview.mp4"
              poster="/training/estimate-howto-poster.jpg"
              controls
              playsInline
              preload="metadata"
              controlsList="nodownload noplaybackrate noremoteplayback"
              disablePictureInPicture
              disableRemotePlayback
              onContextMenu={(e) => e.preventDefault()}
              className="aspect-video w-full rounded-lg bg-black"
            />
            <p className="mt-2 text-[14px] font-normal text-slate-600">ここでご覧いただけるのは冒頭のみです。続きは、システムをご利用いただいた後にご覧いただけます。</p>
          </div>
        </div>
      )}

      <FitBox>
      <div className="pb-2 pl-2 pr-2 pt-[4.8px] md:pl-[26.4px] md:pr-[14.4px]">
        {/* タイトル行 */}
        <div className="flex min-h-[42px] flex-wrap items-center gap-[12px]">
          <h1 className="mr-auto whitespace-nowrap text-[24px] md:text-[30px] font-black leading-none tracking-tight">お支払い目安額</h1>
          <div className="contents max-md:hidden">
          <ToolBtn icon={Link2} label="回線紐づけ" disabled />
          <ToolBtn icon={FileText} label="お支払い目安額(固定)" disabled />
          <ToolBtn icon={ListChecks} label="サマリ表示" disabled />
          <ToolBtn icon={ClipboardPlus} label="補助帳票" disabled />
          <ToolBtn icon={Pencil} label="お申し込み" disabled />
          </div>
        </div>
        {notice && <p className="mt-1 text-right text-[14.4px] font-bold text-emerald-700">{notice}</p>}

        {/* タブ行(5枠)+ コピー・アイコン群。下は赤い線 */}
        <div className="mt-[8.4px] flex flex-wrap items-end border-b-[3.6px] border-red-500">
          <div className="grid w-full min-w-0 grid-cols-5 gap-x-[4px] md:w-auto md:min-w-[700px] md:flex-1 md:gap-x-[8.4px]">
            {slots.map((s, i) => {
              const r = tabTotal(s);
              const on = i === active;
              return (
                <button
                  key={i}
                  type="button"
                  onClick={() => { setActive(i); setNotice(""); }}
                  className={`flex min-h-[61.2px] min-w-0 flex-col items-center justify-center gap-0.5 rounded-t-lg border-2 border-b-0 px-1 py-1.5 md:flex-row md:justify-start md:gap-2 md:px-2 ${on ? "border-red-500 bg-white" : "border-transparent bg-[#d3d5d8]"}`}
                >
                  <span className={`hidden h-6 w-6 shrink-0 items-center justify-center rounded border-2 text-[16.8px] md:flex ${on ? "border-red-500 bg-white text-red-500" : "border-slate-400 bg-white"}`}>{on ? "✓" : ""}</span>
                  <span className={`min-w-0 max-w-full flex-1 text-center leading-tight ${on ? "text-red-600" : "text-slate-900"}`}>
                    <span className="block text-[11px] font-bold md:hidden">タブ{i + 1}</span>
                    {r ? <span className="hidden break-words md:block text-[14.4px] font-bold leading-[1.15] [overflow-wrap:anywhere] 2xl:text-[14.4px] max-[1500px]:text-[12px]">{s.mode}</span> : null}
                    <span className={`block text-[13px] md:text-[18px] ${on ? "font-bold" : ""}`}>{r?.monthlyTotal != null ? yen(r.monthlyTotal) : "-円"}</span>
                  </span>
                </button>
              );
            })}
          </div>
          <div className="flex w-full flex-wrap items-center gap-[6px] pb-[3.6px] pt-2 md:ml-[27.6px] md:w-auto md:shrink-0 md:flex-nowrap md:pt-0">
            <ToolBtn icon={Copy} label="コピー" onClick={copyToNext} />
            <IconBtn icon={CloudUpload} />
            <IconBtn icon={CloudDownload} />
            <IconBtn icon={Pencil} />
            <IconBtn icon={BarChart3} />
            <IconBtn icon={HelpCircle} />
            <IconBtn icon={RotateCcw} onClick={reset} />
          </div>
        </div>

        <div className="mt-[1.2px] grid grid-cols-[minmax(0,1fr)] gap-[13.2px] lg:grid-cols-[minmax(0,518fr)_minmax(0,523fr)_minmax(0,403fr)]">
          {/* ================= 左: 端末料金 ================= */}
          <section className="relative flex flex-col bg-[#cbe7f4]">
            <span aria-hidden className="absolute -left-[26.4px] top-40 hidden rounded-l bg-slate-300 px-1 py-2 text-[12px] font-bold text-slate-800 [writing-mode:vertical-rl] xl:block">ご説明コンテンツ</span>
            <div className="flex h-[62.4px] items-center gap-2 px-2">
              <h2 className="shrink-0 text-[21.6px] font-black">端末料金</h2>
              <Select value={slot.mode} onChange={setMode} className="min-w-0 flex-1 !border-2 !border-sky-500 text-[15.6px]">
                {DEVICE_MODES.map((m) => <option key={m} value={m}>{m}</option>)}
              </Select>
              <GrayBtn disabled>機種比較</GrayBtn>
            </div>

            <div className="flex flex-1 flex-col bg-[#e5f3fa] px-[21px] pb-2 pt-2">
              {!supported ? (
                <p className="rounded-lg bg-white/80 p-4 text-[15.6px] font-bold leading-relaxed text-slate-800">
                  この区分は訓練版では未対応です。<br />「auスマホ・ケータイ」「UQスマホ」の機変・MNP・新規・番号移行を選ぶと練習できます。
                </p>
              ) : (
                <>
                  <div className="flex items-start gap-3">
                    <span className="flex h-[88.8px] w-[76.8px] shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-[#5b2a43] to-[#1b1220] text-white/80"><Smartphone size={41} /></span>
                    <div className="min-w-0 flex-1 space-y-2">
                      <Select value={input.deviceName} onChange={onDevice} className="w-full !py-1.5 text-[20.4px] !font-bold">
                        <option value="">ー選択してくださいー</option>
                        {devicesFor(slot.mode).map((d, i) =>
                          "header" in d ? <option key={i} disabled>{`――${d.header}――`}</option> : <option key={d.name} value={d.name}>{d.name}</option>,
                        )}
                      </Select>
                      <div className="flex items-center gap-2">
                        <span className="shrink-0 text-[16.8px] font-bold">販売価格</span>
                        <div className="flex min-w-0 flex-1 items-center overflow-hidden rounded border border-slate-400 bg-white">
                          <span className="flex h-[47px] w-[41px] shrink-0 items-center justify-center border-r border-slate-300 bg-slate-200 text-slate-500"><Grip size={19} /></span>
                          <input
                            inputMode="numeric"
                            placeholder="-"
                            value={input.price == null ? "" : input.price.toLocaleString("ja-JP")}
                            onChange={(e) => patch({ price: parseYen(e.target.value) })}
                            className="min-w-0 flex-1 px-2 py-0 text-right text-[20px] font-bold tabular-nums outline-none md:text-[24px]"
                          />
                          <span className="pr-2 text-[16.8px]">円</span>
                        </div>
                      </div>
                    </div>
                  </div>
                  {input.deviceName && !result.device && input.price != null && input.price > 0 && (
                    <p className="mt-1 text-[13.2px] font-bold text-amber-700">この機種の「{slot.mode.replace("auスマホ・ケータイ ", "").replace("UQスマホ ", "").replace("※スマートウォッチ含", "")}」の最終回支払金額は未確認です。「分割支払金入力」で最終回支払金額を入力してください。</p>
                  )}
                  {input.deviceName && findDevice(slot.mode, input.deviceName)?.price == null && (
                    <p className="mt-1 text-[13.2px] font-bold text-amber-700">この機種の価格は未登録です。実機の画面を見て販売価格を入力してください。</p>
                  )}

                  {/* 割引内訳 */}
                  <div className="mt-3 border-t border-slate-300 pt-2">
                    <b className="text-[18px] text-[#0b4a73]">割引内訳</b>
                    <div className="mt-1.5 flex items-start justify-between gap-2">
                      <GrayBtn onClick={() => setModal("discount")}>割引内訳入力</GrayBtn>
                      <div className="w-[48%] space-y-1 text-[16.8px]">
                        <p className="flex justify-between"><span>店頭値引き</span><span className="tabular-nums">{(input.storeDiscount + (device?.campaignDiscount ?? 0)).toLocaleString("ja-JP")} 円</span></p>
                        <p className="flex justify-between"><span>ポイント値引き</span><span className="tabular-nums">{input.pointDiscount.toLocaleString("ja-JP")} 円</span></p>
                      </div>
                    </div>
                  </div>

                  {/* 分割支払金 */}
                  <div className="mt-3 border-t border-slate-300 pt-2">
                    <div className="flex items-center justify-between">
                      <b className="text-[18px] text-[#0b4a73]">分割支払金</b>
                      <span className="text-[22.8px] tabular-nums">{result.installmentTotal != null ? result.installmentTotal.toLocaleString("ja-JP") : "-"} <span className="text-[16.8px]">円</span></span>
                    </div>
                    <div className="mt-1.5"><GrayBtn onClick={() => setModal("payment")}>分割支払金入力</GrayBtn></div>
                    <div className="mt-2 flex gap-2">
                      <Select
                        value={String(input.program === "スマトク+" ? 24 : input.count)}
                        onChange={(v) => {
                          const n = Number(v);
                          patch({ count: n, program: n === 24 ? "スマトク+" : "通常割賦" });
                        }}
                        className="!py-1.5 text-[20.4px]"
                      >
                        {PAYMENT_COUNTS.map((c) => <option key={c} value={c}>{c === 0 ? "一括" : `${c}回`}</option>)}
                      </Select>
                      {(input.program === "スマトク+" || input.count === 24) && (
                        <Select
                          value={input.program}
                          onChange={(v) => patch({ program: v as PaymentProgram, count: 24 })}
                          className="!py-1.5 text-[20.4px]"
                        >
                          {PAYMENT_PROGRAMS.map((p) => <option key={p} value={p}>{p === "通常割賦" ? "通常分割" : p}</option>)}
                        </Select>
                      )}
                    </div>
                    <div className="mt-1 text-right text-[16.8px] leading-[1.55]">
                      {device ? (
                        <>
                          <p>初回 {yen(device.firstPayment)}　月々 {yen(device.monthlyPayment)}</p>
                          {device.finalPayment > 0 && <p>最終回支払金額 {yen(device.finalPayment)}　延長回数 {device.extCount}回</p>}
                          {device.extCount > 0 && <p>延長後初回 {yen(device.extFirst)}　延長後月々 {yen(device.extMonthly)}</p>}
                          {input.program === "スマトク+" && <p className="text-[15px]">※特典利用料最大2.2万円発生する可能性があります。</p>}
                        </>
                      ) : (
                        <p>初回 -円　月々 -円　最終回支払金額 -円　延長回数 -回</p>
                      )}
                    </div>
                  </div>

                  {/* 実質負担金 */}
                  <div className="mt-2 flex items-start justify-between gap-2 border-t border-slate-300 pt-2">
                    <div>
                      <p className="text-[18px] font-black text-[#0b4a73]">実質負担金</p>
                      <p className="text-[14.4px]">(ポイント値引き含む)</p>
                    </div>
                    <div className="text-right">
                      <p className="text-[26.4px] font-bold tabular-nums">{result.netBurden != null ? result.netBurden.toLocaleString("ja-JP") : "-"} <span className="text-[16.8px] font-bold">円</span></p>
                      {device && device.saving > 0 && <p className="text-[20.4px] font-bold tabular-nums text-red-600">{device.saving.toLocaleString("ja-JP")} <span className="text-[15.6px] font-bold">円 お得</span></p>}
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* 青いフッター */}
            <div className="grid grid-cols-2 gap-px bg-white/70 text-[#0b4a73]">
              <div className="bg-[#bde3f6] px-3 py-2">
                <p className="text-[16.8px] font-black">店頭お支払い額</p>
                <p className="text-right text-red-600"><span className="text-[40.8px] font-bold tabular-nums">{device || colOn.length > 0 ? ((device?.storeNow ?? 0) + result.collection.storeNow).toLocaleString("ja-JP") : "-"}</span> <span className="text-[19.2px] font-bold">円</span></p>
                <p className="text-[13.2px] text-slate-900">(初回のみ{result.firstTotal != null ? yen(result.firstTotal) : "-円"}{device && device.finalPayment ? `/最終回支払金額${yen(device.finalPayment)}` : ""})</p>
              </div>
              <div className="bg-[#bde3f6] px-3 py-2">
                <p className="text-[16.8px] font-black">{device && device.count > 1 ? `2〜${device.count - (device.finalPayment ? 1 : 0)}回のお支払い額` : "月々のお支払い額"}</p>
                <p className="text-right text-red-600"><span className="text-[40.8px] font-bold tabular-nums">{result.monthlyDevice != null ? result.monthlyDevice.toLocaleString("ja-JP") : "-"}</span> <span className="text-[19.2px] font-bold">円</span></p>
              </div>
            </div>
          </section>

          {/* ================= 中: 月々のご利用料金 ================= */}
          <section className="flex flex-col bg-[#f8dde2]">
            <h2 className="flex h-[57.6px] items-center px-3 text-[21.6px] font-black text-[#a01637]">月々のご利用料金</h2>
            <div className="flex flex-1 flex-col gap-1.5 px-1.5 pb-1.5">
              <div className="space-y-2.5 bg-white px-2.5 pb-2.5 pt-3">
                <div className="flex items-center gap-2">
                  <span className="w-[144px] shrink-0 text-[16.8px]">基本パック</span>
                  <div className="flex min-h-[43px] flex-1 items-center justify-between rounded border border-slate-400 bg-white px-3 py-0 text-[19.2px]">{plan ? plan.name : ""}<ChevronDown size={19} /></div>
                </div>
                <div className="flex items-center gap-2">
                  <b className="w-[144px] shrink-0 text-[16.8px]">料金プラン</b>
                  <GrayBtn onClick={() => setModal("plan")} className="min-h-[55px] flex-1 !py-1 text-left text-[18px] leading-tight">{plan ? `${plan.name}${input.callOption !== "オプション無し" ? `${input.callOption}` : ""}` : <span className="text-slate-500">料金プランを選択</span>}</GrayBtn>
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-[144px] shrink-0 text-[15.6px] leading-tight">インターネット<br />接続サービス</span>
                  <GrayBtn disabled className="min-h-[45px] flex-1 !py-1 text-left text-[18px]">{plan && plan.brand === "au" ? "5G NET (料金プランに含む)" : ""}</GrayBtn>
                </div>
                <Select value={input.aupay ? "有" : "無"} onChange={(v) => patch({ aupay: v === "有" })} className="w-full !py-1.5 text-[19.2px] !font-bold">
                  <option value="有">au PAY カード有</option>
                  <option value="無">au PAY カード無</option>
                </Select>
              </div>

              <div className="bg-white px-3 pb-2.5 pt-2">
                <div className="flex items-center justify-between">
                  <b className="text-[18px] text-[#a01637]">オプションサービス</b>
                  <GrayBtn onClick={() => setModal("options")}>オプション変更</GrayBtn>
                </div>
                <ul className="mt-2 min-h-[72px] divide-y divide-dotted divide-slate-300">
                  {/* 緑チェックを外すと表示は残って金額に入らない。オプション変更の中でチェックを外すと表示も消える */}
                  {(plan?.includedOptions ?? []).filter((n) => !input.removedIncluded.includes(n)).map((n) => (
                    <OptionChip key={n} name={n} on={!input.offIds.includes(`inc:${n}`)} price="0円" onToggle={() => toggleOff(`inc:${n}`)} />
                  ))}
                  {OPTIONS.filter((o) => input.optionIds.includes(o.id) && !(plan?.includedOptions ?? []).includes(o.name)).map((o) => {
                    const off = input.offIds.includes(`opt:${o.id}`);
                    return <OptionChip key={o.id} name={o.name} on={!off} price={off ? "0円" : o.kind === "once" ? `${yen(o.once ?? 0)}(1回)` : yen(o.monthly)} onToggle={() => toggleOff(`opt:${o.id}`)} />;
                  })}
                </ul>
              </div>

              <div className="bg-white p-3">
                <b className="text-[18px] text-[#a01637]">割引サービス</b>
                <div className="mt-1.5 flex flex-col gap-1.5">
                  {(() => {
                    const all = discountsFor(plan).filter((d) => d.id !== "aupay-card"); // au PAY カード割は「au PAY カード有」で自動適用
                    const MAIN = ["smart-value", "family-2", "family-3"];
                    const main = all.filter((d) => MAIN.includes(d.id));
                    const hasFamily = main.some((d) => d.id.startsWith("family"));
                    const toggleOne = (d: (typeof all)[number], on: boolean) => {
                      const rest = input.discountIds.filter((id) => id !== d.id && !(d.group && all.find((x) => x.id === id)?.group === d.group));
                      patch({ discountIds: on ? rest : [...rest, d.id] });
                    };
                    const onOff = (on: boolean) => (
                      <span className={`shrink-0 rounded-lg px-4 py-2.5 text-[18px] font-bold text-white ${on ? "bg-red-600" : "bg-slate-400"}`}>{on ? "ON" : "OFF"}</span>
                    );
                    // スマートバリューと家族割は1つのプルダウンにまとめる(例: スマートバリュー+家族割3人以上 ▲2,310円)
                    const combos: { key: string; ids: string[]; label: string; total: number }[] = [];
                    if (hasFamily) {
                      const sv = main.find((d) => d.id === "smart-value");
                      const fams = main.filter((d) => d.id.startsWith("family"));
                      const short = (d: (typeof all)[number]) => (d.id === "family-2" ? "家族割2人" : "家族割3人以上");
                      if (sv) combos.push({ key: "smart-value", ids: ["smart-value"], label: sv.name, total: sv.monthly });
                      for (const f of fams) combos.push({ key: f.id, ids: [f.id], label: short(f), total: f.monthly });
                      if (sv) for (const f of fams) combos.push({ key: `smart-value+${f.id}`, ids: ["smart-value", f.id], label: `${sv.name}+${short(f)}`, total: sv.monthly + f.monthly });
                    }
                    const curMain = input.discountIds.filter((id) => MAIN.includes(id));
                    const curKey = combos.find((c) => c.ids.length === curMain.length && c.ids.every((id) => curMain.includes(id)))?.key ?? "";
                    const mainOn = curKey !== "";
                    return (
                      <>
                        {all.length === 0 && <p className="rounded border border-slate-300 bg-slate-50 px-3 py-2 text-slate-400">このプランで選べる割引はありません</p>}
                        {hasFamily ? (
                          <div className={`flex items-center gap-2 text-[20.4px] ${mainOn ? "" : "text-slate-500"}`}>
                            <select
                              value={curKey}
                              onChange={(e) => {
                                const c = combos.find((x) => x.key === e.target.value);
                                const others = input.discountIds.filter((id) => !MAIN.includes(id));
                                patch({ discountIds: c ? [...others, ...c.ids] : others });
                              }}
                              className="min-h-11 min-w-0 flex-1 rounded border border-slate-400 bg-white px-2 text-[16.8px] font-bold"
                            >
                              <option value="">適用なし</option>
                              {combos.map((c) => <option key={c.key} value={c.key}>{c.label} ▲{c.total.toLocaleString("ja-JP")}円</option>)}
                            </select>
                            <button
                              type="button"
                              onClick={() => {
                                const others = input.discountIds.filter((id) => !MAIN.includes(id));
                                patch({ discountIds: mainOn ? others : [...others, "smart-value"] });
                              }}
                            >
                              {onOff(mainOn)}
                            </button>
                          </div>
                        ) : null}
                        {all.filter((d) => !hasFamily || !MAIN.includes(d.id)).map((d) => {
                          const on = input.discountIds.includes(d.id);
                          return (
                            <button key={d.id} type="button" onClick={() => toggleOne(d, on)} className={`flex items-center gap-2 text-left text-[20.4px] ${on ? "" : "text-slate-500"}`}>
                              <span className="flex min-h-11 min-w-0 flex-1 items-center justify-between rounded border border-slate-400 bg-white px-3">
                                <span className="truncate">{d.name} ▲{d.monthly.toLocaleString("ja-JP")}円</span><ChevronDown size={19} className="shrink-0" />
                              </span>
                              {onOff(on)}
                            </button>
                          );
                        })}
                      </>
                    );
                  })()}
                </div>
              </div>

              <div className="mt-auto grid grid-cols-[1fr_1.05fr] gap-x-2 pt-1">
                <div>
                  <p className="text-[16.8px] font-black text-[#a01637]">契約事務手数料</p>
                  <div className="mt-1 flex items-center gap-1.5">
                    <span className="flex h-[30px] flex-1 items-center justify-between rounded border border-slate-400 bg-white px-2 text-[18px] tabular-nums">{plan || device ? result.contractFee.toLocaleString("ja-JP") : "-"}<ChevronDown size={17} /></span>
                    <span className="text-[16.8px]">円</span>
                  </div>
                  <p className="mt-1 text-[16.8px] font-black text-[#a01637]">翌月請求金額</p>
                  <p className="text-right text-[18px] tabular-nums">{plan || device ? "0" : "-"} <span className="text-[15.6px]">円</span></p>
                </div>
                <div>
                  <p className="text-[16.8px] font-black text-[#a01637]">月々のお支払い額</p>
                  <p className="text-right text-[15px]">小計 {result.usage.subtotal != null ? `${result.usage.subtotal.toLocaleString("ja-JP")} 円` : "- 円"}{result.usage.benefit > 0 ? ` ▲${result.usage.benefit.toLocaleString("ja-JP")} 円 お得` : ""}</p>
                  <p className="text-right text-red-600">{result.usage.mane && <span className="mr-2 text-[16.8px] font-bold">実質</span>}<span className="text-[40.8px] font-bold tabular-nums">{result.usage.net != null ? result.usage.net.toLocaleString("ja-JP") : "-"}</span> <span className="text-[18px] font-bold">円</span></p>
                </div>
              </div>
            </div>
          </section>

          {/* ================= 右: キャンペーン / +1collection / 合計 ================= */}
          <section className="flex flex-col gap-1.5">
            <div className="flex min-h-[240px] flex-1 flex-col bg-[#dfebb9]">
              <div className="flex min-h-[62.4px] items-center justify-between gap-2 px-3">
                <h2 className="text-[21.6px] font-black text-[#3b5a12]">キャンペーン関連</h2>
                <GrayBtn onClick={() => setModal("campaign")}>追加/変更</GrayBtn>
              </div>
              <ul className="m-1.5 mt-0 flex-1 space-y-2.5 bg-[#f3f8e3] p-3">
                {CAMPAIGNS.filter((c) => campaignsFor(slot.mode, input.campaignIds, input.planId).includes(c.id)).map((c) => (
                  <li key={c.id} className={`flex items-start gap-3 text-[18px] leading-tight ${input.offIds.includes(`cp:${c.id}`) ? "text-slate-400" : ""}`}>
                    <button type="button" onClick={() => toggleOff(`cp:${c.id}`)} className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded text-[18px] ${input.offIds.includes(`cp:${c.id}`) ? "border-2 border-slate-400 bg-white" : "bg-[#0a9b5c] text-white"}`}>{input.offIds.includes(`cp:${c.id}`) ? "" : "✓"}</button>
                    <span>{c.title}<span className="block text-[16.8px]">{c.detail}</span></span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="bg-[#f7efba]">
              <div className="flex items-center justify-between px-3 py-2.5">
                <h2 className="text-[21.6px] font-black text-[#6b4b0a]">au +1collection</h2>
                <GrayBtn onClick={() => setModal("collection")}>追加/変更</GrayBtn>
              </div>
              <div className="mx-1.5 min-h-[144px] bg-[#fdfbee] p-2 text-[16.8px]">
                {input.collection.length === 0 ? (
                  <p className="text-[14.4px] text-slate-500">商品が選ばれていません。「追加/変更」から選びます。</p>
                ) : (
                  <ul className="space-y-1.5">
                    {input.collection.map((c) => {
                      const off = input.offIds.includes(`col:${c.id}`);
                      return (
                        <li key={c.id} className={`flex items-start gap-2 leading-tight ${off ? "text-slate-400" : ""}`}>
                          <button type="button" aria-label={off ? "金額に入れる" : "金額から外す"} onClick={() => toggleOff(`col:${c.id}`)} className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded text-[18px] ${off ? "border-2 border-slate-400 bg-white" : "bg-[#0a9b5c] text-white"}`}>{off ? "" : "✓"}</button>
                          <span className="min-w-0 flex-1 text-[15.6px]">{c.name}</span>
                          <span className="shrink-0 tabular-nums">{yen(c.price)}</span>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
              <div className="px-3 pb-3">
                <Select value={String(input.collectionCount)} onChange={(v) => patch({ collectionCount: Number(v) })} className="mt-2 w-32 !py-2">
                  {COLLECTION_COUNTS.map((n) => <option key={n} value={n}>{n === 0 ? "一括" : `${n}回`}</option>)}
                </Select>
                <div className="mt-2 flex items-center justify-between text-[16.8px]"><span>{input.collectionCount === 0 ? "店頭でお支払い" : "月々のお支払い額"}</span><span className="text-[24px] font-bold text-red-600">{colOn.length === 0 ? "- 円" : yen(input.collectionCount === 0 ? result.collection.storeNow : result.collection.monthly)}</span></div>
                <p className="text-right text-[14.4px]">{input.collectionCount === 0 ? `(合計${colOn.length === 0 ? "-円" : yen(result.collection.total)})` : `(初回のみ${colOn.length === 0 ? "-円" : yen(result.collection.first)})`}</p>
              </div>
            </div>
            <div className="bg-[#f7d6d6] px-3 py-2.5">
              <p className="text-[16.8px] font-black text-[#a01637]">月々のお支払い目安額</p>
              <p className="mt-1 text-right text-red-600">
                {result.usage.mane && <span className="mr-2 text-[16.8px] font-bold">実質</span>}
                <span className="text-[50.4px] font-bold leading-none tabular-nums">{result.monthlyTotal != null ? result.monthlyTotal.toLocaleString("ja-JP") : "-"}</span>
                <span className="ml-1 text-[19.2px] font-bold">円〜</span>
              </p>
            </div>
          </section>
        </div>
        <div className="mt-[10px] grid items-start gap-[11px] lg:grid-cols-[minmax(0,518fr)_minmax(0,523fr)_minmax(0,403fr)]">
          <div className="text-[12px] leading-snug text-slate-900">
            ※見積りは作成時の情報です。料金や提供条件は変更の可能性があります。<br />※税込価格です。※ポイント数は計算値で、実際と異なることがあります。※訓練用の画面です。実際の見積りは店頭端末で作成してください。
            {supported && (() => {
              const d = findDevice(slot.mode, input.deviceName);
              return d?.asOf && d.price === input.price ? <><br />{d.src === "official" ? `※機種代金は公式価格表(${d.asOf})の金額です。` : `※機種代金は他サイト掲載の${d.asOf}の価格です(公式で再確認できていません)。`}実機と違う場合は直接入力してください。</> : null;
            })()}
          </div>
          <div className="grid grid-cols-[1fr_1.05fr] items-center gap-x-2 pt-1 text-center">
            <p className="text-[13px] leading-tight text-slate-900">(初回のご利用料金と併せてのご請求)</p>
            <p className="text-[16px] font-bold text-[#a01637]">Pontaポイント還元 -Pt</p>
          </div>
          <button type="button" disabled className="flex items-center gap-2 bg-[#ee4b1c] px-3 py-3 text-left text-[18px] font-bold text-white"><SquareDashed size={18} />ポイントシミュレーターに連携</button>
        </div>
      </div>
      </FitBox>

      {modal === "discount" && (
        <Modal title="割引内訳入力" onClose={() => setModal(null)}>
          <Field label="店頭値引き(円)" value={input.storeDiscount} onChange={(v) => patch({ storeDiscount: v ?? 0 })} />
          <Field label="ポイント値引き(円)" value={input.pointDiscount} onChange={(v) => patch({ pointDiscount: v ?? 0 })} />
          <p className="text-[10px] text-amber-700">※割引が分割金にどう反映されるかは実機未確認の簡易計算です。</p>
        </Modal>
      )}

      {modal === "payment" && (
        <Modal title="分割支払金入力" onClose={() => setModal(null)}>
          <label className="block text-[12px] font-bold">方式
            <Select value={input.program} onChange={(v) => patch({ program: v as PaymentProgram, count: v === "スマトク+" ? 24 : input.count === 0 ? 0 : input.count })} className="mt-1 w-full">
              {PAYMENT_PROGRAMS.map((p) => <option key={p}>{p}</option>)}
            </Select>
          </label>
          {input.program === "通常割賦" && (
            <label className="block text-[12px] font-bold">回数
              <Select value={String(input.count)} onChange={(v) => patch({ count: Number(v) })} className="mt-1 w-full">
                {PAYMENT_COUNTS.map((c) => <option key={c} value={c}>{c === 0 ? "一括" : `${c}回`}</option>)}
              </Select>
            </label>
          )}
          {input.program === "スマトク+" && (
            <>
              <p className="text-[11px] text-slate-500">スマトク+は24回払いです。最終回は、機変なら機種代金の50%(100円未満切り捨て)、MNP・新規・番号移行は機種ごとに違います。</p>
              <Field label="最終回支払金額(空欄=自動)" value={input.residual} onChange={(v) => patch({ residual: v })} />
            </>
          )}
        </Modal>
      )}

      {modal === "plan" && (() => {
        const brand = brandOfMode(slot.mode);
        const plans = PLANS.filter((p) => p.brand === brand);
        // 「(〜1GB)」のプランは、元のプランと並べて出す(プルダウンの選択肢には出さない)
        const groupOf = (n: string) => n.replace(/\(〜1GB\)$/, "");
        const filter = planFilter ?? (plan ? groupOf(plan.name) : "すべて");
        const shown = filter === "すべて" ? plans : plans.filter((p) => groupOf(p.name) === filter);
        const callList = CALL_OPTIONS.filter((c) => (plan ? plan.price[c] !== undefined : AU_CALL_OPTIONS.includes(c as (typeof AU_CALL_OPTIONS)[number])));
        const close = () => { setPlanFilter(null); setModal(null); };
        const selectPlan = (p: (typeof plans)[number]) =>
          patch({ planId: p.id, campaignIds: campaignsFor(slot.mode, input.campaignIds, p.id), callOption: p.price[input.callOption] === undefined ? "オプション無し" : input.callOption, planPriceManual: null, removedIncluded: [], offIds: input.offIds.filter((k) => !k.startsWith("inc:")), discountIds: input.discountIds.filter((id) => discountsFor(p).some((d) => d.id === id)) });
        const radio = (on: boolean) => (
          <span className={`block h-[26px] w-[26px] shrink-0 rounded-full border-2 ${on ? "border-[#3d6b1f] bg-[#3d6b1f] shadow-[inset_0_0_0_4px_#e3f4e3]" : "border-slate-400 bg-white"}`} />
        );
        const card = (on: boolean) => `relative flex min-h-[72px] w-full items-center justify-center rounded-md border px-9 py-3 text-center text-[18px] ${on ? "border-[#8cc79a] bg-[#d9f1dc]" : "border-slate-400 bg-white"}`;
        const callPrice = plan ? plan.price[input.callOption] : null;
        return (
          <div className="fixed inset-0 z-40 overflow-y-auto bg-black/45 p-3 pt-14" onClick={close}>
            <div className="mx-auto w-full max-w-[1480px] rounded-2xl bg-gradient-to-b from-white to-slate-100 px-3 pb-5 pt-4 shadow-2xl md:rounded-[28px] md:px-10 md:pb-10 md:pt-8" onClick={(e) => e.stopPropagation()}>
              <h3 className="flex flex-wrap items-baseline gap-x-8 text-[30px] font-bold">
                <span>料金プラン</span>
                {plan && <span className="font-medium">{plan.name}{input.callOption !== "オプション無し" ? `/${input.callOption}` : ""}</span>}
                {plan && <span className="font-medium tabular-nums">{callPrice != null ? yen(callPrice) : "-円"}</span>}
              </h3>
              <div className="mt-6 pl-[170px]">
                <select
                  value={filter}
                  onChange={(e) => {
                    // プルダウン(タブ)でプランを選んだら、そのプランの箱も自動で選択される(選択は外せない)
                    setPlanFilter(e.target.value);
                    const hit = plans.find((p) => p.name === e.target.value);
                    if (hit) selectPlan(hit);
                  }}
                  className="h-[66px] w-full max-w-[780px] rounded-md border border-slate-400 bg-white px-5 text-[22px]"
                >
                  <option value="すべて">すべて</option>
                  {plans.filter((p) => groupOf(p.name) === p.name).map((p) => <option key={p.id} value={p.name}>{p.name}</option>)}
                </select>
              </div>
              <p className="mt-8 text-[22px] font-bold">プラン</p>
              <div className="mt-3 grid grid-cols-[minmax(0,1fr)] gap-3 md:gap-4 md:pl-8 md:grid-cols-3">
                {shown.map((p) => {
                  const on = input.planId === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => selectPlan(p)}
                      className={card(on)}
                    >
                      <span className="absolute left-5 top-1/2 flex h-[26px] w-[26px] -translate-y-1/2">{radio(on)}</span>
                      {p.name}
                    </button>
                  );
                })}
              </div>
              <p className="mt-8 text-[22px] font-bold">オプション</p>
              <p className="mt-3 pl-8 text-[22px] font-bold">通話オプション({brand})</p>
              <div className="mt-3 grid grid-cols-[minmax(0,1fr)] gap-3 md:gap-4 md:pl-8 md:grid-cols-3">
                {callList.map((c) => {
                  const on = input.callOption === c;
                  return (
                    <button key={c} type="button" onClick={() => patch({ callOption: c })} className={card(on)}>
                      <span className="absolute left-5 top-1/2 flex h-[26px] w-[26px] -translate-y-1/2">{radio(on)}</span>
                      {c}
                    </button>
                  );
                })}
              </div>
              {plan && callPrice == null && (
                <div className="mt-5 max-w-[520px] md:pl-8">
                  <p className="text-[16px] font-bold text-amber-700">この組み合わせの月額は未登録です。実機の画面を見て入力してください。</p>
                  <Field label="月額(円)" value={input.planPriceManual} onChange={(v) => patch({ planPriceManual: v })} />
                </div>
              )}
              <div className="mt-8 border-t border-slate-300 pt-8">
                <div className="flex gap-3 md:flex-wrap md:justify-center md:gap-10">
                  <button type="button" onClick={close} className="flex h-14 min-w-0 flex-1 items-center justify-center gap-3 rounded-md md:h-[78px] md:w-[340px] md:flex-none md:gap-6 bg-[#0b5fc4] text-[20px] font-bold text-white shadow md:text-[26px]"><span>‹</span>キャンセル</button>
                  <button type="button" onClick={close} className="flex h-14 min-w-0 flex-1 items-center justify-center gap-3 rounded-md md:h-[78px] md:w-[340px] md:flex-none md:gap-6 bg-[#e4572e] text-[20px] font-bold text-white shadow md:text-[26px]"><span>›</span>決定</button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {modal === "options" && (
        <OptionsModal
          selected={input.optionIds}
          planIncluded={(plan?.includedOptions ?? []).filter((n) => !input.removedIncluded.includes(n))}
          allPlanIncluded={plan?.includedOptions ?? []}
          uq={brandOfMode(slot.mode) === "UQ"}
          onChange={(ids, removed) =>
            patch({
              optionIds: ids,
              removedIncluded: removed,
              // 中でチェックを外した項目は消える。残った項目の「外した」状態は引き継ぐ
              offIds: input.offIds.filter((k) => (k.startsWith("opt:") ? ids.includes(k.slice(4)) : k.startsWith("inc:") ? !removed.includes(k.slice(4)) : true)),
            })
          }
          onClose={() => setModal(null)}
        />
      )}

      {modal === "collection" && (
        <CollectionModal deviceName={input.deviceName} selected={input.collection} onChange={(collection) => patch({ collection, offIds: input.offIds.filter((k) => !k.startsWith("col:") || collection.some((c) => c.id === Number(k.slice(4)))) })} onClose={() => setModal(null)} />
      )}

      {modal === "campaign" && (
        <CampaignModal mode={slot.mode} planId={input.planId} selected={input.campaignIds} onChange={(ids) => patch({ campaignIds: ids, offIds: input.offIds.filter((k) => !k.startsWith("cp:") || ids.includes(k.slice(3))) })} onClose={() => setModal(null)} />
      )}
    </main>
  );
}

/* ------------------------------------------------------------------ 部品 */

function GrayBtn({ children, onClick, disabled, className = "" }: { children: React.ReactNode; onClick?: () => void; disabled?: boolean; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`flex items-center gap-1.5 rounded-lg border border-slate-400 bg-gradient-to-b from-[#f4f4f4] to-[#cdcdcd] px-3 py-2 text-[16.8px] font-bold text-slate-800 shadow-sm enabled:active:brightness-90 ${className}`}
    >
      <SquareDashed size={17} className="shrink-0 text-red-600" />
      <span className="min-w-0">{children}</span>
    </button>
  );
}

function ToolBtn({ icon: Icon, label, onClick, disabled, badge }: { icon: typeof Copy; label: string; onClick?: () => void; disabled?: boolean; badge?: number }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled && !onClick}
      className="flex h-[42px] items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-400 bg-gradient-to-b from-[#f4f4f4] to-[#d4d4d4] px-3 text-[18px] font-bold text-slate-800 shadow-sm enabled:active:brightness-90"
    >
      <Icon size={20} className="text-red-600" />{label}
      {badge ? <span className="flex h-6 w-6 items-center justify-center rounded-full bg-red-600 text-[15.6px] font-black text-white">{badge}</span> : null}
    </button>
  );
}

function IconBtn({ icon: Icon, onClick }: { icon: typeof Copy; onClick?: () => void }) {
  return (
    <button type="button" onClick={onClick} className="flex h-[44.4px] w-[51.6px] items-center justify-center rounded-lg border border-slate-400 bg-gradient-to-b from-[#f4f4f4] to-[#d4d4d4] text-red-600 shadow-sm enabled:active:brightness-90">
      <Icon size={24} />
    </button>
  );
}

function Select({ value, onChange, children, className = "" }: { value: string; onChange: (v: string) => void; children: React.ReactNode; className?: string }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} className={`rounded border border-slate-400 bg-white px-2 py-1.5 font-bold text-slate-900 ${className}`}>
      {children}
    </select>
  );
}

function OptionChip({ name, price, on = true, onToggle }: { name: string; price: string; on?: boolean; onToggle?: () => void }) {
  return (
    <li className={`flex items-center gap-3 py-1.5 text-[18px] ${on ? "" : "text-slate-400"}`}>
      <button type="button" disabled={!onToggle} onClick={onToggle} className={`flex h-6 w-6 shrink-0 items-center justify-center rounded text-[18px] ${on ? "bg-[#0a9b5c] text-white" : "border-2 border-slate-400 bg-white"}`}>{on ? "✓" : ""}</button>
      <span className="min-w-0 flex-1 leading-tight">{name}</span>
      <span className={`shrink-0 tabular-nums ${on || price === "0円" ? "text-slate-500" : "font-bold text-red-600"}`}>{price}</span>
    </li>
  );
}

/** 横幅1024px以上の画面では、縮小して画面内に全部収める(スクロールや拡大率の調整なしで全体が見える)。1024px未満は縦に並べてスクロール */
function FitBox({ children }: { children: React.ReactNode }) {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState<{ w: number; h: number; s: number } | null>(null);
  useLayoutEffect(() => {
    const calc = () => {
      const o = outer.current;
      const i = inner.current;
      if (!o || !i) return;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      if (vw < 1024) return setFit((f) => (f ? null : f));
      const lw = Math.max(1280, vw);
      const top = o.getBoundingClientRect().top + window.scrollY;
      const h = i.offsetHeight;
      const s = Math.min(1, vw / lw, (vh - top - 52) / h);
      setFit((f) => (f && f.w === lw && f.h === h && Math.abs(f.s - s) < 0.001 ? f : { w: lw, h, s }));
    };
    calc();
    const ro = new ResizeObserver(calc);
    if (inner.current) ro.observe(inner.current);
    window.addEventListener("resize", calc);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", calc);
    };
  }, []);
  return (
    <div ref={outer} style={fit ? { width: fit.w * fit.s, height: fit.h * fit.s, margin: "0 auto" } : undefined}>
      <div ref={inner} style={fit ? { width: fit.w, transform: `scale(${fit.s})`, transformOrigin: "top left" } : undefined}>{children}</div>
    </div>
  );
}

function Modal({ title, onClose, onOk, children, wide }: { title: string; onClose: () => void; onOk?: () => void; children: React.ReactNode; wide?: boolean }) {
  return (
    <div className="fixed inset-0 z-40 flex items-start justify-center overflow-y-auto bg-black/45 p-3 pt-12" onClick={onClose}>
      <div className={`w-full ${wide ? "max-w-3xl" : "max-w-md"} rounded-2xl bg-white p-4 shadow-2xl`} onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-base font-black">{title}</h3>
          <button type="button" onClick={onClose} aria-label="閉じる" className="rounded-full bg-slate-100 p-1.5"><X size={16} /></button>
        </div>
        <div className="space-y-3">{children}</div>
        <div className="mt-4 flex gap-2">
          <button type="button" onClick={onClose} className="flex-1 rounded-lg bg-blue-600 py-2.5 text-sm font-black text-white">‹ キャンセル</button>
          <button type="button" onClick={onOk ?? onClose} className="flex-1 rounded-lg bg-orange-600 py-2.5 text-sm font-black text-white">決定 ›</button>
        </div>
      </div>
    </div>
  );
}

function Field({ label, value, onChange }: { label: string; value: number | null; onChange: (v: number | null) => void }) {
  return (
    <label className="block text-[12px] font-bold">{label}
      <input
        inputMode="numeric"
        value={value == null ? "" : value.toLocaleString("ja-JP")}
        onChange={(e) => onChange(parseYen(e.target.value))}
        className="mt-1 w-full rounded border border-slate-400 px-2 py-1.5 text-right text-base font-black tabular-nums"
      />
    </label>
  );
}

function OptionsModal({ selected, planIncluded, allPlanIncluded, uq, onChange, onClose }: { selected: string[]; planIncluded: string[]; allPlanIncluded: string[]; uq: boolean; onChange: (ids: string[], removedIncluded: string[]) => void; onClose: () => void }) {
  // 実機と同じく「決定」で反映、「キャンセル」で破棄する。プランに含むオプションも最初からチェック済みで出て、外せる
  const idOf = (name: string) => OPTIONS.find((o) => o.name === name)?.id;
  const planIds = allPlanIncluded.map(idOf).filter((x): x is string => !!x);
  const [draft, setDraft] = useState<string[]>([...selected, ...planIncluded.map(idOf).filter((x): x is string => !!x)]);
  const [category, setCategory] = useState<OptionKind | "all">("all");
  const [word, setWord] = useState("");
  const [q, setQ] = useState("");
  // UQのプランのときは、UQで選べるオプションと、そのプランに含まれるオプションだけを出す
  const uqIds = [...UQ_OPTION_IDS, ...planIds];
  const list = OPTIONS.filter(
    (o) => (uq ? uqIds.includes(o.id) : !o.uqOnly) && (category === "all" || (o.kind ?? "monthly") === category) && o.name.toLowerCase().includes(q.trim().toLowerCase()),
  );
  const toggle = (id: string) => setDraft((d) => (d.includes(id) ? d.filter((x) => x !== id) : [...d, id]));
  return (
    <Modal title="オプション変更" onClose={onClose} onOk={() => {
        const removed = allPlanIncluded.filter((n) => { const id = idOf(n); return id != null && !draft.includes(id); });
        onChange(draft.filter((id) => !planIds.includes(id)), removed);
        onClose();
      }}
      wide
    >
      <div className="grid grid-cols-[minmax(0,1fr)] gap-3 md:grid-cols-2">
        <div>
          <p className="text-[13px] font-black">カテゴリ検索</p>
          <select value={category} onChange={(e) => setCategory(e.target.value as OptionKind | "all")} className="mt-1 w-full rounded border border-slate-400 bg-white px-2 py-2 text-sm">
            <option value="all">ー選択してくださいー</option>
            {(Object.keys(OPTION_KIND_LABEL) as OptionKind[]).map((k) => <option key={k} value={k}>{OPTION_KIND_LABEL[k]}</option>)}
          </select>
        </div>
        <div>
          <div className="flex items-center justify-between">
            <p className="text-[13px] font-black">フリーワード検索</p>
            <button type="button" onClick={() => { setWord(""); setQ(""); setCategory("all"); }} className="rounded bg-slate-200 px-2 py-0.5 text-[11px] font-bold text-slate-500">検索リセット</button>
          </div>
          <div className="mt-1 flex items-center gap-2">
            <span className="shrink-0 text-[11px] font-bold">オプション名</span>
            <input value={word} onChange={(e) => setWord(e.target.value)} className="min-w-0 flex-1 rounded border border-slate-400 px-2 py-1.5 text-sm" />
            <button type="button" onClick={() => setQ(word)} className="shrink-0 rounded bg-slate-200 px-2 py-1.5 text-[11px] font-bold text-slate-600">🔍 検索する</button>
          </div>
        </div>
      </div>
      <div className="flex flex-col max-h-[46vh] gap-2 overflow-y-auto pr-1 md:grid md:grid-cols-3 [&>*]:shrink-0">
        {list.map((o) => {
          const on = draft.includes(o.id);
          const price = o.kind === "once" ? `${yen(o.once ?? 0)}(1回払い)` : o.kind === "included" && o.name.includes("Starlink Direct ※") ? "" : yen(o.monthly);
          return (
            <button key={o.id} type="button" onClick={() => toggle(o.id)} className={`relative flex min-h-[64px] flex-col items-center justify-center rounded-md border px-2 py-2 pl-8 text-center text-[11px] leading-tight ${on ? "border-emerald-500 bg-emerald-50" : "border-slate-400 bg-slate-100"}`}>
              <span className={`absolute left-2 top-2 flex h-5 w-5 items-center justify-center rounded border-2 text-[11px] font-black ${on ? "border-emerald-600 bg-emerald-600 text-white" : "border-slate-500 bg-white"}`}>{on ? "✓" : ""}</span>
              <span className="font-bold">{o.name}</span>
              {o.note && <span className="mt-0.5 text-[10px] font-normal text-slate-600">{o.note}</span>}
              {price && <span className="mt-0.5 font-bold tabular-nums">{price}</span>}
            </button>
          );
        })}
        {list.length === 0 && <p className="text-[12px] text-slate-500">該当するオプションがありません。</p>}
      </div>
      <p className="text-[10px] text-slate-500">※見積りは作成時の情報です。料金や提供条件は変更の可能性があります。※税込価格です。※店頭サポート(1回払い)は表示のみで、訓練版では月々の合計に入りません。</p>
    </Modal>
  );
}

function CampaignModal({ mode, planId, selected, onChange, onClose }: { mode: string; planId: string | null; selected: string[]; onChange: (ids: string[]) => void; onClose: () => void }) {
  const [tab, setTab] = useState<CampaignTab>("CP(端末値引き)");
  const [word, setWord] = useState("");
  const [applied, setApplied] = useState("");
  const tags: Record<CampaignTab, string> = {
    "CP(端末値引き)": "端末",
    "CP(下取り)": "下取り",
    "CP(料金値引き)": "料金",
    "CP(au PAY 残高還元 ポイント還元)": "ポイント",
    "クーポン": "クーポン",
    "au マネ活特典": "マネ活",
  };
  const q = applied.trim().toLowerCase();
  const items = CAMPAIGNS.filter((c) => c.tab === tab && campaignApplies(c, mode, planId) && (q === "" || `${c.title} ${c.detail}`.toLowerCase().includes(q)));
  const toggle = (id: string) => onChange(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id]);
  return (
    <div className="fixed inset-0 z-40 overflow-y-auto bg-black/45 p-3 pt-14" onClick={onClose}>
      <div className="mx-auto w-full max-w-[1480px] rounded-2xl bg-gradient-to-b from-white to-slate-100 px-3 pb-5 pt-4 shadow-2xl md:rounded-[28px] md:px-10 md:pb-10 md:pt-8" onClick={(e) => e.stopPropagation()}>
        <h3 className="text-[30px] font-bold">キャンペーン関連</h3>
        <div className="mt-4 flex flex-wrap items-end justify-between gap-3 md:mt-6">
          <div>
            <p className="text-[22px] font-bold">フリーワード検索</p>
            <div className="mt-3 flex flex-wrap items-center gap-3 md:gap-5">
              <input value={word} onChange={(e) => setWord(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") setApplied(word); }} className="h-[58px] w-full min-w-0 rounded-md md:w-[300px] border border-slate-400 bg-white px-3 text-[20px]" />
              <button type="button" onClick={() => setApplied(word)} className="flex h-[52px] items-center gap-3 rounded-md bg-slate-200 px-6 text-[20px] text-slate-500"><Search size={22} />検索する</button>
            </div>
          </div>
          <button type="button" onClick={() => { setWord(""); setApplied(""); }} className="mb-2 rounded-md bg-slate-100 px-6 py-3 text-[20px] text-slate-400">検索リセット</button>
        </div>
        <div className="mt-6 flex gap-3 border-b-[3px] border-[#e4572e]">
          {CAMPAIGN_TABS.filter((t) => t !== "au マネ活特典" || isManePlan(planId)).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`flex min-h-[72px] min-w-0 flex-1 items-center justify-center rounded-t-md px-2 text-center text-[18px] font-normal leading-tight ${tab === t ? "-mb-[3px] border-[3px] border-b-0 border-[#e4572e] bg-white text-[#e4572e]" : "bg-slate-300 text-slate-800"}`}
            >
              <span>{t.replace("(", "\n(").split("\n").map((l, i) => <span key={i} className="block">{l}</span>)}</span>
            </button>
          ))}
        </div>
        <div className="mt-4 flex flex-col max-h-[52vh] gap-5 overflow-y-auto p-1 md:grid md:grid-cols-3 [&>*]:shrink-0">
          {items.map((c) => {
            const on = selected.includes(c.id);
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => toggle(c.id)}
                className={`relative flex min-h-[170px] w-full items-center rounded-md border-2 bg-white px-5 pb-4 pt-9 text-center text-[19px] font-normal leading-snug ${on ? "border-[#8cc79a] bg-[#d9f1dc]" : "border-[#2f6fb5]"}`}
              >
                <span className="absolute left-0 top-0 bg-[#2f6fb5] px-2 text-[14px] text-white">{tags[tab]}</span>
                <span className={`flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded border-2 text-[22px] font-black ${on ? "border-[#3d6b1f] bg-[#3d6b1f] text-white" : "border-slate-400 bg-white"}`}>{on ? "✓" : ""}</span>
                <span className="min-w-0 flex-1 px-3">{c.title}<span className="block text-slate-700">{c.detail}</span></span>
              </button>
            );
          })}
          {items.length === 0 && <p className="col-span-3 py-6 text-[18px] text-slate-500">{q ? "該当するキャンペーンはありません。" : "このタブの内容は訓練版では未登録です。"}</p>}
        </div>
        {tab !== "au マネ活特典" && tab !== "CP(端末値引き)" && <p className="mt-2 text-[14px] text-amber-700">※このタブは選択しても金額には反映されません(訓練版では未対応)。</p>}
        <div className="mt-6 flex gap-3 border-t border-slate-300 pt-5 md:flex-wrap md:justify-center md:gap-10 md:pt-8">
          <button type="button" onClick={onClose} className="flex h-14 min-w-0 flex-1 items-center justify-center gap-3 rounded-md md:h-[78px] md:w-[340px] md:flex-none md:gap-6 bg-[#0b5fc4] text-[20px] font-bold text-white shadow md:text-[26px]"><span>‹</span>キャンセル</button>
          <button type="button" onClick={onClose} className="flex h-14 min-w-0 flex-1 items-center justify-center gap-3 rounded-md md:h-[78px] md:w-[340px] md:flex-none md:gap-6 bg-[#e4572e] text-[20px] font-bold text-white shadow md:text-[26px]"><span>›</span>決定</button>
        </div>
      </div>
    </div>
  );
}


/* ------------------------------------------------------------------ +1collection 商品選択 */
type CatalogItem = CollectionItem & { tags: string[]; cat: string; code: string; jan: string };
type SearchBy = "name" | "code" | "jan";
const SEARCH_BY: { id: SearchBy; label: string }[] = [{ id: "jan", label: "JANコード" }, { id: "code", label: "商品コード" }, { id: "name", label: "商品名" }];
const PAGE = 60;

function CollectionModal({ deviceName, selected, onChange, onClose }: { deviceName: string; selected: CollectionItem[]; onChange: (items: CollectionItem[]) => void; onClose: () => void }) {
  // 商品一覧(約2,900件)は大きいので、この画面を開いたときに読み込む
  const [catalog, setCatalog] = useState<CatalogItem[] | null>(null);
  useEffect(() => {
    let alive = true;
    import("@/lib/au-collection-data.json").then((m) => {
      const rows = m.default as [string, number, string, string][];
      if (alive) setCatalog(rows.map(([name, price, code, jan], id) => ({ id, name, price, code, jan, tags: collectionTags(name), cat: categoryOf(name) })));
    });
    return () => { alive = false; };
  }, []);

  const [draft, setDraft] = useState<CollectionItem[]>(selected);
  const [by, setBy] = useState<SearchBy>("name");
  const [word, setWord] = useState("");
  const [applied, setApplied] = useState("");
  const [appliedBy, setAppliedBy] = useState<SearchBy>("name");
  const doSearch = () => { setApplied(word); setAppliedBy(by); setShown(PAGE); };
  const [cat, setCat] = useState("");
  // 選んでいる機種の商品から始める(機種が決まっていればメーカー・機種を最初から絞る)
  const first = useMemo(() => collectionTags(deviceName)[0] ?? "", [deviceName]);
  const [maker, setMaker] = useState<string>(first ? (makerOfTag(first) ?? "") : "");
  const [model, setModel] = useState<string>(first);
  const [shown, setShown] = useState(PAGE);

  const tagsAll = useMemo(() => {
    const m = new Map<string, number>();
    for (const c of catalog ?? []) for (const t of c.tags) m.set(t, (m.get(t) ?? 0) + 1);
    // 機種名の並びは、ファミリー順→新しい世代が上
    return [...m.keys()].sort((a, b) => TAG_FAMILIES.indexOf(familyOf(a) as never) - TAG_FAMILIES.indexOf(familyOf(b) as never) || b.localeCompare(a, "ja", { numeric: true }));
  }, [catalog]);
  const makers = useMemo(() => COLLECTION_MAKERS.filter((mk) => tagsAll.some((t) => makerOfTag(t) === mk)), [tagsAll]);
  const models = useMemo(() => tagsAll.filter((t) => !maker || makerOfTag(t) === maker), [tagsAll, maker]);

  const q = applied.trim().toLowerCase();
  const items = useMemo(
    () =>
      (catalog ?? []).filter((c) => {
        if (cat && c.cat !== cat) return false;
        if (model === "__none") { if (c.tags.length > 0) return false; }
        else if (model) { if (!c.tags.includes(model)) return false; }
        else if (maker && !c.tags.some((t) => makerOfTag(t) === maker)) return false;
        return q === "" || (appliedBy === "name" ? c.name : appliedBy === "code" ? c.code : c.jan).toLowerCase().includes(q);
      }),
    [catalog, cat, model, maker, q, appliedBy],
  );
  const full = draft.length >= COLLECTION_MAX;
  const toggle = (c: CatalogItem) =>
    setDraft((d) => (d.some((x) => x.id === c.id) ? d.filter((x) => x.id !== c.id) : d.length >= COLLECTION_MAX ? d : [...d, { id: c.id, name: c.name, price: c.price }]));
  const reset = () => { setWord(""); setApplied(""); setBy("name"); setAppliedBy("name"); setCat(""); setMaker(""); setModel(""); setShown(PAGE); };
  const selCls = "h-[52px] min-w-0 flex-1 rounded-md md:flex-none border border-slate-400 bg-white px-3 text-[19px] font-normal";

  return (
    <div className="fixed inset-0 z-40 overflow-y-auto bg-black/45 p-3 pt-14" onClick={onClose}>
      <div className="mx-auto w-full max-w-[1480px] rounded-2xl bg-gradient-to-b from-white to-slate-100 px-3 pb-5 pt-4 shadow-2xl md:rounded-[28px] md:px-10 md:pb-10 md:pt-8" onClick={(e) => e.stopPropagation()}>
        <div className="flex flex-wrap items-baseline gap-x-8">
          <h3 className="text-[30px] font-bold">au +1collection 商品選択</h3>
          <p className="text-[19px] font-normal">選択商品数 <span className="font-bold">{draft.length}</span> 個(最大{COLLECTION_MAX}個まで選択可)</p>
        </div>

        <p className="mt-6 text-[22px] font-bold">フリーワード検索</p>
        <div className="mt-3 flex gap-3 text-[19px] font-normal">
          {SEARCH_BY.map((t) => (
            <button key={t.id} type="button" onClick={() => setBy(t.id)} className={`min-w-0 whitespace-nowrap rounded-md border-2 px-2 py-2 text-[16px] md:px-6 md:text-[inherit] ${by === t.id ? "border-[#2f6fb5] bg-[#e6f0fb] font-bold text-[#0b5fc4]" : "border-slate-300 bg-white text-slate-500"}`}>{t.label}</button>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-3 md:gap-5">
          <input value={word} onChange={(e) => setWord(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") doSearch(); }} placeholder={by === "jan" ? "JANコード" : by === "code" ? "商品コード" : "商品名"} className="h-[58px] w-full min-w-0 rounded-md md:w-[360px] border border-slate-400 bg-white px-3 text-[20px] font-normal" />
          <button type="button" onClick={doSearch} className="flex h-[52px] items-center gap-3 rounded-md bg-slate-200 px-6 text-[20px] text-slate-600"><Search size={22} />検索する</button>
          <button type="button" onClick={reset} className="ml-auto rounded-md bg-slate-100 px-6 py-3 text-[20px] text-slate-500">検索リセット</button>
        </div>

        <p className="mt-6 text-[22px] font-bold">カテゴリ検索</p>
        <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-3 text-[20px] font-normal">
          <label className="flex w-full items-center gap-3 md:w-auto">カテゴリ
            <select value={cat} onChange={(e) => { setCat(e.target.value); setShown(PAGE); }} className={selCls}>
              <option value="">-選択してください-</option>
              {COLLECTION_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </label>
          <label className="flex w-full items-center gap-3 md:w-auto">メーカー
            <select value={maker} onChange={(e) => { setMaker(e.target.value); setModel(""); setShown(PAGE); }} className={selCls}>
              <option value="">-全て-</option>
              {makers.map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
          </label>
          <label className="flex w-full items-center gap-3 md:w-auto">機種
            <select value={model} onChange={(e) => { setModel(e.target.value); setShown(PAGE); }} className={`${selCls} min-w-0 md:min-w-[300px]`}>
              <option value="">-全て-</option>
              <option value="__none">端末なし・機種を問わない商品</option>
              {models.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </label>
        </div>

        <p className="mt-5 text-[17px] font-normal text-slate-600">{catalog ? `${items.length.toLocaleString("ja-JP")}件` : "商品一覧を読み込み中…"}</p>
        <div className="mt-2 flex flex-col max-h-[46vh] gap-4 overflow-y-auto p-1 md:grid md:grid-cols-3 [&>*]:shrink-0">
          {items.slice(0, shown).map((c) => {
            const on = draft.some((x) => x.id === c.id);
            const blocked = !on && full;
            return (
              <button key={c.id} type="button" disabled={blocked} onClick={() => toggle(c)} className={`flex min-h-[112px] w-full items-center gap-4 rounded-md border-2 px-4 py-3 text-left text-[18px] font-normal leading-snug ${on ? "border-[#8cc79a] bg-[#d9f1dc]" : "border-[#2f6fb5] bg-white"} ${blocked ? "opacity-40" : ""}`}>
                <span className={`flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded border-2 text-[22px] font-black ${on ? "border-[#3d6b1f] bg-[#3d6b1f] text-white" : "border-slate-400 bg-white"}`}>{on ? "✓" : ""}</span>
                <span className="min-w-0 flex-1">{c.name}<span className="mt-1 block font-bold tabular-nums">{c.price.toLocaleString("ja-JP")}円(税込)</span><span className="mt-0.5 block text-[13px] text-slate-500">商品コード {c.code}{c.jan ? ` / JAN ${c.jan}` : ""}</span></span>
              </button>
            );
          })}
          {catalog && items.length === 0 && <p className="col-span-3 py-6 text-[18px] font-normal text-slate-500">該当する商品はありません。</p>}
          {items.length > shown && (
            <button type="button" onClick={() => setShown((n) => n + PAGE)} className="col-span-3 rounded-md bg-slate-200 py-3 text-[19px] font-normal text-slate-700">さらに表示する(残り{(items.length - shown).toLocaleString("ja-JP")}件)</button>
          )}
        </div>
        {full && <p className="mt-2 text-[15px] font-normal text-amber-700">最大{COLLECTION_MAX}個まで選べます。ほかの商品を選ぶには、選択済みの商品を外してください。</p>}
        <p className="mt-2 text-[13px] font-normal text-slate-500">※カテゴリ・メーカー・機種は、商品名の言葉から振り分けています。実機の分類とは一部異なることがあります。</p>

        <div className="mt-6 flex gap-3 border-t border-slate-300 pt-5 md:flex-wrap md:justify-center md:gap-10 md:pt-8">
          <button type="button" onClick={onClose} className="flex h-14 min-w-0 flex-1 items-center justify-center gap-3 rounded-md md:h-[78px] md:w-[340px] md:flex-none md:gap-6 bg-[#0b5fc4] text-[20px] font-bold text-white shadow md:text-[26px]"><span>‹</span>キャンセル</button>
          <button type="button" onClick={() => { onChange(draft); onClose(); }} className="flex h-14 min-w-0 flex-1 items-center justify-center gap-3 rounded-md md:h-[78px] md:w-[340px] md:flex-none md:gap-6 bg-[#e4572e] text-[20px] font-bold text-white shadow md:text-[26px]"><span>›</span>決定</button>
        </div>
      </div>
    </div>
  );
}
