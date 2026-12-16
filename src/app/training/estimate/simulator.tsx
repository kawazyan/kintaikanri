"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { BarChart3, X, ChevronDown, ChevronLeft, ClipboardPlus, Copy, CloudDownload, CloudUpload, FileText, Grip, HelpCircle, Link2, ListChecks, Pencil, RotateCcw, Smartphone, SquareDashed } from "lucide-react";
import {
  CALL_OPTIONS,
  CAMPAIGNS,
  CAMPAIGN_TABS,
  brandOfMode,
  devicesFor,
  findDevice,
  DEVICE_MODES,
  discountsFor,
  OPTIONS,
  OPTION_KIND_LABEL,
  type OptionKind,
  PAYMENT_COUNTS,
  PAYMENT_PROGRAMS,
  PLANS,
  SUPPORTED_MODE,
  isNewContractMode,
  isSupportedMode,
  type CampaignTab,
  type PaymentProgram,
} from "@/lib/au-estimate-data";
import { calcEstimate, newEstimateInput, yen, type EstimateInput } from "@/lib/au-estimate-calc";

const SLOT_COUNT = 5;
type Slot = { mode: string; input: EstimateInput };
/** 最終回支払金額は機種と契約区分(機変/MNP・新規・番号移行)で違うので、公式の表から出す。無ければ手入力 */
function effInput(s: Slot): EstimateInput {
  if (!isSupportedMode(s.mode)) return s.input;
  const d = findDevice(s.mode, s.input.deviceName);
  const own = isNewContractMode(s.mode) ? d?.finalNew : d?.finalChange;
  const auto = d && own != null && d.price != null && d.price === s.input.price ? own : null;
  return { ...s.input, needResidual: true, residual: s.input.residual ?? auto };
}
const freshSlot = (): Slot => ({ mode: SUPPORTED_MODE, input: newEstimateInput() });

const parseYen = (s: string): number | null => {
  const d = s.replace(/[^\d]/g, "");
  return d === "" ? null : Number(d);
};

type ModalKind = null | "discount" | "payment" | "plan" | "options" | "campaign";

export function EstimateSimulator() {
  const [slots, setSlots] = useState<Slot[]>(() => Array.from({ length: SLOT_COUNT }, freshSlot));
  const [active, setActive] = useState(0);
  const [modal, setModal] = useState<ModalKind>(null);
  const [notice, setNotice] = useState("");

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
        if (brandOfMode(mode) === brandOfMode(s.mode)) return { ...s, mode, input: { ...s.input, residual: null } };
        return { mode, input: newEstimateInput() };
      }),
    );

  const plan = PLANS.find((p) => p.id === input.planId);
  const device = result.device;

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
    <main className="min-h-screen bg-[#e9edf0] pb-10 text-slate-800">
      {/* 訓練用であることの表示(常に出す) */}
      <div className="sticky top-0 z-30 flex items-center gap-2 bg-slate-900 px-3 py-2 text-[12px] font-bold text-white">
        <Link href="/menu" className="flex items-center gap-1 rounded-md bg-white/10 px-2 py-1"><ChevronLeft size={14} />戻る</Link>
        <span className="rounded bg-amber-400 px-1.5 py-0.5 text-[10px] font-black text-slate-900">訓練用</span>
        <span className="truncate">実際のシステムではありません。入力内容は保存されません。</span>
      </div>

      <div className="mx-auto max-w-[1180px] px-3 pt-3">
        {/* タイトル行(実機どおり:左にタイトル、右に5つのボタン) */}
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="mr-auto text-2xl font-black tracking-tight">お支払い目安額</h1>
          <ToolBtn icon={Link2} label="回線紐づけ" disabled />
          <ToolBtn icon={FileText} label="お支払い目安額(固定)" disabled />
          <ToolBtn icon={ListChecks} label="サマリ表示" disabled badge={1} />
          <ToolBtn icon={ClipboardPlus} label="補助帳票" disabled badge={1} />
          <ToolBtn icon={Pencil} label="お申し込み" disabled />
        </div>
        {notice && <p className="mt-1 text-right text-[11px] font-bold text-emerald-700">{notice}</p>}

        {/* タブ行(5枠)+ 右側のコピー・アイコン群 */}
        <div className="mt-2 flex items-end gap-1 border-b-[3px] border-red-500 pb-0">
          <div className="grid flex-1 grid-cols-5 gap-1">
            {slots.map((s, i) => {
              const r = tabTotal(s);
              const on = i === active;
              return (
                <button
                  key={i}
                  type="button"
                  onClick={() => { setActive(i); setNotice(""); }}
                  className={`flex min-h-[52px] items-center gap-1.5 rounded-t-lg border-2 border-b-0 px-1.5 py-1.5 text-left ${on ? "border-red-500 bg-white" : "border-transparent bg-slate-300/70"}`}
                >
                  <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border-2 text-[11px] ${on ? "border-red-500 text-red-500" : "border-orange-300"}`}>{on ? "✓" : ""}</span>
                  <span className="min-w-0 flex-1 text-center text-[10px] font-bold leading-tight text-red-600">
                    {r ? <span className="block text-slate-600">{s.mode}</span> : null}
                    <span className="block text-[13px]">{r?.monthlyTotal != null ? yen(r.monthlyTotal) : "-円"}</span>
                  </span>
                </button>
              );
            })}
          </div>
          <div className="flex shrink-0 items-center gap-1 pb-1">
            <ToolBtn icon={Copy} label="コピー" onClick={copyToNext} />
            <IconBtn icon={CloudUpload} />
            <IconBtn icon={CloudDownload} />
            <IconBtn icon={Pencil} red />
            <IconBtn icon={BarChart3} />
            <IconBtn icon={HelpCircle} red />
            <IconBtn icon={RotateCcw} red onClick={reset} />
          </div>
        </div>

        <div className="grid gap-2 bg-white p-2 lg:grid-cols-[1.05fr_1fr_.95fr]">
          {/* ================= 左: 端末料金 ================= */}
          <section className="relative flex flex-col rounded-lg bg-[#cfe9f3] p-2">
            <span aria-hidden className="absolute -left-[15px] top-24 hidden rounded-l bg-slate-300 px-0.5 py-2 text-[9px] font-bold text-slate-600 [writing-mode:vertical-rl] lg:block">ご説明コンテンツ</span>
            <div className="flex items-center gap-2">
              <h2 className="shrink-0 text-sm font-black text-sky-900">端末料金</h2>
              <Select value={slot.mode} onChange={setMode} className="min-w-0 flex-1 text-[12px]">
                {DEVICE_MODES.map((m) => <option key={m} value={m}>{m}</option>)}
              </Select>
              <span className="flex shrink-0 items-center gap-1 rounded-md border border-slate-400 bg-slate-200 px-2 py-1.5 text-[11px] font-bold text-slate-500"><SquareDashed size={12} />機種比較</span>
            </div>

            {!supported ? (
              <p className="mt-4 rounded-lg bg-white/80 p-4 text-[12px] font-bold leading-relaxed text-slate-600">
                この区分は訓練版では未対応です。<br />「auスマホ・ケータイ」「UQスマホ」の機変・MNP・新規・番号移行を選ぶと練習できます。
              </p>
            ) : (
              <>
                <div className="mt-3 flex items-start gap-3">
                  <span className="flex h-14 w-12 shrink-0 items-center justify-center rounded bg-white/70 text-slate-500"><Smartphone size={30} /></span>
                  <div className="min-w-0 flex-1 space-y-1">
                    <Select value={input.deviceName} onChange={onDevice} className="w-full text-[13px]">
                      <option value="">ー選択してくださいー</option>
                      {devicesFor(slot.mode).map((d, i) =>
                        "header" in d ? <option key={i} disabled>{`――${d.header}――`}</option> : <option key={d.name} value={d.name}>{d.name}</option>,
                      )}
                    </Select>
                    <div className="flex items-center gap-2">
                      <span className="shrink-0 text-[11px] font-bold text-slate-600">販売価格</span><span className="flex h-8 w-8 shrink-0 items-center justify-center rounded border border-slate-300 bg-slate-100 text-slate-500"><Grip size={14} /></span>
                      <input
                        inputMode="numeric"
                        placeholder="-円"
                        value={input.price == null ? "" : input.price.toLocaleString("ja-JP")}
                        onChange={(e) => patch({ price: parseYen(e.target.value) })}
                        className="min-w-0 flex-1 rounded border border-slate-300 bg-white px-2 py-1 text-right text-[15px] font-black tabular-nums"
                      />
                      <span className="text-[12px] font-bold">円</span>
                    </div>
                    {(() => {
                      const d = findDevice(slot.mode, input.deviceName);
                      return d?.asOf && d.price === input.price ? <p className="text-[10px] font-bold text-slate-500">{d.src === "official" ? `公式価格表(${d.asOf})の金額です。` : `他サイト掲載の${d.asOf}の価格です(公式で再確認できていません)。`}実機と違う場合は直接入力してください。</p> : null;
                    })()}
                    {input.deviceName && !result.device && input.price != null && (
                      <p className="text-[10px] font-bold text-amber-700">この機種の「{slot.mode.replace("auスマホ・ケータイ ", "").replace("UQスマホ ", "").replace("※スマートウォッチ含", "")}」の最終回支払金額は未確認です。「分割支払金入力」で最終回支払金額を入力してください。</p>
                    )}
                    {input.deviceName && findDevice(slot.mode, input.deviceName)?.price == null && (
                      <p className="text-[10px] font-bold text-amber-700">この機種の価格は未登録です。実機の画面を見て販売価格を入力してください。</p>
                    )}
                  </div>
                </div>

                <Row label="割引内訳" action="割引内訳入力" onAction={() => setModal("discount")}>
                  <KV k="店頭値引き" v={yen(input.storeDiscount)} />
                  <KV k="ポイント値引き" v={yen(input.pointDiscount)} />
                </Row>

                <Row label="分割支払金" action="分割支払金入力" onAction={() => setModal("payment")} right={device ? yen(input.price ?? 0) : "-円"}>
                  <div className="flex justify-end gap-2 text-[13px] font-bold">
                    <span className="rounded border border-slate-400 bg-white px-3 py-1">{input.program === "スマトク+" ? "24回" : input.count === 0 ? "一括" : `${input.count}回`}</span>
                    <span className="rounded border border-slate-400 bg-white px-3 py-1">{input.program}</span>
                  </div>
                </Row>

                <div className="mt-2 text-right text-[12px] font-bold leading-relaxed text-slate-700">
                  {device ? (
                    <>
                      <p>初回 <b>{yen(device.firstPayment)}</b>　月々 <b>{yen(device.monthlyPayment)}</b></p>
                      {device.finalPayment > 0 && <p>最終回支払金額 <b>{yen(device.finalPayment)}</b>{device.extCount > 0 ? <>　延長回数 {device.extCount}回</> : null}</p>}
                      {device.extCount > 0 && <><p>延長後初回 {yen(device.extFirst)}　延長後月々 {yen(device.extMonthly)}</p></>}
                      {input.program === "スマトク+" && <p className="text-[11px]">※特典利用料最大2.2万円発生する可能性があります。</p>}
                    </>
                  ) : (
                    <p>初回 -円　月々 -円　最終回支払金額 -円　延長回数 -回</p>
                  )}
                </div>

                <div className="mt-2 flex items-end justify-between gap-2">
                  <div>
                    <p className="text-[12px] font-black text-sky-800">実質負担金</p>
                    <p className="text-[10px] text-slate-500">(ポイント値引き含む)</p>
                  </div>
                  <div className="text-right">
                    <p className="text-xl font-black tabular-nums">{device ? yen(device.netBurden) : "-円"}</p>
                    {device && device.saving > 0 && <p className="text-[12px] font-black text-orange-600">{yen(device.saving)} お得</p>}
                  </div>
                </div>

              </>
            )}

            {/* 青いフッター */}
            <div className="mt-auto grid grid-cols-2 gap-px overflow-hidden rounded-lg bg-sky-200 pt-px text-sky-900">
              <div className="bg-[#bfe4ea] p-2">
                <p className="text-[11px] font-black">店頭お支払い額</p>
                <p className="text-right text-xl font-black tabular-nums text-red-600">{device ? yen(device.storeNow) : "-円"}</p>
                <p className="text-right text-[10px]">(初回のみ {device ? yen(device.firstPayment) : "-円"}{device && device.finalPayment ? `/最終回 ${yen(device.finalPayment)}` : ""})</p>
              </div>
              <div className="bg-[#bfe4ea] p-2">
                <p className="text-[11px] font-black">{device && device.count > 1 ? `2〜${device.count - (device.finalPayment ? 1 : 0)}回のお支払い額` : "月々のお支払い額"}</p>
                <p className="text-right text-xl font-black tabular-nums text-red-600">{device ? yen(device.monthlyPayment) : "-円"}</p>
              </div>
            </div>
          </section>

          {/* ================= 中: 月々のご利用料金 ================= */}
          <section className="flex flex-col rounded-lg bg-[#f8dfe3] p-2">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-black text-rose-800">月々のご利用料金</h2>
              <span />
            </div>

            <div className="mt-2 space-y-2 rounded-md bg-[#fdf0f2] p-2 text-[12px]">
              <div className="flex items-center gap-2">
                <b className="w-24 shrink-0 text-rose-800">基本パック</b>
                <div className="flex min-h-9 flex-1 items-center justify-between rounded border border-slate-400 bg-white px-2 py-1.5 text-[13px] font-bold">{plan ? plan.name : ""}<ChevronDown size={15} /></div>
              </div>
              <div className="flex items-center gap-2">
                <b className="w-24 shrink-0 text-rose-800">料金プラン</b>
                <button type="button" onClick={() => setModal("plan")} className="flex min-h-9 flex-1 items-center justify-between gap-2 rounded border border-slate-400 bg-white px-2 py-1.5 text-left font-bold">
                  <span className="min-w-0">{plan ? `${plan.name}${input.callOption !== "オプション無し" ? `/${input.callOption}` : ""}` : <span className="text-slate-400">料金プランを選択</span>}</span>
                  <ChevronDown size={15} className="shrink-0" />
                </button>
              </div>
              <div className="flex items-center gap-2">
                <b className="w-24 shrink-0 leading-tight text-rose-800">インターネット接続サービス</b>
                <div className="min-h-9 flex-1 rounded border border-slate-400 bg-slate-200 px-2 py-1.5 font-bold">{plan && plan.brand === "au" ? "5G NET (料金プランに含む)" : ""}</div>
              </div>

              <Select value="有" onChange={() => {}} className="w-full text-[13px]">
                <option value="有">au PAY カード有</option>
                <option value="無">au PAY カード無</option>
              </Select>

              <div className="pt-1">
                <div className="flex items-center justify-between">
                  <b className="text-rose-800">オプションサービス</b>
                  <button type="button" onClick={() => setModal("options")} className="rounded-md bg-slate-200 px-2 py-1 text-[11px] font-bold text-slate-700 active:bg-slate-300">オプション変更</button>
                </div>
                <ul className="mt-1 min-h-[88px] space-y-1.5 divide-y divide-dotted divide-slate-300">
                  {(plan?.includedOptions ?? []).filter((n) => !input.removedIncluded.includes(n)).map((n) => <OptionChip key={n} name={n} price="0円" />)}
                  {OPTIONS.filter((o) => input.optionIds.includes(o.id) && !(plan?.includedOptions ?? []).includes(o.name)).map((o) => (
                    <OptionChip key={o.id} name={o.name} price={o.kind === "once" ? `${yen(o.once ?? 0)}(1回)` : yen(o.monthly)} />
                  ))}
                </ul>
              </div>

              <div>
                <b className="text-rose-800">割引サービス</b>
                <div className="mt-1 flex flex-1 flex-col gap-1">
                  {discountsFor(plan).length === 0 && <p className="rounded border border-slate-300 bg-white/70 px-2 py-1.5 text-slate-400">このプランで選べる割引はありません</p>}
                  {discountsFor(plan).map((d) => {
                    const on = input.discountIds.includes(d.id);
                    return (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => {
                          const rest = input.discountIds.filter((id) => id !== d.id && !(d.group && discountsFor(plan).find((x) => x.id === id)?.group === d.group));
                          patch({ discountIds: on ? rest : [...rest, d.id] });
                        }}
                        className={`flex items-center justify-between gap-2 rounded border px-2 py-1.5 text-left font-bold ${on ? "border-red-400 bg-white" : "border-slate-300 bg-white/70 text-slate-500"}`}
                      >
                        <span className="min-w-0">{d.name} <span className="tabular-nums">▲{d.monthly.toLocaleString("ja-JP")}円</span></span>
                        <span className={`shrink-0 rounded px-2 py-0.5 text-[11px] font-black text-white ${on ? "bg-red-500" : "bg-slate-400"}`}>{on ? "ON" : "OFF"}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="mt-auto pt-3">
              <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg bg-rose-200 text-rose-900">
                <div className="bg-[#f6d3d8] p-2">
                  <p className="text-[11px] font-black">契約事務手数料</p>
                  <p className="text-right text-[15px] font-black tabular-nums">{plan || device ? yen(result.contractFee).replace("円", "") : "-"}<span className="text-[11px]"> 円</span></p>
                  <p className="mt-1 text-[11px] font-black">翌月請求金額</p>
                  <p className="text-right text-[15px] font-black tabular-nums">{plan || device ? "0" : "-"}<span className="text-[11px]"> 円</span></p>
                </div>
                <div className="bg-[#f6d3d8] p-2">
                  <p className="text-[11px] font-black">月々のお支払い額</p>
                  <p className="text-right text-[11px] font-bold">小計 {result.usage.subtotal != null ? `${result.usage.subtotal.toLocaleString("ja-JP")}円` : "-円"}{result.usage.benefit > 0 ? ` ▲${result.usage.benefit.toLocaleString("ja-JP")}円 お得` : ""}</p>
                  <p className="text-right text-[11px] font-black">実質 <span className="text-xl text-red-600 tabular-nums">{result.usage.net != null ? result.usage.net.toLocaleString("ja-JP") : "-"}</span> 円</p>
                </div>
              </div>
            </div>
          </section>

          {/* ================= 右: キャンペーン / +1collection / 合計 ================= */}
          <section className="flex flex-col gap-2">
            <div className="flex min-h-[180px] flex-1 flex-col rounded-lg bg-[#e6f0c9] p-2">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-black text-lime-900">キャンペーン関連</h2>
                <button type="button" onClick={() => setModal("campaign")} className="rounded-md bg-slate-200 px-2 py-1 text-[11px] font-bold text-slate-700 active:bg-slate-300">追加/変更</button>
              </div>
              <ul className="mt-2 space-y-2 rounded-md bg-[#f3f8e4] p-2">
                {CAMPAIGNS.filter((c) => input.campaignIds.includes(c.id)).map((c) => (
                  <li key={c.id} className="flex items-start gap-2 text-[12px] font-bold leading-tight">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded bg-emerald-600 text-[12px] text-white">✓</span>
                    <span>{c.title}<span className="block font-normal text-slate-600">{c.detail}</span></span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="rounded-lg bg-[#fbf3c9] p-2">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-black text-amber-900">au +1collection</h2>
                <span className="rounded-md border border-slate-400 bg-slate-200 px-2 py-1 text-[11px] font-bold text-slate-500">追加/変更</span>
              </div>
              <div className="mt-2 min-h-[110px] rounded-md bg-white/70 p-2 text-[11px] text-slate-500">訓練版では未対応です。</div>
              <Select value="" onChange={() => {}} className="mt-2 w-20 text-[12px]"><option value="" /></Select>
              <div className="mt-2 flex items-center justify-between text-[11px] font-bold"><span>月々のお支払い額</span><span className="text-lg font-black text-red-600">-円</span></div>
              <p className="text-right text-[10px] text-slate-500">(初回のみ-円)</p>
            </div>
            <div className="rounded-lg bg-[#f6d9d9] p-2">
              <p className="text-[11px] font-black text-orange-800">月々のお支払い目安額</p>
              <p className="text-right text-[11px] font-bold text-slate-600">(初回のみ {device ? yen(device.firstPayment + 0) : "-円"})</p>
              <p className="mt-1 text-right">
                <span className="text-[11px] font-black text-red-600">実質 </span>
                <span className="text-3xl font-black tabular-nums text-red-600">{result.monthlyTotal != null ? result.monthlyTotal.toLocaleString("ja-JP") : "-"}</span>
                <span className="text-[11px] font-black text-red-600"> 円〜</span>
              </p>
              <p className="mt-1 text-[10px] text-slate-500">Pontaポイント還元 -Pt</p>
            </div>
            <button type="button" disabled className="mt-auto flex items-center gap-1.5 rounded-md bg-red-600 px-3 py-2.5 text-left text-[13px] font-black text-white"><SquareDashed size={13} />ポイントシミュレーターに連携</button>
          </section>
        </div>

        <p className="mt-2 text-[10px] leading-relaxed text-slate-500">
          ※見積りは作成時の情報です。料金や提供条件は変更の可能性があります。※税込価格です。※訓練用の画面です。実際の見積りは店頭端末で作成してください。
        </p>
      </div>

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

      {modal === "plan" && (
        <Modal title="料金プラン" onClose={() => setModal(null)} wide>
          <div className="grid gap-3 md:grid-cols-[1.4fr_1fr]">
            <div>
              <p className="mb-1 text-[12px] font-black">プラン</p>
              <div className="max-h-[48vh] space-y-1 overflow-y-auto pr-1">
                {PLANS.filter((p) => p.brand === brandOfMode(slot.mode)).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => patch({ planId: p.id, planPriceManual: null, removedIncluded: [], discountIds: input.discountIds.filter((id) => discountsFor(p).some((d) => d.id === id)) })}
                    className={`flex w-full items-center gap-2 rounded border px-2 py-2 text-left text-[12px] font-bold ${input.planId === p.id ? "border-emerald-500 bg-emerald-50" : "border-slate-300 bg-white"}`}
                  >
                    <span className={`h-4 w-4 shrink-0 rounded-full border-2 ${input.planId === p.id ? "border-emerald-600 bg-emerald-600 shadow-[inset_0_0_0_2px_#fff]" : "border-slate-400"}`} />
                    {p.name}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <p className="mb-1 text-[12px] font-black">通話オプション(au)</p>
              <div className="space-y-1">
                {CALL_OPTIONS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => patch({ callOption: c })}
                    className={`flex w-full items-center gap-2 rounded border px-2 py-2 text-left text-[12px] font-bold ${input.callOption === c ? "border-emerald-500 bg-emerald-50" : "border-slate-300 bg-white"}`}
                  >
                    <span className={`h-4 w-4 shrink-0 rounded-full border-2 ${input.callOption === c ? "border-emerald-600 bg-emerald-600 shadow-[inset_0_0_0_2px_#fff]" : "border-slate-400"}`} />
                    {c}
                  </button>
                ))}
              </div>
              {plan && (
                <div className="mt-3 rounded-lg bg-slate-100 p-2 text-[12px]">
                  <p className="font-black">{plan.name}{input.callOption !== "オプション無し" ? `/${input.callOption}` : ""}</p>
                  {plan.price[input.callOption] != null ? (
                    <p className="mt-1 text-lg font-black tabular-nums">{yen(plan.price[input.callOption]!)}</p>
                  ) : (
                    <div className="mt-1">
                      <p className="text-[10px] font-bold text-amber-700">この組み合わせの月額は未登録です。実機の画面を見て入力してください。</p>
                      <Field label="月額(円)" value={input.planPriceManual} onChange={(v) => patch({ planPriceManual: v })} />
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </Modal>
      )}

      {modal === "options" && (
        <OptionsModal
          selected={input.optionIds}
          planIncluded={(plan?.includedOptions ?? []).filter((n) => !input.removedIncluded.includes(n))}
          allPlanIncluded={plan?.includedOptions ?? []}
          onChange={(ids, removed) => patch({ optionIds: ids, removedIncluded: removed })}
          onClose={() => setModal(null)}
        />
      )}

      {modal === "campaign" && (
        <CampaignModal selected={input.campaignIds} onChange={(ids) => patch({ campaignIds: ids })} onClose={() => setModal(null)} />
      )}
    </main>
  );
}

/* ------------------------------------------------------------------ 部品 */

function ToolBtn({ icon: Icon, label, onClick, disabled, badge }: { icon: typeof Copy; label: string; onClick?: () => void; disabled?: boolean; badge?: number }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="flex items-center gap-1 rounded-lg border border-slate-300 bg-slate-100 px-2.5 py-1.5 text-[11px] font-bold text-slate-700 shadow-sm enabled:active:bg-slate-300 disabled:text-slate-400"
    >
      <Icon size={13} />{label}
      {badge ? <span className="flex h-4 w-4 items-center justify-center rounded-full bg-red-600 text-[9px] font-black text-white">{badge}</span> : null}
    </button>
  );
}

function IconBtn({ icon: Icon, red, onClick }: { icon: typeof Copy; red?: boolean; onClick?: () => void }) {
  return (
    <button type="button" onClick={onClick} disabled={!onClick} className={`flex h-9 w-9 items-center justify-center rounded-lg border border-slate-300 bg-slate-100 shadow-sm enabled:active:bg-slate-300 ${red ? "text-red-500" : "text-slate-600"}`}>
      <Icon size={17} />
    </button>
  );
}

function Select({ value, onChange, children, className = "" }: { value: string; onChange: (v: string) => void; children: React.ReactNode; className?: string }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} className={`rounded border border-slate-400 bg-white px-2 py-1.5 font-bold text-slate-800 ${className}`}>
      {children}
    </select>
  );
}

function Row({ label, action, onAction, children, right }: { label: string; action: string; onAction: () => void; children: React.ReactNode; right?: string }) {
  return (
    <div className="mt-3 border-t border-sky-300/60 pt-2">
      <div className="flex items-center justify-between">
        <b className="text-[13px] text-sky-900">{label}</b>
        {right ? <b className="text-lg tabular-nums">{right}</b> : null}
      </div>
      <div className="mt-1 flex items-start justify-between gap-2">
        <button type="button" onClick={onAction} className="flex shrink-0 items-center gap-1 rounded-md border border-slate-400 bg-slate-100 px-2.5 py-2 text-[12px] font-bold text-slate-700 active:bg-slate-300"><SquareDashed size={12} className="text-red-500" />{action}</button>
        <div className="min-w-0 flex-1 space-y-0.5 text-right">{children}</div>
      </div>
    </div>
  );
}

const KV = ({ k, v }: { k: string; v: string }) => (
  <p className="flex justify-between text-[12px] font-bold text-slate-600"><span>{k}</span><span className="tabular-nums text-slate-900">{v}</span></p>
);

function OptionChip({ name, price }: { name: string; price: string }) {
  return (
    <li className="flex items-center gap-2 text-[11px] font-bold">
      <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded bg-emerald-600 text-[10px] text-white">✓</span>
      <span className="min-w-0 flex-1 leading-tight">{name}</span>
      <span className="shrink-0 tabular-nums text-slate-500">{price}</span>
    </li>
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

function OptionsModal({ selected, planIncluded, allPlanIncluded, onChange, onClose }: { selected: string[]; planIncluded: string[]; allPlanIncluded: string[]; onChange: (ids: string[], removedIncluded: string[]) => void; onClose: () => void }) {
  // 実機と同じく「決定」で反映、「キャンセル」で破棄する。プランに含むオプションも最初からチェック済みで出て、外せる
  const idOf = (name: string) => OPTIONS.find((o) => o.name === name)?.id;
  const planIds = allPlanIncluded.map(idOf).filter((x): x is string => !!x);
  const [draft, setDraft] = useState<string[]>([...selected, ...planIncluded.map(idOf).filter((x): x is string => !!x)]);
  const [category, setCategory] = useState<OptionKind | "all">("all");
  const [word, setWord] = useState("");
  const [q, setQ] = useState("");
  const list = OPTIONS.filter(
    (o) => (category === "all" || (o.kind ?? "monthly") === category) && o.name.toLowerCase().includes(q.trim().toLowerCase()),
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
      <div className="grid gap-3 md:grid-cols-2">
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
      <div className="grid max-h-[46vh] gap-2 overflow-y-auto pr-1 md:grid-cols-3">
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

function CampaignModal({ selected, onChange, onClose }: { selected: string[]; onChange: (ids: string[]) => void; onClose: () => void }) {
  const [tab, setTab] = useState<CampaignTab>("au マネ活特典");
  const items = CAMPAIGNS.filter((c) => c.tab === tab);
  const toggle = (id: string) => onChange(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id]);
  return (
    <Modal title="キャンペーン関連" onClose={onClose} wide>
      <div className="flex flex-wrap gap-1">
        {CAMPAIGN_TABS.map((t) => (
          <button key={t} type="button" onClick={() => setTab(t)} className={`rounded-t px-2 py-1.5 text-[11px] font-bold ${tab === t ? "border-t-2 border-red-500 bg-white text-red-600 shadow" : "bg-slate-200 text-slate-600"}`}>{t}</button>
        ))}
      </div>
      <div className="grid max-h-[46vh] gap-1.5 overflow-y-auto pr-1 md:grid-cols-2">
        {items.map((c) => {
          const on = selected.includes(c.id);
          return (
            <button key={c.id} type="button" onClick={() => toggle(c.id)} className={`flex items-start gap-2 rounded border px-2 py-2 text-left text-[12px] ${on ? "border-emerald-500 bg-emerald-50" : "border-red-300 bg-white"}`}>
              <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border-2 text-[11px] font-black ${on ? "border-emerald-600 bg-emerald-600 text-white" : "border-slate-400"}`}>{on ? "✓" : ""}</span>
              <span className="min-w-0 flex-1 font-bold leading-tight">{c.title}<span className="mt-0.5 block text-[11px] font-normal text-slate-600">{c.detail}</span></span>
            </button>
          );
        })}
        {items.length === 0 && <p className="text-[12px] text-slate-500">このタブの内容は訓練版では未登録です。</p>}
      </div>
      {tab !== "au マネ活特典" && tab !== "CP(端末値引き)" && <p className="text-[10px] text-amber-700">※このタブは選択しても金額には反映されません(訓練版では未対応)。</p>}
    </Modal>
  );
}
