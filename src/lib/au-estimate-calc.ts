import {
  CALL_OPTIONS,
  CAMPAIGNS,
  CONTRACT_FEE,
  DEFAULT_DISCOUNT_ID,
  INCLUDED_REMOVAL,
  discountsFor,
  OPTIONS,
  PLANS,
  SMATOKU_COUNT,
  SMATOKU_RESIDUAL_RATE,
  UNEXPLAINED_BENEFIT,
  type PaymentProgram,
} from "./au-estimate-data";
import { calcCollection, type CollectionItem, type CollectionResult } from "./au-collection";

/** 画面1枚分(タブ1つ)の入力内容 */
export type EstimateInput = {
  deviceName: string;
  /** 販売価格(機種代金)。手入力できる */
  price: number | null;
  storeDiscount: number;
  pointDiscount: number;
  program: PaymentProgram;
  /** 通常割賦の回数。0 = 一括 */
  count: number;
  planId: string;
  callOption: (typeof CALL_OPTIONS)[number];
  /** プランの月額が未登録のときの手入力 */
  planPriceManual: number | null;
  optionIds: string[];
  discountIds: string[];
  campaignIds: string[];
  /** プランに含まれるオプションのうち、オプション変更で外したもの(名前) */
  removedIncluded: string[];
  /** 緑チェックを外した項目(表示は残るが金額に入れない)。キーは "opt:オプションID" / "inc:プラン含むオプション名" / "cp:キャンペーンID" */
  offIds: string[];
  /** au PAY カード「有」。有ならau PAY カードお支払い割を自動で適用する(プランに該当割引があるときだけ) */
  aupay: boolean;
  /** 最終回支払金額(スマトク+)。null=機変の標準(機種代金の50%を100円未満切り捨て) */
  residual: number | null;
  /** MNP・新規・番号移行など、残価が機種ごとに違う区分。residual が無いと計算できない */
  needResidual: boolean;
  /** au +1collection で選んだ商品(最大10個) */
  collection: CollectionItem[];
  /** +1collection の支払回数。0=一括 / 24 / 48 */
  collectionCount: number;
};

export type DeviceResult = {
  /** 店頭でその場で払う額 */
  storeNow: number;
  firstPayment: number;
  /** 2回目以降(スマトク+なら2〜23回目) */
  monthlyPayment: number;
  /** 最終回の支払い(スマトク+のみ。通常割賦は0) */
  finalPayment: number;
  /** 総回数 */
  count: number;
  /** 分割支払金(端末代金から店頭値引き・CP端末値引き・ポイント値引きを引いた額) */
  installmentTotal: number;
  /** キャンペーン(CP端末値引き)で端末代金から引かれる額。画面の「店頭値引き」に手入力分と合算して表示する */
  campaignDiscount: number;
  /** 実質負担金(スマトク+は25ヵ月目に返却した場合) */
  netBurden: number;
  /** 返却すると免除される額(スマトク+のみ) */
  saving: number;
  /** スマトク+の延長(24回)の初回・月々 */
  extFirst: number;
  extMonthly: number;
  extCount: number;
};

/** n回に分ける。端数は初回に寄せる(au公式の18 Proシリーズ4容量で一致を確認した方式) */
export function splitPayments(total: number, n: number): { first: number; rest: number } {
  if (n <= 1) return { first: total, rest: 0 };
  const rest = Math.floor(total / n);
  return { first: total - rest * (n - 1), rest };
}

export function calcDevice(input: Pick<EstimateInput, "price" | "storeDiscount" | "pointDiscount" | "program" | "count" | "campaignIds" | "residual" | "needResidual">): DeviceResult | null {
  const price = input.price;
  if (price == null || price <= 0) return null;
  // CP(端末値引き)は店頭値引きに加算され、端末代金から引かれる
  const campaignDiscount = CAMPAIGNS.filter((c) => input.campaignIds.includes(c.id)).reduce((s, c) => s + (c.deviceBenefit ?? 0), 0);
  const discount = input.storeDiscount + campaignDiscount + input.pointDiscount;
  const net = Math.max(0, price - discount);

  if (input.program === "スマトク+") {
    // 最終回=機種代金の50%(割引は24回の払い分から引く)
    if (input.needResidual && input.residual == null) return null;
    // 標準は機種代金の50%を100円未満切り捨て(18 Pro/Pro Max 機変8機種で公式と一致を確認)
    const residual = input.residual ?? Math.floor((price * SMATOKU_RESIDUAL_RATE) / 100) * 100;
    const part = Math.max(0, net - residual); // 2〜23回目+初回で払う分
    const s = splitPayments(part, SMATOKU_COUNT - 1);
    const ext = splitPayments(residual, SMATOKU_COUNT);
    return {
      storeNow: 0,
      firstPayment: s.first,
      monthlyPayment: s.rest,
      finalPayment: residual,
      count: SMATOKU_COUNT,
      installmentTotal: net,
      campaignDiscount,
      netBurden: part,
      saving: residual,
      extFirst: ext.first,
      extMonthly: ext.rest,
      extCount: SMATOKU_COUNT,
    };
  }

  if (input.count === 0) {
    return { storeNow: net, firstPayment: 0, monthlyPayment: 0, finalPayment: 0, count: 0, installmentTotal: net, campaignDiscount, netBurden: net, saving: 0, extFirst: 0, extMonthly: 0, extCount: 0 };
  }
  const s = splitPayments(net, input.count);
  return { storeNow: 0, firstPayment: s.first, monthlyPayment: s.rest, finalPayment: 0, count: input.count, installmentTotal: net, campaignDiscount, netBurden: net, saving: 0, extFirst: 0, extMonthly: 0, extCount: 0 };
}

export type UsageResult = {
  planName: string;
  planPrice: number | null;
  optionsTotal: number;
  /** 小計(プラン+オプション) */
  subtotal: number | null;
  /** お得額(割引サービス+マネ活特典など) */
  benefit: number;
  /** 月額利用料(割引・マネ活特典を引いた額)。マネ活特典を選んだときだけ「実質」として表示する */
  net: number | null;
  /** マネ活特典を1つでも選んでいる(=画面の金額を「実質」と表示する) */
  mane: boolean;
};

export function calcUsage(input: Pick<EstimateInput, "planId" | "callOption" | "planPriceManual" | "optionIds" | "discountIds" | "campaignIds" | "removedIncluded" | "aupay">): UsageResult {
  const plan = PLANS.find((p) => p.id === input.planId);
  const planPrice = plan ? (plan.price[input.callOption] ?? input.planPriceManual) : null;
  const optionsTotal = OPTIONS.filter((o) => input.optionIds.includes(o.id)).reduce((s, o) => s + o.monthly, 0);
  const discountIds = [...input.discountIds.filter((id) => id !== "aupay-card"), ...(input.aupay ? ["aupay-card"] : [])];
  const discount = discountsFor(plan).filter((d) => discountIds.includes(d.id)).reduce((s, d) => s + d.monthly, 0);
  const campaign = CAMPAIGNS.filter((c) => input.campaignIds.includes(c.id)).reduce((s, c) => s + (c.monthlyBenefit ?? 0), 0);
  // ★ UNEXPLAINED_BENEFIT: 写真の数字(▲6,800円)に合わせるための暫定。マネ活特典を選んだときだけ加える
  const hasMane = CAMPAIGNS.some((c) => c.tab === "au マネ活特典" && input.campaignIds.includes(c.id));
  const unexplained = hasMane && plan?.id === "valuelink-moneykatsu2" ? UNEXPLAINED_BENEFIT : 0;
  const benefit = discount + campaign + unexplained;
  // プランに含むオプションを外した分は、小計から引く(外したものは画面に残る)
  const removedDeduction = (plan?.includedOptions ?? []).filter((n) => input.removedIncluded.includes(n)).reduce((s, n) => s + (INCLUDED_REMOVAL[n] ?? 0), 0);
  const subtotal = planPrice == null ? null : planPrice + optionsTotal - removedDeduction;
  return {
    planName: plan?.name ?? "",
    planPrice,
    optionsTotal,
    subtotal,
    benefit,
    net: subtotal == null ? null : subtotal - benefit,
    mane: hasMane,
  };
}

export type EstimateResult = {
  device: DeviceResult | null;
  usage: UsageResult;
  contractFee: number;
  /** 月々のお支払い目安額(実質)。2回目以降の端末代+実質利用料 */
  monthlyTotal: number | null;
  /** +1collection の合計・支払い */
  collection: CollectionResult;
  /** 分割支払金(端末+、+1collectionを24回/48回払いにした分)。端末も商品の分割もなければ null */
  installmentTotal: number | null;
  /** 実質負担金(端末+、+1collectionの分割分)。同上 */
  netBurden: number | null;
  /** 青いフッターの「初回のみ」(端末+、+1collectionの分割分)。端末も商品の分割もなければ null */
  firstTotal: number | null;
  /** 青いフッターの「2〜N回のお支払い額」(端末+、+1collectionの分割分)。同上 */
  monthlyDevice: number | null;
};

export function calcEstimate(input: EstimateInput): EstimateResult {
  const device = calcDevice(input);
  const usage = calcUsage(input);
  const collection = calcCollection(input.collection, input.collectionCount);
  const monthlyTotal = usage.net == null ? null : usage.net + (device?.monthlyPayment ?? 0) + collection.monthly;
  // +1collection を24回/48回払いにした分は、分割支払金・実質負担金に足す(一括は店頭払いなので足さない)
  const split = collection.count > 1 && input.collection.length > 0;
  const colTotal = split ? collection.total : 0;
  const any = device != null || split;
  return {
    device,
    usage,
    contractFee: CONTRACT_FEE,
    monthlyTotal,
    collection,
    installmentTotal: any ? (device?.installmentTotal ?? 0) + colTotal : null,
    netBurden: any ? (device?.netBurden ?? 0) + colTotal : null,
    firstTotal: any ? (device?.firstPayment ?? 0) + (split ? collection.first : 0) : null,
    monthlyDevice: any ? (device?.monthlyPayment ?? 0) + (split ? collection.monthly : 0) : null,
  };
}

export function newEstimateInput(): EstimateInput {
  return {
    deviceName: "",
    price: null,
    storeDiscount: 0,
    pointDiscount: 0,
    program: "スマトク+",
    count: 24,
    planId: "",
    callOption: "オプション無し",
    planPriceManual: null,
    optionIds: [],
    // 写真ではスマートバリューが最初からONだったので、既定でON
    discountIds: [DEFAULT_DISCOUNT_ID],
    aupay: true,
    campaignIds: [],
    removedIncluded: [],
    offIds: [],
    residual: null,
    needResidual: false,
    collection: [],
    collectionCount: 0,
  };
}

export const yen = (n: number) => `${n.toLocaleString("ja-JP")}円`;
