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
export const UQ_NEW_MODES = ["UQスマホ MNP", "UQスマホ 新規"] as const;
/** 番号移行(UQ)の最終回は機変と同額、機変も同様 */
export const UQ_CHANGE_MODES = ["UQスマホ 機変", "UQスマホ 番号移行"] as const;
/** 機種変更の区分(MNP・新規・番号移行・契変は含まない) */
export const isChangeMode = (m: string) => m.includes("機変");
export const brandOfMode = (m: string): "au" | "UQ" => (m.startsWith("UQ") ? "UQ" : "au");
/** MNP・新規・番号移行(機種代金は同額だが、最終回の残価が機変と違う) */
export const NEW_CONTRACT_MODES = ["auスマホ・ケータイ MNP", "auスマホ・ケータイ 新規※スマートウォッチ含", "auスマホ・ケータイ 番号移行"] as const;
export const isSupportedMode = (m: string) =>
  m === SUPPORTED_MODE || (NEW_CONTRACT_MODES as readonly string[]).includes(m) || (UQ_NEW_MODES as readonly string[]).includes(m) || (UQ_CHANGE_MODES as readonly string[]).includes(m);
export const isNewContractMode = (m: string) => (NEW_CONTRACT_MODES as readonly string[]).includes(m) || (UQ_NEW_MODES as readonly string[]).includes(m);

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

/** 機種一覧(iPhoneは写真の並び順、その後にAndroid等)。価格・最終回は ELVIA 取込の au端末体系表(2026年11月26日版)。未登録は null(手入力) */
export const DEVICES: (Device | { header: string })[] = [
  { header: "iPhone" },
  { name: "iPhone Duo 256GB", price: 419800, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 189500, finalChange: 167500 },
  { name: "iPhone Duo 512GB", price: 459800, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 204500, finalChange: 182500 },
  { name: "iPhone Duo 1TB", price: 534800, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 234500, finalChange: 212500 },
  { name: "iPhone Duo 2TB", price: 649800, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 287000, finalChange: 265000 },
  { name: "iPhone 18 Pro 256GB", price: 268800, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 201900, finalChange: 134400 },
  { name: "iPhone 18 Pro 512GB", price: 315800, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 179900, finalChange: 157900 },
  { name: "iPhone 18 Pro 1TB", price: 402800, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 223400, finalChange: 201400 },
  { name: "iPhone 18 Pro 2TB", price: 519800, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 281900, finalChange: 259900 },
  { name: "iPhone 18 Pro Max 256GB", price: 295900, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 169900, finalChange: 147900 },
  { name: "iPhone 18 Pro Max 512GB", price: 339900, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 191900, finalChange: 169900 },
  { name: "iPhone 18 Pro Max 1TB", price: 427900, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 235900, finalChange: 213900 },
  { name: "iPhone 18 Pro Max 2TB", price: 544900, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 294400, finalChange: 272400 },
  { name: "iPhone 17e 256GB", price: 144800, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 100753, finalChange: 60000 },
  { name: "iPhone 17e 512GB", price: 186800, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 126000, finalChange: 90000 },
  { name: "iPhone 17 256GB", price: 186800, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 147153, finalChange: 104000 },
  { name: "iPhone 17 512GB", price: 236300, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 173000, finalChange: 127000 },
  { name: "iPhone Air 256GB", price: 193900, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 149853, finalChange: 110600 },
  { name: "iPhone Air 512GB", price: 236900, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 169500, finalChange: 143600 },
  { name: "iPhone Air 1TB", price: 279900, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 189500, finalChange: 181100 },
  { name: "iPhone 17 Pro 256GB", price: 232800, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 142000, finalChange: 120000 },
  { name: "iPhone 17 Pro 512GB", price: 285800, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 177500, finalChange: 155500 },
  { name: "iPhone 17 Pro 1TB", price: 329300, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 203500, finalChange: 181500 },
  { name: "iPhone 17 Pro Max 256GB", price: 265800, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 164500, finalChange: 142500 },
  { name: "iPhone 17 Pro Max 512GB", price: 309800, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 191000, finalChange: 169000 },
  { name: "iPhone 17 Pro Max 1TB", price: 353800, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 216500, finalChange: 194500 },
  { name: "iPhone 17 Pro Max 2TB", price: 429800, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 257000, finalChange: 235000 },
  { name: "iPhone 16e 128GB", price: 112800, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 74253, finalChange: 68753 },
  { name: "iPhone 16e 256GB", price: 129800, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 96753, finalChange: 85753 },
  { name: "iPhone 16e 512GB", price: 167800, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 115900, finalChange: 94900 },
  { name: "iPhone 16 128GB", price: 146000, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 101953, finalChange: 78100 },
  { name: "iPhone 16 256GB", price: 169500, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 99000, finalChange: 99000 },
  { name: "iPhone 16 512GB", price: 209700, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 122500, finalChange: 122500 },
  { name: "iPhone 16 Plus 128GB", price: 166200, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 102950, finalChange: 102950 },
  { name: "iPhone 16 Plus 256GB", price: 187600, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 113080, finalChange: 113080 },
  { name: "iPhone 16 Plus 512GB", price: 228000, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 132780, finalChange: 132780 },
  { name: "iPhone 16 Pro 128GB", price: 188600, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 111090, finalChange: 111090 },
  { name: "iPhone 16 Pro 256GB", price: 214700, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 124080, finalChange: 124080 },
  { name: "iPhone 16 Pro 512GB", price: 251300, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 141820, finalChange: 141820 },
  { name: "au Certified iPhone 15 128GB", price: 105200, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 55700, finalChange: 52600 },
  { name: "au Certified iPhone 15 256GB", price: 112800, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 56400, finalChange: 56400 },
  { name: "au Certified iPhone 15 Pro 128GB", price: 123800, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 61900, finalChange: 61900 },
  { name: "au Certified iPhone 15 Pro 256GB", price: 135800, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 67900, finalChange: 67900 },
  { name: "au Certified iPhone 14 128GB", price: 95700, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 51653, finalChange: 51653 },
  { name: "au Certified iPhone 14 256GB", price: 109000, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 58400, finalChange: 58400 },
  { name: "au Certified iPhone 14 Pro 128GB", price: 119000, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 64000, finalChange: 64000 },
  { name: "au Certified iPhone 14 Pro 256GB", price: 131000, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 70500, finalChange: 70500 },
  { name: "au Certified iPhone 13 mini 128GB", price: 61000, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 33453, finalChange: 33453 },
  { name: "au Certified iPhone 14 Pro(X) 128GB", price: 119000, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 64000, finalChange: 64000 },
  { name: "au Certified iPhone 14 Pro(X) 256GB", price: 131000, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 70500, finalChange: 70500 },
  { name: "au Certified iPhone 14(X) 128GB", price: 95700, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 51653, finalChange: 51653 },
  { name: "au Certified iPhone 14(X) 256GB", price: 109000, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 58400, finalChange: 58400 },
  { name: "au Certified iPhone SE（第3世代）(X) 128GB", price: 54000, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 26453, finalChange: 26453 },
  { name: "au Certified iPhone SE（第3世代）(X) 64GB", price: 47000, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 24953, finalChange: 24953 },
  { name: "au Certified iPhone SE（第3世代）128GB", price: 54000, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 26453, finalChange: 26453 },
  { name: "au Certified iPhone SE（第3世代）64GB", price: 47000, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 24953, finalChange: 24953 },
  { name: "iPhone 16 Pro 1TB", price: 288200, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 160090, finalChange: 160090 },
  { name: "iPhone 16 Pro Max 1TB", price: 296500, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 164020, finalChange: 164020 },
  { name: "iPhone 16 Pro Max 256GB", price: 233000, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 132950, finalChange: 132950 },
  { name: "iPhone 16 Pro Max 512GB", price: 269800, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 150890, finalChange: 150890 },
  { name: "au Certified iPhone 13 mini 256GB", price: 69000, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 38200, finalChange: 38200 },
  { name: "au Certified iPhone 13 128GB", price: 70000, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 36953, finalChange: 36953 },
  { name: "au Certified iPhone 13 256GB", price: 77000, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 40700, finalChange: 40700 },
  { name: "au Certified iPhone 13 Pro 128GB", price: 86000, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 45300, finalChange: 45300 },
  { name: "au Certified iPhone 13 Pro 256GB", price: 92000, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 49100, finalChange: 49100 },
  { header: "Google Pixel" },
  { name: "Google Pixel 10a(X) 128GB", price: 94800, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 67253, finalChange: 35200 },
  { name: "au Certified Google Pixel 8a", price: 70000, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 26000, finalChange: 26000 },
  { name: "Google Pixel 11 256GB", price: 156800, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 112753, finalChange: 69000 },
  { name: "Google Pixel 11 512GB", price: 178800, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 100000, finalChange: 78000 },
  { name: "Google Pixel 11 Pro 256GB", price: 194800, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 85000, finalChange: 85000 },
  { name: "Google Pixel 11 Pro 512GB", price: 215800, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 95000, finalChange: 95000 },
  { name: "Google Pixel 11 Pro Fold 256GB", price: 309800, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 115000, finalChange: 115000 },
  { name: "Google Pixel 11 Pro XL 256GB", price: 238800, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 105000, finalChange: 105000 },
  { name: "Google Pixel 11 Pro XL 512GB", price: 259800, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 114000, finalChange: 114000 },
  { name: "Google Pixel 10a 128GB", price: 94800, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 67253, finalChange: 35200 },
  { name: "Google Pixel 10a 256GB", price: 105800, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 75500, finalChange: 41500 },
  { name: "Google Pixel 10 Pro Fold 256GB", price: 244800, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 112600, finalChange: 112600 },
  { name: "Google Pixel 10 128GB", price: 118900, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 74853, finalChange: 50600 },
  { name: "Google Pixel 10 256GB", price: 139900, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 76100, finalChange: 60000 },
  { name: "Google Pixel 10 Pro 256GB", price: 169900, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 73000, finalChange: 73000 },
  { name: "Google Pixel 10 Pro XL 256GB", price: 189900, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 82000, finalChange: 82000 },
  { name: "Google Pixel 9a 128GB", price: 72800, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 36353, finalChange: 27700 },
  { name: "Google Pixel 9 Pro Fold 256GB", price: 289800, src: "official", asOf: "au端末体系表 2026年11月26日版" },
  { name: "Google Pixel 9 128GB", price: 115900, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 78900, finalChange: 78900 },
  { name: "Google Pixel 8a", price: 63000, src: "official", asOf: "au端末体系表 2026年11月26日版" },
  { header: "Samsung Galaxy" },
  // 機変の最終回は、Z Fold8 Ultra/Z Fold8/Z Flip8/A25 5G(au)/Xperia 10 VII/AQUOS sense10 のみ、参考資料(2026-12-17)の機変負担額から逆算した値(カワジャン氏の指示で資料に合わせた)
  { name: "Samsung Galaxy Z Flip8 SCG40 256GB", price: 209800, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 107500, finalChange: 96500 },
  { name: "Samsung Galaxy Z Fold8 SCG41 256GB", price: 279800, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 138600, finalChange: 127600 },
  { name: "Samsung Galaxy Z Fold8 Ultra SCG39 256GB", price: 319800, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 157500, finalChange: 146500 },
  { name: "Samsung Galaxy S26 SCG36 256GB", price: 152900, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 108853, finalChange: 66000 },
  { name: "Samsung Galaxy S26 Ultra SCG37 256GB", price: 241800, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 115000, finalChange: 107000 },
  { name: "Samsung Galaxy S26+ SCG38 256GB", price: 179800, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 88000, finalChange: 78000 },
  { name: "Samsung Galaxy Z Flip7 SCG35 256GB", price: 165000, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 55200, finalChange: 55200 },
  { name: "Samsung Galaxy Z Fold7 SCG34 256GB", price: 276800, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 101900, finalChange: 101900 },
  { name: "Samsung Galaxy A25 5G SCG33", price: 22001, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 5454, finalChange: 8754 },
  { name: "Samsung Galaxy S25 SCG31 256GB", price: 135800, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 56500, finalChange: 56500 },
  { name: "Samsung Galaxy S25 Ultra SCG32 256GB", price: 234800, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 95000, finalChange: 95000 },
  { name: "Galaxy S24 FE SCG30", price: 72600, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 42200, finalChange: 42200 },
  { name: "Galaxy Z Flip6 SCG29 256GB", price: 132800, src: "official", asOf: "au端末体系表 2026年11月26日版" },
  { name: "Galaxy Z Fold6 SCG28 256GB", price: 269800, src: "official", asOf: "au端末体系表 2026年11月26日版" },
  { name: "Galaxy S24 Ultra SCG26 256GB", price: 198800, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 99000, finalChange: 99000 },
  { header: "Xperia" },
  { name: "Xperia 10 VIII SOG18", price: 98800, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 76753, finalChange: 39000 },
  { name: "Xperia 1 VIII SOG17", price: 269800, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 117100, finalChange: 95100 },
  { name: "Xperia 10 VII SOG16", price: 82800, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 31900, finalChange: 42900 },
  { name: "Xperia 1 VII SOG15", price: 229900, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 80000, finalChange: 80000 },
  { name: "Xperia 10 VI SOG14", price: 74800, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 35010, finalChange: 35010 },
  { header: "AQUOS・BASIO" },
  { name: "AQUOS sense11 SHG16", price: 99800, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 49000, finalChange: 49000 },
  { name: "AQUOS sense10 SHG15", price: 61900, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 39853, finalChange: 41000 },
  { name: "AQUOS sense9 SHG14", price: 64900, src: "official", asOf: "au端末体系表 2026年11月26日版" },
  { name: "BASIO active2 SHG12", price: 41800, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 6600, finalChange: 6600 },
  { header: "京セラ(TORQUE・BASIO)" },
  { name: "TORQUE G07(X) KYG06X", price: 152900, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 78900, finalChange: 54400 },
  { name: "BASIO active3(X) KYG04X", price: 49800, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 27753, finalChange: 10100 },
  { name: "TORQUE G07 KYG06", price: 152900, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 78900, finalChange: 54400 },
  { name: "BASIO active3 KYG04", price: 49800, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 27753, finalChange: 10100 },
  { name: "TORQUE G06 KYG03", price: 98000, src: "official", asOf: "au端末体系表 2026年11月26日版" },
  { header: "FCNT(arrows・らくらく)" },
  { name: "arrows We3 FCG04", price: 33000, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 16453, finalChange: 16453 },
  { name: "らくらくスマートフォン Lite FCG03", price: 32800, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 10753 },
  { name: "arrows We2 FCG02", price: 22001, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 5454, finalChange: 3254 },
  { header: "OPPO" },
  { name: "OPPO Reno13 A OPG05", price: 31900, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 9853, finalChange: 6600 },
  { name: "OPPO Find X9 OPG07", price: 112800, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 40000, finalChange: 40000 },
  // 参考資料(2026-12-17「au端末価格・スマトク負担額一覧」)より。総額199,800円・負担額129,800円(全契約種別)から最終回=70,000円を逆算。端末体系表には未掲載なので、実機で要確認
  { name: "OPPO Find X10", price: 199800, src: "derived", asOf: "参考資料 2026年12月17日時点", finalNew: 70000, finalChange: 70000 },
  { name: "OPPO A5 5G OPG06", price: 22001, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 5454, finalChange: 5454 },
  { header: "motorola" },
  { name: "motorola razr 60 ultra", price: 189800, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 50000, finalChange: 50000 },
  { header: "Xiaomi" },
  { name: "Redmi Note 13 Pro 5G XIG05", price: 36400, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 14353, finalChange: 14353 },
  { name: "Xiaomi 13T XIG04", price: 65000, src: "official", asOf: "au端末体系表 2026年11月26日版" },
  { name: "Redmi 12 5G XIG03", price: 22001, src: "official", asOf: "au端末体系表 2026年11月26日版", finalNew: 5454, finalChange: 5454 },
];

/** UQ mobile 取扱機種。価格・最終回は ELVIA 取込の端末体系表(2026年11月26日版)。UQの番号移行(au)の最終回は機変と同額。残価が0のものは最終回が未確認として手入力にする */
export const UQ_DEVICES: Device[] = [
  { name: "SIMのみ契約", price: 0, src: "derived", asOf: "端末代金なし(回線のみの契約)" },
  { name: "Google Pixel 10aX 128GB", price: 94800, src: "official", asOf: "UQ端末体系表 2026年11月26日版", finalNew: 50753, finalChange: 35200 },
  { name: "Google Pixel 8a ReuseAC", price: 70000, src: "official", asOf: "UQ端末体系表 2026年11月26日版", finalNew: 26000, finalChange: 26000 },
  { name: "AQUOS sense10 SHG15 128GB", price: 61900, src: "official", asOf: "UQ端末体系表 2026年11月26日版", finalNew: 30000, finalChange: 30000 },
  { name: "Xperia 10 VII SOG16", price: 82800, src: "official", asOf: "UQ端末体系表 2026年11月26日版", finalNew: 31900, finalChange: 31900 },
  { name: "arrows We3 FCG04", price: 33000, src: "official", asOf: "UQ端末体系表 2026年11月26日版", finalNew: 16453, finalChange: 16453 },
  { name: "OPPO Reno15 A OPG08", price: 54500, src: "official", asOf: "UQ端末体系表 2026年11月26日版", finalNew: 12700, finalChange: 9700 },
  { name: "BASIO active3 KYG04X", price: 49800, src: "official", asOf: "UQ端末体系表 2026年11月26日版", finalNew: 27753, finalChange: 10100 },
  { name: "Google Pixel 10a 128GB", price: 94800, src: "official", asOf: "UQ端末体系表 2026年11月26日版", finalNew: 50753, finalChange: 35200 },
  { name: "Google Pixel 10a 256GB", price: 105800, src: "official", asOf: "UQ端末体系表 2026年11月26日版", finalNew: 53500, finalChange: 41500 },
  { name: "iPhone17e 256", price: 144800, src: "official", asOf: "UQ端末体系表 2026年11月26日版", finalNew: 95253, finalChange: 60000 },
  { name: "iPhone17e 512", price: 186800, src: "official", asOf: "UQ端末体系表 2026年11月26日版", finalNew: 115000, finalChange: 90000 },
  { name: "iPhone15 128 Reuse C", price: 105200, src: "official", asOf: "UQ端末体系表 2026年11月26日版", finalNew: 55700, finalChange: 52600 },
  { name: "iPhone15 256 Reuse C", price: 112800, src: "official", asOf: "UQ端末体系表 2026年11月26日版", finalNew: 56400, finalChange: 56400 },
  { name: "iPhone15Pro 128 Reuse C", price: 123800, src: "official", asOf: "UQ端末体系表 2026年11月26日版", finalNew: 61900, finalChange: 61900 },
  { name: "iPhone15Pro 256 Reuse C", price: 135800, src: "official", asOf: "UQ端末体系表 2026年11月26日版", finalNew: 67900, finalChange: 67900 },
  { name: "motorola edge 60 MOG02", price: 36800, src: "official", asOf: "UQ端末体系表 2026年11月26日版", finalNew: 14753, finalChange: 14753 },
  { name: "Google Pixel 9a 128GB", price: 72800, src: "official", asOf: "UQ端末体系表 2026年11月26日版", finalNew: 44853, finalChange: 27700 },
  { name: "OPPO A5 5G OPG06", price: 22001, src: "official", asOf: "UQ端末体系表 2026年11月26日版", finalNew: 5454, finalChange: 5454 },
  { name: "iPhone14ProX 128 ReuseAC", price: 119000, src: "official", asOf: "UQ端末体系表 2026年11月26日版", finalNew: 64000, finalChange: 64000 },
  { name: "iPhone14ProX 256 ReuseAC", price: 131000, src: "official", asOf: "UQ端末体系表 2026年11月26日版", finalNew: 70500, finalChange: 70500 },
  { name: "iPhone14X 128 ReuseAC", price: 95700, src: "official", asOf: "UQ端末体系表 2026年11月26日版", finalNew: 51653, finalChange: 51653 },
  { name: "iPhone14X 256 ReuseAC", price: 109000, src: "official", asOf: "UQ端末体系表 2026年11月26日版", finalNew: 58400, finalChange: 58400 },
  { name: "iPhoneSE3X 128 ReuseAC", price: 54000, src: "official", asOf: "UQ端末体系表 2026年11月26日版", finalNew: 26453, finalChange: 26453 },
  { name: "iPhoneSE3X 64 ReuseAC", price: 47000, src: "official", asOf: "UQ端末体系表 2026年11月26日版", finalNew: 24953, finalChange: 24953 },
  { name: "iPhone16 128", price: 146000, src: "official", asOf: "UQ端末体系表 2026年11月26日版", finalNew: 96453, finalChange: 78100 },
  { name: "iPhone16 256", price: 169500, src: "official", asOf: "UQ端末体系表 2026年11月26日版", finalNew: 99000, finalChange: 99000 },
  { name: "iPhone16 512", price: 209700, src: "official", asOf: "UQ端末体系表 2026年11月26日版", finalNew: 122500, finalChange: 122500 },
  { name: "OPPO Reno13 A OPG05", price: 31900, src: "official", asOf: "UQ端末体系表 2026年11月26日版", finalNew: 9853, finalChange: 6600 },
  { name: "BASIO active3 KYG04", price: 49800, src: "official", asOf: "UQ端末体系表 2026年11月26日版", finalNew: 27753, finalChange: 10100 },
  { name: "iPhone16e 128", price: 112800, src: "official", asOf: "UQ端末体系表 2026年11月26日版", finalNew: 74253, finalChange: 74253 },
  { name: "iPhone16e 256", price: 129800, src: "official", asOf: "UQ端末体系表 2026年11月26日版", finalNew: 84700, finalChange: 85753 },
  { name: "iPhone16e 512", price: 167800, src: "official", asOf: "UQ端末体系表 2026年11月26日版", finalNew: 104900, finalChange: 104900 },
  { name: "らくらくスマートフォン Lite FCG03", price: 32800, src: "official", asOf: "UQ端末体系表 2026年11月26日版", finalNew: 10753 },
  { name: "iPhone14 128 Reuse C", price: 95700, src: "official", asOf: "UQ端末体系表 2026年11月26日版", finalNew: 51653, finalChange: 51653 },
  { name: "iPhone14 256 Reuse C", price: 109000, src: "official", asOf: "UQ端末体系表 2026年11月26日版", finalNew: 58400, finalChange: 58400 },
  { name: "iPhone14Pro 128 Reuse C", price: 119000, src: "official", asOf: "UQ端末体系表 2026年11月26日版", finalNew: 64000, finalChange: 64000 },
  { name: "iPhone14Pro 256 Reuse C", price: 131000, src: "official", asOf: "UQ端末体系表 2026年11月26日版", finalNew: 70500, finalChange: 70500 },
  { name: "Galaxy A25 5G SCG33", price: 22001, src: "official", asOf: "UQ端末体系表 2026年11月26日版", finalNew: 5454, finalChange: 3254 },
  { name: "AQUOS sense9 SHG14", price: 64900, src: "official", asOf: "UQ端末体系表 2026年11月26日版" },
  { name: "Google Pixel 8a", price: 63000, src: "official", asOf: "UQ端末体系表 2026年11月26日版" },
  { name: "arrows We2 FCG02", price: 22001, src: "official", asOf: "UQ端末体系表 2026年11月26日版", finalNew: 5454, finalChange: 3254 },
  { name: "iPhoneSE3 128 ReuseC", price: 54000, src: "official", asOf: "UQ端末体系表 2026年11月26日版", finalNew: 26453, finalChange: 26453 },
  { name: "iPhoneSE3 64 ReuseC", price: 47000, src: "official", asOf: "UQ端末体系表 2026年11月26日版", finalNew: 24953, finalChange: 24953 },
  { name: "Xperia 10 VI SOG14", price: 74800, src: "official", asOf: "UQ端末体系表 2026年11月26日版", finalNew: 35010, finalChange: 35010 },
  { name: "Redmi Note 13Pro XIG05", price: 36400, src: "official", asOf: "UQ端末体系表 2026年11月26日版", finalNew: 14353, finalChange: 14353 },
  { name: "BASIO active2 SHG12", price: 41800, src: "official", asOf: "UQ端末体系表 2026年11月26日版", finalNew: 6600, finalChange: 6600 },
  { name: "iPhone13mini 128 ReuseC", price: 61000, src: "official", asOf: "UQ端末体系表 2026年11月26日版", finalNew: 33453, finalChange: 33453 },
  { name: "iPhone13mini 256 ReuseC", price: 69000, src: "official", asOf: "UQ端末体系表 2026年11月26日版", finalNew: 38200, finalChange: 38200 },
  { name: "iPhone13 128 Reuse C", price: 70000, src: "official", asOf: "UQ端末体系表 2026年11月26日版", finalNew: 36953, finalChange: 36953 },
  { name: "iPhone13 256 Reuse C", price: 77000, src: "official", asOf: "UQ端末体系表 2026年11月26日版", finalNew: 40700, finalChange: 40700 },
  { name: "iPhone13Pro 128 Reuse C", price: 86000, src: "official", asOf: "UQ端末体系表 2026年11月26日版", finalNew: 45300, finalChange: 45300 },
  { name: "iPhone13Pro 256 Reuse C", price: 92000, src: "official", asOf: "UQ端末体系表 2026年11月26日版", finalNew: 49100, finalChange: 49100 },
  { name: "Xiaomi 13T XIG04", price: 65000, src: "official", asOf: "UQ端末体系表 2026年11月26日版" },
  { name: "Redmi 12 5G XIG03", price: 22001, src: "official", asOf: "UQ端末体系表 2026年11月26日版", finalNew: 5454, finalChange: 5454 },
];

/** 区分ごとの機種一覧(UQスマホはUQ取扱機種) */
export const devicesFor = (mode: string): (Device | { header: string })[] => (brandOfMode(mode) === "UQ" ? UQ_DEVICES : DEVICES);
export const findDevice = (mode: string, name: string): Device | undefined =>
  devicesFor(mode).find((x): x is Device => "name" in x && x.name === name);

/** 分割支払金の方式(写真のプルダウン) */
export const PAYMENT_PROGRAMS = ["スマトク+", "通常割賦"] as const;
export type PaymentProgram = (typeof PAYMENT_PROGRAMS)[number];

/** 分割回数(写真のプルダウン) */
export const PAYMENT_COUNTS = [0, 12, 24, 36, 48, 72] as const; // 0 = 一括
/** スマトク+ は 24回固定 */
export const SMATOKU_COUNT = 24;
/** スマトク+ の最終回(25ヵ月目の返却を前提にした残価)= 機種代金の50%。公式価格4機種で一致を確認 */
export const SMATOKU_RESIDUAL_RATE = 0.5;

export const CONTRACT_FEE = 4950; // 写真:契約事務手数料 4,950円

// ---------------------------------------------------------------- 料金プラン

export type PlanKind = "moneykatsu" | "valuelink" | "maxplus" | "u18" | "u12" | "senior" | "mini" | "uq-tokutoku2" | "uq-komikomi";

export type Plan = {
  id: string;
  name: string;
  /** 割引の出し分けに使うプラン種別 */
  kind: PlanKind;
  /** au / UQ */
  brand: "au" | "UQ";
  /** 通話オプション別の月額。キー=通話オプション名。null=未確認 */
  price: Record<string, number | null>;
  /** プランに含まれるオプション(画面の「オプションサービス」に自動表示) */
  includedOptions: string[];
  src: Src;
};

/** 通話オプション名(au + UQ)。プランごとに選べるものは plan.price にキーがあるものだけ */
export const CALL_OPTIONS = ["オプション無し", "通話定額ライト2", "通話定額2", "通話パック60", "通話放題ライト", "通話放題"] as const;
export const AU_CALL_OPTIONS = ["オプション無し", "通話定額ライト2", "通話定額2"] as const;

const MONEKATSU2_INCLUDED = [
  "Pontaパス(プランに含む)",
  "au Starlink Direct(プランに含む)",
  "au 5G Fast Lane(プランに含む)",
  "au 海外放題 毎月15日分無料(プランに含む)",
  "地震の備えサポート(プランに含む)",
];

function planKindOf(name: string): PlanKind {
  if (name.includes("マネ活2")) return "moneykatsu";
  if (name.startsWith("auバリューリンクプラン")) return "valuelink";
  if (name.startsWith("使い放題MAX+")) return "maxplus";
  if (name.startsWith("スマホミニ")) return "mini";
  if (name.startsWith("U12")) return "u12";
  if (name.startsWith("U18")) return "u18";
  return "senior";
}

/** バリューリンクプラン(マネ活なし)に含まれるオプション。au公式ページの「コミコミ」のうち、オプション欄の名前が確認できているもの */
const VALUELINK_INCLUDED = [
  "Pontaパス(プランに含む)",
  "au Starlink Direct(プランに含む)",
  "au 5G Fast Lane(プランに含む)",
  "au 海外放題 毎月15日分無料(プランに含む)",
];

/**
 * プランに含むオプションを外したときに、月額から下がる額。
 * バリューリンク/バリューリンクマネ活では、Pontaパスを外しても月額は下がらない(カワジャン氏が実機で確認)。
 * 他のオプションも下がる額が確認できていないため、すべて null(外しても金額は変わらない)。
 */
export const INCLUDED_REMOVAL: Record<string, number | null> = {
  "Pontaパス(プランに含む)": null,
  "au Starlink Direct(プランに含む)": null,
  "au 5G Fast Lane(プランに含む)": null,
  "au 海外放題 毎月15日分無料(プランに含む)": null,
  "地震の備えサポート(プランに含む)": null,
};

/**
 * 1GB以下利用時割引(▲1,650円)は、割引サービスではなく「(〜1GB)」のプランとして選ぶ(実機の画面どおり)。
 * 対象は、auバリューリンクプラン・使い放題MAX+(エンタメパック付きも同様)。マネ活2系は対象外(参考資料 2026-12-17)。
 * 例: バリューリンク 8,008→(〜1GB) 6,358 → 割引適用後 3,828円(参考資料と一致)
 */
const ONE_GB_DISCOUNT = 1650;
function withOneGb(rows: [string, number | null, boolean][]): [string, number | null, boolean][] {
  const extra = rows
    .filter(([name, base]) => base != null && (planKindOf(name) === "valuelink" || planKindOf(name) === "maxplus"))
    .map<[string, number | null, boolean]>(([name, base, callOk]) => [`${name}(〜1GB)`, (base as number) - ONE_GB_DISCOUNT, callOk]);
  return [...rows, ...extra];
}

/** 料金プラン一覧。価格が確認できたのは マネ活2 だけ。ほかは選べるが月額は手入力 */
export const PLANS: Plan[] = [
  {
    id: "valuelink-moneykatsu2",
    name: "auバリューリンク マネ活2",
    kind: "moneykatsu",
    brand: "au",
    // 無し=9,328(公式) / ライト2=10,208(写真) / 通話定額2=9,328+1,980(公式の通話オプション料金)
    price: { オプション無し: 9328, 通話定額ライト2: 10208, 通話定額2: 11308 },
    includedOptions: MONEKATSU2_INCLUDED,
    src: "photo",
  },
  // 以下は au公式「受付中料金プランについて」(掲載日2026年11月30日)の月額(税込・通話オプション無し)。
  // 通話定額ライト2=+880円 / 通話定額2=+1,980円(auの通話オプション公式ページ)。含まれるオプションは未確認なので空。
  ...withOneGb(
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
      // 以下は参考資料「au 料金プラン・オプション・割引 総合一覧」(2026-12-16)より。既存プランと同じ料金体系で金額が一致するもののみ。公式での再確認は未
      ["auバリューリンクプラン Netflixパック", 9207, true],
      ["auバリューリンク マネ活2 Netflixパック", 10527, true],
      ["使い放題MAX+", 7788, true],
      ["使い放題MAX+ with Amazonプライム", 8657, true],
      ["使い放題MAX+ Netflixパック", 8987, true],
      ["使い放題MAX+ Netflixパック(P)", 9086, true],
      ["使い放題MAX+ ドラマ・バラエティパック", 9658, true],
      ["使い放題MAX+ DAZNパック", 10758, true],
      ["使い放題MAX+ ALL STARパック", 11836, true],
      ["使い放題MAX+ マネ活2 with Amazonプライム", 9977, true],
      ["使い放題MAX+ マネ活2 Netflixパック", 10307, true],
      ["使い放題MAX+ マネ活2 Netflixパック(P)", 10406, true],
      ["使い放題MAX+ マネ活2 ドラマ・バラエティパック", 10978, true],
      ["使い放題MAX+ マネ活2 DAZNパック", 12078, true],
      ["スマホミニプラン+ (〜1GB)", 4928, false],
      ["スマホミニプラン+ (1GB超〜3GB)", 6578, false],
      ["スマホミニプラン+ (3GB超〜5GB)", 8228, false],
      ["U18バリュープラン (〜3GB)", 2398, false],
      ["U18バリュープラン (3GB超〜20GB)", 4048, false],
    ] as [string, number | null, boolean][],
  ).map<Plan>(([name, base, callOk], i) => ({
    id: `plan-${i}`,
    name,
    brand: "au",
    kind: planKindOf(name),
    price: {
      オプション無し: base,
      通話定額ライト2: base != null && callOk ? base + 880 : null,
      通話定額2: base != null && callOk ? base + 1980 : null,
    },
    includedOptions: planKindOf(name) === "valuelink" ? VALUELINK_INCLUDED : [],
    src: base != null ? "official" : "photo",
  })),
  // UQ mobile(UQ公式 2026年12月確認。通話オプションの料金は未確認なので手入力)
  {
    id: "uq-tokutoku2",
    name: "UQ mobile トクトクプラン2",
    brand: "UQ",
    kind: "uq-tokutoku2",
    // 通話オプションの料金はUQ公式の料金表をまとめた記事(2026年10月時点)より: 通話パック60 660円 / 通話放題ライト 880円 / 通話放題 1,980円(トクトクプラン2)
    price: { オプション無し: 4048, 通話パック60: 4048 + 660, 通話放題ライト: 4048 + 880, 通話放題: 4048 + 1980 },
    includedOptions: [],
    src: "official",
  },
  {
    id: "uq-komikomi-value",
    name: "UQ mobile コミコミプランバリュー",
    brand: "UQ",
    kind: "uq-komikomi",
    // 1回10分以内の国内通話はプランに含む。通話放題は1,100円(同記事)
    price: { オプション無し: 3828, 通話放題: 3828 + 1100 },
    includedOptions: ["Pontaパス(プランに含む)"], // 公式: Pontaパス付き(1回10分以内の国内通話無料も含む)
    src: "official",
  },
  {
    id: "uq-komikomi-oyako",
    name: "UQ mobile コミコミプランバリュー(親子応援プラン)",
    brand: "UQ",
    kind: "uq-komikomi",
    // 35GB+3年間有効の300GB。基本料金はコミコミプランバリューと同じ3,828円(参考資料より。公式の確認はできていない)
    price: { オプション無し: 3828, 通話放題: 3828 + 1100 },
    includedOptions: ["Pontaパス(プランに含む)"],
    src: "derived",
  },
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
  /** UQ mobileだけで選べるオプション(auのプランでは出さない) */
  uqOnly?: boolean;
  src: Src;
};

/** UQ mobileで選べることを公式の発表・説明で確認できたオプションだけ。これ以外(au専用かどうか未確認のもの含む)はUQのプラン選択時は出さない。UQ公式の一覧が取得できなかったため、分かり次第ここへ追加する */
export const UQ_OPTION_IDS: string[] = [
  "kosho", "anshin", "tsukaikata", // 月額は端末・加入時期で変わる(参考資料: 故障紛失ワイド 1,590〜1,790円 / 安心サポートパック Android 1,012円〜・iPhone 1,611円〜)。画面の金額はau共通の値
  "ponta-pass", "amazon", "apple-one", "apple-music", "youtube", "piccoma700",
  "google-basic", "google-std", "google-plus", "google-pro",
  "denwa-kihon-v", "rusuban",
  "uq-warikomi", "uq-sansha", "uq-meiwaku", "uq-zouryo2", "uq-sec", "uq-navi", "uq-mail",
];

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
  // 割込通話・三者通話・迷惑電話撃退・安心ナビはau/UQ共通、他はUQ mobile専用(参考資料2026-12-16。公式での再確認は未)
  { id: "uq-warikomi", name: "割込通話サービス", monthly: 220, src: "derived" },
  { id: "uq-sansha", name: "三者通話サービス", monthly: 220, src: "derived" },
  { id: "uq-meiwaku", name: "迷惑電話撃退サービス", monthly: 110, src: "derived" },
  { id: "uq-zouryo2", name: "増量オプションⅡ(+5GB)", monthly: 550, uqOnly: true, src: "derived" },
  { id: "uq-sec", name: "安心セキュリティセット", monthly: 330, uqOnly: true, src: "derived" },
  { id: "uq-navi", name: "安心ナビ", monthly: 330, src: "derived" },
  { id: "uq-mail", name: "メールサービス(@uqmobile.jp)", monthly: 220, uqOnly: true, src: "derived" },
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
  { id: "netflix-std-bundle", name: "Netflix(スタンダード)(バンドルプラン用)", monthly: 890, src: "photo" },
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

export type Discount = {
  id: string;
  name: string;
  monthly: number;
  /** 同じ group の割引はどれか1つだけ選べる */
  group?: string;
  src: Src;
};
export const DEFAULT_DISCOUNT_ID = "smart-value";

const OFFICIAL = "official" as const;

/** UQ親子応援割: 5〜18歳の利用者とその家族が対象。加入翌月から最大12カ月、月1,100円引き。5GB以下割引とは併用不可(出典: k-tai.watch.impress.co.jp 2026-11-18) */
const UQ_OYAKO = { id: "uq-oyako", name: "UQ親子応援割", monthly: 1100, group: "uq-5gb-oyako", src: "official" as const };

/**
 * プランごとに使える割引サービスと金額(au・UQ公式。税込)。
 * - マネ活系は家族割プラス等と併用できない場合があるため、スマートバリューだけ(写真どおり)
 * - シニアバリュー: スマートバリュー1,100円 と auじぶん銀行お支払い割220円(au公式の料金例 4,048→2,728円で確認)
 */
export function discountsFor(plan: Plan | undefined): Discount[] {
  const smart: Discount = { id: "smart-value", name: "auスマートバリュー", monthly: 1100, src: "photo" };
  const aupay = (monthly: number): Discount => ({ id: "aupay-card", name: "au PAY カードお支払い割", monthly, src: OFFICIAL });
  const family = (two: number, three: number): Discount[] => [
    { id: "family-2", name: "家族割プラス(2人)", monthly: two, group: "family", src: OFFICIAL },
    { id: "family-3", name: "家族割プラス(3人以上)", monthly: three, group: "family", src: OFFICIAL },
  ];
  switch (plan?.kind) {
    case undefined:
      return [smart];
    case "moneykatsu":
      // スマートバリュー スタート割: 対象のマネ活2系プラン、翌月から12カ月間(参考資料。公式での再確認は未)。スマートバリューと併せて使えるかは未確認
      return [smart, { id: "smart-start", name: "auスマートバリュー スタート割(12カ月間)", monthly: 1650, src: "derived" }];
    case "valuelink":
    case "maxplus":
      return [smart, ...family(660, 1210), aupay(220)];
    case "mini":
      // スマホミニプラン+: 割引適用後 2,398 / 4,048 / 5,698円(各プランから2,530円引き=スマートバリュー1,100+家族割3人以上1,210+カード割220)
      return [smart, ...family(660, 1210), aupay(220)];
    case "u18":
      return [{ ...smart, monthly: 550 }, ...family(220, 550), aupay(220)];
    case "u12":
      return [{ id: "u12-family", name: "U12家族割", monthly: 1100, src: OFFICIAL }, aupay(220)];
    case "uq-tokutoku2":
      return [
        { id: "uq-home", name: "自宅セット割", monthly: 1100, group: "uq-set", src: OFFICIAL },
        { id: "uq-family", name: "家族セット割", monthly: 550, group: "uq-set", src: OFFICIAL },
        // 月のデータ利用量が5GB以下の月だけ引かれる(UQ公式の料金例: 自宅セット割 5GB以下 1,628円 / 家族セット割 5GB以下 2,178円)
        { id: "uq-5gb", name: "データ利用量5GB以下割引", monthly: 1100, group: "uq-5gb-oyako", src: OFFICIAL },
        UQ_OYAKO,
        // 通話放題を付けた60歳以上の方が対象(通話放題 1,980→880円)
        { id: "uq-60", name: "60歳以上通話割(通話放題のとき)", monthly: 1100, src: "derived" },
        aupay(220),
      ];
    case "senior":
      return [smart, { id: "jibun-bank", name: "auじぶん銀行お支払い割", monthly: 220, src: OFFICIAL }];
    case "uq-komikomi":
      // UQコミコミおトク割: 新規加入から最大13カ月(au PAY ゴールドカードなら14カ月目以降も継続)。出典: k-tai.watch.impress.co.jp 2026-06-22 / ascii.jp
      return [{ id: "uq-otoku", name: "UQコミコミおトク割", monthly: 660, src: OFFICIAL }, UQ_OYAKO];
  }
}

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
  /** 機種変更のときだけ選べる(MNP・新規・番号移行では出さず、金額にも入れない) */
  onlyChange?: boolean;
  /** 対象ブランドが決まっているものだけ指定する(未指定=au・UQどちらでも出る)。適用条件に合うものだけ表示する */
  brand?: "au" | "UQ";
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
  { id: "dev-zutto", tab: "CP(端末値引き)", title: "ずっとauでありがとう割", detail: "(端末代金5,500円お値引き) ※適用条件有", monthlyBenefit: null, deviceBenefit: 5500, onlyChange: true, src: "photo" },
  { id: "dev-gold", tab: "CP(端末値引き)", title: "機種変更ゴールド割", detail: "(端末代金16,500円お値引き) ※適用条件有", monthlyBenefit: null, deviceBenefit: 16500, onlyChange: true, src: "official" },
  // ---- CP(料金値引き)(名称・内容は写真どおり。金額への反映は訓練版では未対応)
  { id: "cp-bike", tab: "CP(料金値引き)", title: "au自転車サポート(年間コース) 10%OFFキャンペーン", detail: "※適用条件有", monthlyBenefit: null, src: "photo" },
  { id: "cp-amazon", tab: "CP(料金値引き)", title: "Amazonプライムお試しキャンペーン", detail: "600円×最大2ヶ月 ※適用条件有", monthlyBenefit: null, src: "photo" },
  { id: "cp-denki", tab: "CP(料金値引き)", title: "auでんきポイント割引", detail: "電気代の最大5%をポイント還元(Pontaポイント付与)", monthlyBenefit: null, src: "photo" },
  { id: "cp-tsuwa60", tab: "CP(料金値引き)", title: "通話定額割60", detail: "1,100円割引 ※適用条件有", monthlyBenefit: null, brand: "UQ", src: "photo" },
  { id: "cp-netflix", tab: "CP(料金値引き)", title: "Netflixおトク割", detail: "890円×最大5ヶ月 ※適用条件有", monthlyBenefit: null, src: "photo" },
  { id: "cp-start", tab: "CP(料金値引き)", title: "スマホスタート1年割", detail: "1,408円×最大12ヶ月 ※適用条件有", monthlyBenefit: null, brand: "au", src: "photo" },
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
