/**
 * au +1collection(アクセサリー)の選択・支払い計算と、機種での絞り込み。
 * 商品一覧(名前・税込価格・商品コード・JANコード)は au-collection-data.json(2,858件)。大きいので、選択画面を開いたときだけ読み込む。
 */
import { splitPayments } from "./au-estimate-calc";

export type CollectionItem = { id: number; name: string; price: number };

/** 実機の選択画面にある「最大10個まで選択可」 */
export const COLLECTION_MAX = 10;
/** 支払回数: 0=一括 */
export const COLLECTION_COUNTS = [0, 24, 48] as const;

export type CollectionResult = {
  total: number;
  /** 店頭で一括で払う額 */
  storeNow: number;
  /** 分割のときの初回(端数は初回に寄せる) */
  first: number;
  /** 分割のときの2回目以降 */
  monthly: number;
  count: number;
};

export function calcCollection(items: { price: number }[], count: number): CollectionResult {
  const total = items.reduce((s, i) => s + i.price, 0);
  if (count <= 1) return { total, storeNow: total, first: 0, monthly: 0, count: 0 };
  const s = splitPayments(total, count);
  return { total, storeNow: 0, first: s.first, monthly: s.rest, count };
}

/** 機種の並び順(絞り込みのプルダウン) */
export const TAG_FAMILIES = ["iPhone", "iPad", "Apple Watch", "Galaxy", "Pixel", "Xperia", "AQUOS", "OPPO"] as const;

const PATTERNS: { family: (typeof TAG_FAMILIES)[number]; re: RegExp; fmt: (m: RegExpExecArray) => string }[] = [
  { family: "iPhone", re: /iPhone\s?(?:(SE)\s?[（(]第(\d)世代[）)]|(\d{1,2}e|\d{1,2}(?:\s?(?:Pro Max|Pro|Plus|mini|Air))?|Air|Duo)(?![\dA-Za-z]))/g, fmt: (m) => (m[1] ? `iPhone SE（第${m[2]}世代）` : `iPhone ${m[3].replace(/\s+/g, " ")}`) },
  { family: "iPad", re: /iPad(?:\s?(Air|Pro|mini))?\s?[（(]([^）)]+)[）)]/g, fmt: (m) => `iPad${m[1] ? ` ${m[1]}` : ""}（${m[2]}）` },
  { family: "Apple Watch", re: /Apple Watch\s?(Series\s?\d+|SE\s?\d?|Ultra\s?\d?)(?![\dA-Za-z])/g, fmt: (m) => `Apple Watch ${m[1].replace(/\s+/g, " ").trim()}` },
  { family: "Galaxy", re: /Galaxy\s?([A-Z]\d{2,3})(\+|\s?Ultra|\s?FE|\s?Edge)?(\s?5G)?/g, fmt: (m) => `Galaxy ${m[1]}${m[2] === "+" ? "+" : m[2] ? ` ${m[2].trim()}` : ""}${m[3] ? " 5G" : ""}` },
  { family: "Galaxy", re: /Galaxy\s?(Z\s?(?:Flip|Fold)\d+)/g, fmt: (m) => `Galaxy ${m[1].replace(/\s+/g, " ").replace("Z ", "Z ")}` },
  { family: "Galaxy", re: /Galaxy Tab\s?([A-Z]\d+(?:\s?(?:Ultra|FE|\+))?)/g, fmt: (m) => `Galaxy Tab ${m[1].replace(/\s+/g, " ")}` },
  { family: "Pixel", re: /Pixel\s?(\d{1,2}[a-z]?)(\s?(?:Pro XL|Pro Fold|Pro))?(?![A-Za-z])/g, fmt: (m) => `Pixel ${m[1]}${m[2] ? ` ${m[2].trim()}` : ""}` },
  { family: "Pixel", re: /Pixel (Watch \d|Tablet)/g, fmt: (m) => `Pixel ${m[1]}` },
  { family: "Xperia", re: /Xperia\s?(\d{1,2})\s?([IVX]+)(?![A-Za-z])/g, fmt: (m) => `Xperia ${m[1]} ${m[2]}` },
  { family: "AQUOS", re: /AQUOS\s?(sense\d+|wish\d*|R\d+|zero\d*)(?![\da-z])/g, fmt: (m) => `AQUOS ${m[1]}` },
  { family: "OPPO", re: /OPPO\s(A\d+\s?5G|Reno\d+\s?[A-Z]|Find\s?[A-Z]\d+(?:\sPro)?)/g, fmt: (m) => `OPPO ${m[1].replace(/\s+/g, " ")}` },
];

/** 商品名から、対応する機種を読み取る(読み取れなければ空)。名前に書かれた機種だけを使い、推測はしない */
export function collectionTags(name: string): string[] {
  const out = new Set<string>();
  for (const p of PATTERNS) {
    p.re.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = p.re.exec(name))) out.add(p.fmt(m));
  }
  return [...out];
}

export const familyOf = (tag: string) => TAG_FAMILIES.find((f) => tag.startsWith(f)) ?? "その他";

/** 実機の「カテゴリ」(写真の選択肢)。商品名の言葉から振り分ける(実機の分類データではないため、実機と違う商品が入ることがある) */
export const COLLECTION_CATEGORIES = [
  "保護シート",
  "カバー",
  "ACアダプタ・充電器",
  "ブックタイプケース",
  "充電ケーブル・変換ケーブル",
  "セキュリティ",
  "コーティング",
  "イヤホン・ヘッドホン",
  "SDカード",
  "メーカーオプション品",
  "AppleWatch",
  "その他",
] as const;
export type CollectionCategory = (typeof COLLECTION_CATEGORIES)[number];

const CATEGORY_RULES: { cat: CollectionCategory; re: RegExp }[] = [
  { cat: "AppleWatch", re: /Apple Watch/i },
  { cat: "コーティング", re: /コーティング/ },
  { cat: "保護シート", re: /フィルム|ガラス|保護シート|Screen Protector|スクリーンプロテクター|プロテクター/i },
  { cat: "ブックタイプケース", re: /ブック|BookCase|Book Case|手帳|Folio|フォリオ/i },
  { cat: "イヤホン・ヘッドホン", re: /イヤホン|ヘッドホン|ヘッドフォン|AirPods|Buds|Earbuds|Headphone|Earphone/i },
  { cat: "カバー", re: /ケース|カバー|Case|Cover|バンパー|ジャケット|Bumper/i },
  { cat: "充電ケーブル・変換ケーブル", re: /ケーブル|Cable|変換/i },
  { cat: "ACアダプタ・充電器", re: /アダプタ|アダプター|充電器|Charger|充電スタンド|充電パッド|ワイヤレス充電|モバイルバッテリー|Power Bank|Adapter|MagSafe充電/i },
  { cat: "SDカード", re: /\bSD\b|microSD|SDカード/i },
  { cat: "セキュリティ", re: /AirTag|Smart ?Tag|スマートタグ|トラッカー|紛失防止|セキュリティ|ストラップホール|ネックストラップ/i },
];

export function categoryOf(name: string): CollectionCategory {
  return CATEGORY_RULES.find((r) => r.re.test(name))?.cat ?? "その他";
}

/** 実機の「メーカー」。機種名から決める(分からない商品はメーカー不明) */
export const COLLECTION_MAKERS = ["Apple", "SAMSUNG", "SHARP", "Sony Mobile", "Google", "OPPO", "Xiaomi"] as const;
export type CollectionMaker = (typeof COLLECTION_MAKERS)[number];
const MAKER_OF_FAMILY: Record<string, CollectionMaker> = {
  iPhone: "Apple",
  iPad: "Apple",
  "Apple Watch": "Apple",
  Galaxy: "SAMSUNG",
  AQUOS: "SHARP",
  Xperia: "Sony Mobile",
  Pixel: "Google",
  OPPO: "OPPO",
};
export const makerOfTag = (tag: string): CollectionMaker | null => MAKER_OF_FAMILY[familyOf(tag)] ?? null;
