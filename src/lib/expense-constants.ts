// 経費精算の定数と計算(画面側でも使うため、DBを読まない部品だけ置く)

export const TRANSPORT_TYPES = [
  { value: "GASOLINE", label: "ガソリン（自家用車）", receipt: false },
  { value: "BUS", label: "バス", receipt: true },
  { value: "TRAIN", label: "電車", receipt: true },
  { value: "SUBWAY", label: "地下鉄", receipt: true },
  { value: "SHINKANSEN", label: "新幹線", receipt: true },
  { value: "PLANE", label: "飛行機", receipt: true },
  { value: "TAXI", label: "タクシー", receipt: true },
  { value: "PARKING", label: "駐車場", receipt: true },
  { value: "HIGHWAY", label: "高速", receipt: true },
  { value: "HIGHWAY_BUS", label: "高速バス", receipt: true },
  { value: "OTHER", label: "その他（手入力）", receipt: true },
  { value: "NONE", label: "交通費なし", receipt: false },
] as const;

export type TransportType = (typeof TRANSPORT_TYPES)[number]["value"];

export const GASOLINE_YEN_PER_KM = 10; // ガソリン代 1kmあたりの単価

export function transportLabel(v: string | null | undefined) {
  if (v === "OTHER") return "その他";
  return TRANSPORT_TYPES.find((t) => t.value === v)?.label ?? "—";
}

// 品目つきの表示名(事前登録の品目・「その他」の手入力名があればそれを付ける)
export function expenseItemText(x: { transportType: string | null; itemLabel?: string | null }) {
  const t = transportLabel(x.transportType);
  return x.itemLabel ? `${x.itemLabel}（${t}）` : t;
}

// 管理者が事前に登録する品目の交通手段(ガソリン・交通費なし・その他は除く)
export const PRESET_TRANSPORT_TYPES = TRANSPORT_TYPES.filter((t) => !["GASOLINE", "NONE", "OTHER"].includes(t.value));

export type ExpensePresetOption = { id: string; label: string; transportType: string; oneWayAmount: number };

// 領収書が必要か(ガソリンは距離から自動計算なので不要。交通費なしも不要。宿泊費・その他経費は必要)
export function receiptRequired(category: string, transportType: string | null | undefined) {
  if (category !== "TRAVEL") return true;
  return TRANSPORT_TYPES.find((t) => t.value === transportType)?.receipt ?? true;
}

export function tripMultiplier(tripType: string | null | undefined) {
  return tripType === "ROUND" ? 2 : 1;
}

// ガソリン代 = 1kmあたり10円 × 片道の距離 × (往復なら2)
export function gasolineAmount(oneWayKm: number, tripType: string | null | undefined) {
  return Math.round(GASOLINE_YEN_PER_KM * oneWayKm * tripMultiplier(tripType));
}

