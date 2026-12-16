/**
 * 訓練用「お支払い目安額」シミュレーターのマスターデータ。
 *
 * ★ 金額・名称は次のどれかから取っている。各項目の `src` で区別する。
 *   photo    : 店頭端末の画面写真(2026-12-16撮影)に写っていた値
 *   official : au公式発表・公式ページで確認できた値
 *   derived  : 上の値から計算して導いた値(要・実機確認)
 * 確認できていない値は入れていない(null)。null の項目は画面で手入力にする。
 * 料金が改定されたら、このファイルだけを直せばよい。
 */

export type Src = "photo" | "official" | "derived";

/** 端末料金の上のプルダウン(写真どおりの順序) */
export const DEVICE_MODES = [
  "auスマホ・ケータイ MNP",
  "auスマホ・ケータイ 新規※スマートウォッチ含",
  "auスマホ・ケータイ 機変",
  "auスマホ・ケータイ 番号移行",
  "auスマホ・ケータイ 契変/その他",
  "auタブ・ルーター 新規※au Starlink含",
  "auタブ・ルーター 機変",
  "auタブ・ルーター 契変/その他",
  "UQスマホ MNP",
  "UQスマホ 新規",
  "UQスマホ 機変",
  "UQスマホ 番号移行",
  "UQスマホ 契変/その他",
  "UQルーター 新規",
  "UQルーター 機変/契変",
  "ペーパレスご説明用",
  "【参考】docomoスマホ MNP",
  "【参考】docomoスマホ 新規",
  "【参考】docomoスマホ 機変",
  "【参考】SoftBankスマホ MNP",
] as const;

/** 訓練で実際に計算できる区分。それ以外は選べるが「訓練版では未対応」と表示する */
export const SUPPORTED_MODE = "auスマホ・ケータイ 機変";
/** MNP・新規・番号移行(機種代金は同額だが、最終回の残価が機変と違う) */
export const NEW_CONTRACT_MODES = ["auスマホ・ケータイ MNP", "auスマホ・ケータイ 新規※スマートウォッチ含", "auスマホ・ケータイ 番号移行"] as const;
export const isSupportedMode = (m: string) => m === SUPPORTED_MODE || (NEW_CONTRACT_MODES as readonly string[]).includes(m);
export const isNewContractMode = (m: string) => (NEW_CONTRACT_MODES as readonly string[]).includes(m);

export type Device = {
  name: string;
  /** 機種代金(一括価格・税込)。null=未確認なので手入力 */
  price: number | null;
  src?: Src;
  /** 公式価格表の時点。実機と違う場合があるので画面に注記する */
  asOf?: string;
  /** スマトク+の最終回支払金額。MNP・新規・番号移行(finalNew)と機種変更(finalChange)で違う。未確認は undefined */
  finalNew?: number;
  finalChange?: number;
};

/** 機種一覧(写真の並び順)。価格が確認できた機種だけ入れ、他は null(手入力) */
export const DEVICES: (Device | { header: string })[] = [
  { header: "iPhone" },
  { name: "iPhone Duo 256GB", price: 419800, src: "official", asOf: "2026年10月14日時点", finalNew: 189500, finalChange: 167500 },
  { name: "iPhone Duo 512GB", price: 459800, src: "official", asOf: "2026年10月14日時点", finalNew: 204500, finalChange: 182500 },
  { name: "iPhone Duo 1TB", price: 534800, src: "official", asOf: "2026年10月14日時点", finalNew: 234500, finalChange: 212500 },
  { name: "iPhone Duo 2TB", price: 649800, src: "official", asOf: "2026年10月14日時点", finalNew: 287000, finalChange: 265000 },
  { name: "iPhone 18 Pro 256GB", price: 268800, src: "photo", finalNew: 201900, finalChange: 134400 },
  { name: "iPhone 18 Pro 512GB", price: 315800, src: "official", finalNew: 179900, finalChange: 157900 },
  { name: "iPhone 18 Pro 1TB", price: 402800, src: "official", finalNew: 223400, finalChange: 201400 },
  { name: "iPhone 18 Pro 2TB", price: 519800, src: "official", finalNew: 281900, finalChange: 259900 },
  { name: "iPhone 18 Pro Max 256GB", price: 295900, src: "official", finalNew: 169900, finalChange: 147900 },
  { name: "iPhone 18 Pro Max 512GB", price: 339900, src: "official", finalNew: 191900, finalChange: 169900 },
  { name: "iPhone 18 Pro Max 1TB", price: 427900, src: "official", finalNew: 235900, finalChange: 213900 },
  { name: "iPhone 18 Pro Max 2TB", price: 544900, src: "official", finalNew: 294400, finalChange: 272400 },
  { name: "iPhone 17e 256GB", price: 127900, src: "official", asOf: "2026年7月時点", finalNew: 83853, finalChange: 60000 },
  { name: "iPhone 17e 512GB", price: 169900, src: "official", asOf: "2026年7月時点", finalNew: 109000, finalChange: 90000 },
  { name: "iPhone 17 256GB", price: 168300, src: "official", asOf: "2026年7月時点", finalNew: 134153, finalChange: 83500 },
  { name: "iPhone 17 512GB", price: 215800, src: "official", asOf: "2026年7月時点", finalNew: 158000, finalChange: 106500 },
  { name: "iPhone Air 256GB", price: 193900, src: "official", asOf: "2025年9月11日時点" },
  { name: "iPhone Air 512GB", price: 236900, src: "official", asOf: "2025年9月11日時点" },
  { name: "iPhone Air 1TB", price: 279900, src: "official", asOf: "2025年9月11日時点" },
  { name: "iPhone 17 Pro 256GB", price: 232800, src: "official", asOf: "2026年7月時点", finalNew: 142000, finalChange: 120000 },
  { name: "iPhone 17 Pro 512GB", price: 285800, src: "official", asOf: "2026年7月時点", finalNew: 177500, finalChange: 155500 },
  { name: "iPhone 17 Pro 1TB", price: 329300, src: "official", asOf: "2026年7月時点", finalNew: 203500, finalChange: 181500 },
  { name: "iPhone 17 Pro Max 256GB", price: 265800, src: "official", asOf: "2026年7月時点", finalNew: 164500, finalChange: 142500 },
  { name: "iPhone 17 Pro Max 512GB", price: 309800, src: "official", asOf: "2026年7月時点", finalNew: 191000, finalChange: 169000 },
  { name: "iPhone 17 Pro Max 1TB", price: 353800, src: "official", asOf: "2026年7月時点", finalNew: 216500, finalChange: 194500 },
  { name: "iPhone 17 Pro Max 2TB", price: 429800, src: "official", asOf: "2026年7月時点", finalNew: 257000, finalChange: 235000 },
  { name: "iPhone 16e 128GB", price: 112800, src: "derived", asOf: "2025年の発売時" },
  { name: "iPhone 16e 256GB", price: 129800, src: "derived", asOf: "2025年の発売時" },
  { name: "iPhone 16e 512GB", price: 162800, src: "derived", asOf: "2025年の発売時" },
  { name: "iPhone 16 128GB", price: 146000, src: "official", asOf: "2026年7月時点", finalNew: 101953, finalChange: 78100 },
  { name: "iPhone 16 256GB", price: 169500, src: "derived", asOf: "2025年の発売時" },
  { name: "iPhone 16 512GB", price: 209700, src: "derived", asOf: "2025年の発売時" },
  { name: "iPhone 16 Plus 128GB", price: 166200, src: "derived", asOf: "2025年の発売時" },
  { name: "iPhone 16 Plus 256GB", price: 187600, src: "derived", asOf: "2025年の発売時" },
  { name: "iPhone 16 Plus 512GB", price: 228000, src: "derived", asOf: "2025年の発売時" },
  { name: "iPhone 16 Pro 128GB", price: 188600, src: "derived", asOf: "2025年の発売時" },
  { name: "iPhone 16 Pro 256GB", price: 214700, src: "derived", asOf: "2025年の発売時" },
  { name: "iPhone 16 Pro 512GB", price: 251300, src: "derived", asOf: "2025年の発売時" },
  { name: "au Certified iPhone 15 128GB", price: null },
  { name: "au Certified iPhone 15 256GB", price: null },
  { name: "au Certified iPhone 15 Pro 128GB", price: null },
  { name: "au Certified iPhone 15 Pro 256GB", price: null },
  { name: "au Certified iPhone 14 128GB", price: null },
  { name: "au Certified iPhone 14 256GB", price: null },
  { name: "au Certified iPhone 14 Pro 128GB", price: null },
  { name: "au Certified iPhone 14 Pro 256GB", price: null },
  { name: "au Certified iPhone 13 mini 128GB", price: null },
];

/** 分割支払金の方式(写真のプルダウン) */
export const PAYMENT_PROGRAMS = ["スマトク+", "通常割賦"] as const;
export type PaymentProgram = (typeof PAYMENT_PROGRAMS)[number];

/** 分割回数(写真のプルダウン) */
export const PAYMENT_COUNTS = [72, 60, 48, 36, 24, 0] as const; // 0 = 一括
/** スマトク+ は 24回固定 */
export const SMATOKU_COUNT = 24;
/** スマトク+ の最終回(25ヵ月目の返却を前提にした残価)= 機種代金の50%。公式価格4機種で一致を確認 */
export const SMATOKU_RESIDUAL_RATE = 0.5;

export const CONTRACT_FEE = 4950; // 写真:契約事務手数料 4,950円

// ---------------------------------------------------------------- 料金プラン

export type Plan = {
  id: string;
  name: string;
  /** 通話オプション別の月額。キー=通話オプション名。null=未確認 */
  price: Record<string, number | null>;
  /** プランに含まれるオプション(画面の「オプションサービス」に自動表示) */
  includedOptions: string[];
  src: Src;
};

export const CALL_OPTIONS = ["オプション無し", "通話定額ライト2", "通話定額2"] as const;

const MONEKATSU2_INCLUDED = [
  "Pontaパス(プランに含む)",
  "au Starlink Direct(プランに含む)",
  "au 5G Fast Lane(プランに含む)",
  "au 海外放題 毎月15日分無料(プランに含む)",
  "地震の備えサポート(プランに含む)",
];

/** 料金プラン一覧。価格が確認できたのは マネ活2 だけ。ほかは選べるが月額は手入力 */
export const PLANS: Plan[] = [
  {
    id: "valuelink-moneykatsu2",
    name: "auバリューリンク マネ活2",
    // 無し=9,328(公式) / ライト2=10,208(写真) / 通話定額2=9,328+1,980(公式の通話オプション料金)
    price: { オプション無し: 9328, 通話定額ライト2: 10208, 通話定額2: 11308 },
    includedOptions: MONEKATSU2_INCLUDED,
    src: "photo",
  },
  // 以下は au公式「受付中料金プランについて」(掲載日2026年11月30日)の月額(税込・通話オプション無し)。
  // 通話定額ライト2=+880円 / 通話定額2=+1,980円(auの通話オプション公式ページ)。含まれるオプションは未確認なので空。
  ...(
    [
      ["auバリューリンク マネ活2 ALL STARパック", 13376, true],
      ["auバリューリンク マネ活2 ドラマ・バラエティパック", 11198, true],
      ["auバリューリンク マネ活2 Netflixパック(P)", 10626, true],
      ["auバリューリンク マネ活2 DAZNパック", 12298, true],
      ["auバリューリンク マネ活2 with Amazonプライム", 10197, true],
      ["使い放題MAX+ マネ活2", 9108, true],
      ["使い放題MAX+ マネ活2 ALL STARパック", 13156, true],
      ["auバリューリンクプラン", 8008, true],
      ["auバリューリンクプラン ALL STARパック", 12056, true],
      ["auバリューリンクプラン ドラマ・バラエティパック", 9878, true],
      ["auバリューリンクプラン Netflixパック(P)", 9306, true],
      ["auバリューリンクプラン DAZNパック", 10978, true],
      ["auバリューリンクプラン with Amazonプライム", 8877, true],
      ["U12バリュープラン 5G", 1870, false],
      ["U18バリュープラン(ギガ増量) 5G", null, false],
      ["シニアバリュープラン 5G", 4048, false],
      ["使い放題MAX+ 5Gパック", null, false],
    ] as [string, number | null, boolean][]
  ).map<Plan>(([name, base, callOk], i) => ({
    id: `plan-${i}`,
    name,
    price: {
      オプション無し: base,
      通話定額ライト2: base != null && callOk ? base + 880 : null,
      通話定額2: base != null && callOk ? base + 1980 : null,
    },
    includedOptions: [],
    src: base != null ? "official" : "photo",
  })),
];

// ---------------------------------------------------------------- オプション

export type OptionKind = "monthly" | "included" | "once";

export type OptionItem = {
  id: string;
  name: string;
  /** 月額(税込)。「プランに含む」と店頭サポート(1回払い)は0 */
  monthly: number;
  /** monthly=月額 / included=プランに含む(0円) / once=店頭サポート等の1回払い */
  kind?: OptionKind;
  /** 1回払いの金額(kind=once のとき。訓練版では合計に入れない) */
  once?: number;
  /** 画面に出す補足(実機の表記どおり) */
  note?: string;
  src: Src;
};

export const OPTION_KIND_LABEL: Record<OptionKind, string> = {
  monthly: "月額オプション",
  included: "プランに含む(0円)",
  once: "店頭サポート(1回払い)",
};

/** 追加できるオプション。写真で名前と金額が読めたもののみ。1回払いは表示だけで、月々の合計には入れない */
export const OPTIONS: OptionItem[] = [
  { id: "ponta-anshin", name: "Pontaパス+安心サポートパック", monthly: 3229, src: "photo" },
  { id: "ponta-kosho", name: "Pontaパス+故障紛失サポート ワイド with AppleCare Services & iCloud+", monthly: 2998, src: "photo" },
  { id: "kosho", name: "故障紛失サポート ワイド with AppleCare Services & iCloud+", monthly: 2450, src: "photo" },
  { id: "anshin", name: "安心サポートパック", monthly: 2681, src: "photo" },
  { id: "tsukaikata", name: "使い方サポート", monthly: 649, src: "photo" },
  { id: "wannyan", name: "auわんにゃんサポート", monthly: 550, src: "photo" },
  { id: "ouchi", name: "auおうちあんしんサポート", monthly: 550, src: "photo" },
  { id: "bike-year", name: "au自転車サポート(年間コース)", monthly: 495, src: "photo" },
  { id: "bike-normal", name: "au自転車サポート(通常コース)", monthly: 550, src: "photo" },
  { id: "ponta-pass", name: "Pontaパス", monthly: 548, src: "photo" },
  { id: "apple-one-cont", name: "Apple One(継続用)(※ALL STARパック3のみ対象)", monthly: 120, src: "photo" },
  { id: "apple-one", name: "Apple One(※ALL STARパック3は対象外)", monthly: 1350, src: "photo" },
  { id: "google-basic", name: "Google One(ベーシック)", monthly: 290, src: "photo" },
  { id: "google-std", name: "Google One(スタンダード)", monthly: 440, src: "photo" },
  { id: "google-plus", name: "Google One(Google AI Plus)", monthly: 1450, src: "photo" },
  { id: "google-pro", name: "Google One(Google AI Pro)", monthly: 2420, src: "photo" },
  { id: "apple-music", name: "Apple Music", monthly: 1180, src: "photo" },
  { id: "youtube", name: "YouTube Premium", monthly: 1280, src: "photo" },
  { id: "piccoma700", name: "ピッコマ(700円コース)", monthly: 700, src: "photo" },
  { id: "piccoma390", name: "ピッコマ(390円コース)", monthly: 390, src: "photo" },
  { id: "amazon", name: "Amazonプライム", monthly: 600, src: "photo" },
  { id: "telasa", name: "TELASA", monthly: 990, src: "photo" },
  { id: "wellness", name: "auウェルネス", monthly: 550, src: "photo" },
  { id: "bookpass", name: "ブックパス 読み放題プラン マガジンコース", monthly: 418, src: "photo" },
  { id: "denwa-kihon", name: "電話きほんパック", monthly: 330, src: "photo" },
  { id: "denwa-kihon-v", name: "電話きほんパック(V)", monthly: 440, src: "photo" },
  { id: "rusuban", name: "お留守番サービスEX", monthly: 330, src: "photo" },
  { id: "smart-support", name: "auスマートサポート", monthly: 418, note: "初月〜3ヶ月間で3,300円 / 4ヶ月目以降418円(訓練版は418円で計算)", src: "photo" },
  // ---- 月額オプション(追加)
  { id: "netflix-prem-bundle", name: "Netflix(プレミアム)(バンドルプラン用)", monthly: 1400, src: "photo" },
  { id: "netflix-std-bundle", name: "Netflix(スタンダード)(バンドルプラン用)", monthly: 700, src: "photo" },
  { id: "kokusai", name: "au国際通話定額(使い放題MAX/ピタットプランなど)", monthly: 980, note: "初月:無料 2ヶ月目以降:980円(訓練版は980円で計算)", src: "photo" },
  // ---- プランに含む(0円)
  { id: "inc-ponta", name: "Pontaパス(プランに含む)", monthly: 0, kind: "included", src: "photo" },
  { id: "inc-kaigai", name: "au 海外放題 毎月15日分無料(プランに含む)", monthly: 0, kind: "included", src: "photo" },
  { id: "inc-fastlane", name: "au 5G Fast Lane(プランに含む)", monthly: 0, kind: "included", src: "photo" },
  { id: "inc-starlink", name: "au Starlink Direct(プランに含む)", monthly: 0, kind: "included", src: "photo" },
  { id: "inc-jishin", name: "地震の備えサポート(プランに含む)", monthly: 0, kind: "included", src: "photo" },
  { id: "inc-apple-music", name: "Apple Music(料金プランに含む)", monthly: 0, kind: "included", src: "photo" },
  { id: "inc-netflix", name: "Netflix(料金プランに含む)", monthly: 0, kind: "included", src: "photo" },
  { id: "inc-youtube", name: "YouTube Premium(料金プランに含む)", monthly: 0, kind: "included", src: "photo" },
  { id: "inc-amazon", name: "Amazonプライム(料金プランに含む)", monthly: 0, kind: "included", src: "photo" },
  { id: "inc-telasa", name: "TELASA(料金プランに含む)", monthly: 0, kind: "included", src: "photo" },
  { id: "inc-piccoma", name: "ピッコマ(700円コース)(料金プランに含む)", monthly: 0, kind: "included", src: "photo" },
  { id: "inc-drama", name: "ドラマ・バラエティパック(料金プランに含む)", monthly: 0, kind: "included", src: "photo" },
  { id: "inc-kodomamo", name: "コドマモ(プランに含む)月額990円相当", monthly: 0, kind: "included", src: "photo" },
  { id: "inc-kidslab", name: "auキッズラボ(プランに含む)月額1,100円相当", monthly: 0, kind: "included", src: "photo" },
  { id: "inc-karugamo", name: "かるがも貯金プログラム", monthly: 0, kind: "included", src: "photo" },
  { id: "inc-desaring", name: "デザリングオプション(無料)(対象プラン利用時)", monthly: 0, kind: "included", src: "photo" },
  { id: "inc-starlink-target", name: "au Starlink Direct ※対象機種のみ ※申込不要", monthly: 0, kind: "included", note: "実機は金額表示なし", src: "photo" },
  // ---- 店頭サポート(1回払い。月々の合計には入れない)
  { id: "shop-teigaku", name: "au店頭サポート定額", monthly: 0, kind: "once", once: 1078, src: "photo" },
  { id: "shop-basic", name: "au店頭サポート ベーシックパック", monthly: 0, kind: "once", once: 4620, src: "photo" },
  { id: "shop-complete", name: "au店頭サポート コンプリートパック", monthly: 0, kind: "once", once: 5390, src: "photo" },
  { id: "shop-app", name: "au店頭サポート アプリパック", monthly: 0, kind: "once", once: 2420, src: "photo" },
  { id: "shop-data", name: "au店頭サポート データ移行", monthly: 0, kind: "once", once: 3960, src: "photo" },
  { id: "shop-tenken", name: "au店頭サポート スマホ点検パック", monthly: 0, kind: "once", once: 1650, src: "photo" },
  { id: "shop-sheet", name: "au店頭サポート 保護シート貼り", monthly: 0, kind: "once", once: 1650, src: "photo" },
  { id: "shop-google", name: "au店頭サポート Googleアカウント設定", monthly: 0, kind: "once", once: 1650, src: "photo" },
  { id: "shop-appleid", name: "au店頭サポート Apple ID設定", monthly: 0, kind: "once", once: 1650, src: "photo" },
  { id: "shop-norton-info", name: "au店頭サポート ノートン個人情報入力サポート", monthly: 0, kind: "once", once: 1650, src: "photo" },
  { id: "shop-norton-sec", name: "au店頭サポート ノートンセキュリティ設定", monthly: 0, kind: "once", once: 1650, src: "photo" },
  { id: "shop-aumail", name: "au店頭サポート auメール持ち運び設定", monthly: 0, kind: "once", once: 1650, src: "photo" },
  { id: "shop-epay", name: "au店頭サポート 電子決済設定(スマートウォッチ)", monthly: 0, kind: "once", once: 1650, src: "photo" },
  { id: "shop-pairing", name: "au店頭サポート ペアリングパック(スマートウォッチ)", monthly: 0, kind: "once", once: 3300, src: "photo" },
];

// ---------------------------------------------------------------- 割引サービス

export type Discount = { id: string; name: string; monthly: number; src: Src };
export const DISCOUNTS: Discount[] = [
  { id: "smart-value", name: "auスマートバリュー", monthly: 1100, src: "photo" },
];
export const DEFAULT_DISCOUNT_ID = "smart-value";

// ---------------------------------------------------------------- キャンペーン

export type CampaignTab =
  | "CP(端末値引き)"
  | "CP(下取り)"
  | "CP(料金値引き)"
  | "CP(au PAY 残高還元 ポイント還元)"
  | "クーポン"
  | "au マネ活特典";

export const CAMPAIGN_TABS: CampaignTab[] = [
  "CP(端末値引き)",
  "CP(下取り)",
  "CP(料金値引き)",
  "CP(au PAY 残高還元 ポイント還元)",
  "クーポン",
  "au マネ活特典",
];

export type Campaign = {
  id: string;
  tab: CampaignTab;
  title: string;
  detail: string;
  /** 月額の実質値引き(マネ活特典)。null=訓練版では金額に反映しない */
  monthlyBenefit: number | null;
  /** 端末の実質負担金を下げる額(端末値引き) */
  deviceBenefit?: number;
  src: Src;
};

export const CAMPAIGNS: Campaign[] = [
  // ---- au マネ活特典(写真:4件とも選択済みで、合計は公式の「毎月最大4,700円還元」と一致)
  { id: "mane-tsushin", tab: "au マネ活特典", title: "通信料お支払い特典", detail: "1,100円相当還元", monthlyBenefit: 1100, src: "photo" },
  { id: "mane-credit", tab: "au マネ活特典", title: "通信料お支払い特典(クレカ/銀行引落とし)", detail: "550円還元", monthlyBenefit: 550, src: "photo" },
  { id: "mane-kaimono", tab: "au マネ活特典", title: "お買い物特典", detail: "最大2,500円相当還元", monthlyBenefit: 2500, src: "photo" },
  { id: "mane-ginko", tab: "au マネ活特典", title: "銀行あずけて特典", detail: "最大550円還元", monthlyBenefit: 550, src: "photo" },
  // ---- CP(端末値引き)
  { id: "dev-zutto", tab: "CP(端末値引き)", title: "ずっとauでありがとう割", detail: "(端末代金5,500円お値引き) ※適用条件有", monthlyBenefit: null, deviceBenefit: 5500, src: "photo" },
  { id: "dev-gold", tab: "CP(端末値引き)", title: "機種変更ゴールド割", detail: "(端末代金16,500円お値引き) ※適用条件有", monthlyBenefit: null, deviceBenefit: 16500, src: "official" },
  // ---- CP(料金値引き)(名称・内容は写真どおり。金額への反映は訓練版では未対応)
  { id: "cp-bike", tab: "CP(料金値引き)", title: "au自転車サポート(年間コース) 10%OFFキャンペーン", detail: "※適用条件有", monthlyBenefit: null, src: "photo" },
  { id: "cp-amazon", tab: "CP(料金値引き)", title: "Amazonプライムお試しキャンペーン", detail: "600円×最大2ヶ月 ※適用条件有", monthlyBenefit: null, src: "photo" },
  { id: "cp-denki", tab: "CP(料金値引き)", title: "auでんきポイント割引", detail: "電気代の最大5%をポイント還元(Pontaポイント付与)", monthlyBenefit: null, src: "photo" },
  { id: "cp-tsuwa60", tab: "CP(料金値引き)", title: "通話定額割60", detail: "1,100円割引 ※適用条件有", monthlyBenefit: null, src: "photo" },
  { id: "cp-netflix", tab: "CP(料金値引き)", title: "Netflixおトク割", detail: "890円×最大5ヶ月 ※適用条件有", monthlyBenefit: null, src: "photo" },
  { id: "cp-start", tab: "CP(料金値引き)", title: "スマホスタート1年割", detail: "1,408円×最大12ヶ月 ※適用条件有", monthlyBenefit: null, src: "photo" },
  { id: "cp-applemusic", tab: "CP(料金値引き)", title: "Apple Music(最大3ヶ月間無料)", detail: "1,180円→0円", monthlyBenefit: null, src: "photo" },
  { id: "cp-youtube", tab: "CP(料金値引き)", title: "YouTube Premium(最大1ヶ月間無料)", detail: "1,280円→0円 ※無料期間終了後最大20%ポイント還元(Pontaポイント付与)", monthlyBenefit: null, src: "photo" },
  { id: "cp-piccoma700", tab: "CP(料金値引き)", title: "ピッコマ(700円コース)(最大2ヶ月無料)", detail: "700円→0円", monthlyBenefit: null, src: "photo" },
  { id: "cp-piccoma390", tab: "CP(料金値引き)", title: "ピッコマ(390円コース)(最大1ヶ月無料)", detail: "390円→0円", monthlyBenefit: null, src: "photo" },
  { id: "cp-wellness", tab: "CP(料金値引き)", title: "auウェルネス(最大30日間無料)", detail: "550円→0円", monthlyBenefit: null, src: "photo" },
  { id: "cp-ouchi", tab: "CP(料金値引き)", title: "auおうちあんしんサポート(最大1ヶ月間無料)", detail: "550円→0円", monthlyBenefit: null, src: "photo" },
  { id: "cp-wannyan", tab: "CP(料金値引き)", title: "auわんにゃんサポート(最大1ヶ月間無料)", detail: "550円→0円", monthlyBenefit: null, src: "photo" },
  { id: "cp-telasa", tab: "CP(料金値引き)", title: "TELASA(見放題プランが最大30日間無料)", detail: "990円→0円", monthlyBenefit: null, src: "photo" },
  { id: "cp-appleone", tab: "CP(料金値引き)", title: "Apple One(最大2ヶ月間無料)", detail: "1,350円→0円", monthlyBenefit: null, src: "photo" },
  { id: "cp-denwa", tab: "CP(料金値引き)", title: "電話きほんパック(最大3ヶ月無料)", detail: "330円→0円", monthlyBenefit: null, src: "photo" },
  { id: "cp-denwa-v", tab: "CP(料金値引き)", title: "電話きほんパック(V)(最大3ヶ月無料)", detail: "440円→0円", monthlyBenefit: null, src: "photo" },
];

/**
 * ★要確認: 写真の「月々のお支払い額」は 小計10,208円 ▲6,800円お得 → 実質3,408円。
 * 見える内訳は スマートバリュー1,100 + マネ活特典4,700 = 5,800円で、1,000円足りない。
 * 実機の「サマリ表示」で内訳を確認するまで、写真の数字と合わせるため別枠で持つ。
 */
export const UNEXPLAINED_BENEFIT = 1000;
