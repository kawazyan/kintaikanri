// 署名欄・押印欄の位置。ページ左上を(0,0)、右下を(1,1)とした割合で持つ(画面の大きさに依存しない)。
export type FieldKey = "ownSeal" | "partnerSign" | "partnerSeal";
export type Field = { page: number; x: number; y: number };
export type Fields = Record<FieldKey, Field>;

export type Party = { contactName: string; contactPhone: string; name: string; representative?: string; postalCode: string; address: string; phone: string; emails: string[] };
export const partyOf = (json: unknown) => (json as { party?: Party } | null)?.party ?? null;
// 相手の情報を相手が入力する場合に、本文を作り直すための内容
export type Draft = { key: string; values: Record<string, string>; byPartner: boolean };
export const draftOf = (json: unknown) => (json as { tpl?: Draft } | null)?.tpl ?? null;
export const emailList = (s: string | null) => (s ?? "").split(",").map((x) => x.trim()).filter(Boolean);

export const FIELD_INFO: Record<FieldKey, { label: string; w: number; h: number }> = {
  ownSeal: { label: "自社の押印", w: 0.11, h: 0.078 },
  partnerSign: { label: "取引先の署名", w: 0.32, h: 0.06 },
  partnerSeal: { label: "取引先の押印", w: 0.11, h: 0.078 },
};

export function parseFields(json: unknown): Fields | null {
  const v = json as Partial<Record<FieldKey, Field>> | null;
  if (!v) return null;
  const ok = (Object.keys(FIELD_INFO) as FieldKey[]).every((k) => {
    const f = v[k];
    return f && Number.isInteger(f.page) && f.page >= 0 && f.x >= 0 && f.x <= 1 && f.y >= 0 && f.y <= 1;
  });
  return ok ? (v as Fields) : null;
}
