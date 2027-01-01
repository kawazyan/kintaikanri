import { normName } from "@/lib/billing-terms";
import type { StatementExtra, StatementSnapshot, StatementStaff } from "@/lib/invoice-draft";

// 請求下書きを作り直すとき、前の下書きで「手で直した項目」だけを新しい計算結果に重ねる(純粋関数。DBは触らない)。
// 手で直したかどうかは、前の下書きに残した「自動計算の元の値(baseline)」と今の値の違いで判定する。
// 直していない項目は、新しい計算結果(最新のシフト・打刻)を使う。

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const sameDates = (a: string[], b: string[]) => same([...a].sort(), [...b].sort());

export type MergeResult = { staff: StatementStaff[]; clientExtras: StatementExtra[]; notes: string[] };

export function mergeCarryOver(
  fresh: { staff: StatementStaff[]; clientExtras: StatementExtra[] },
  prev: StatementSnapshot
): MergeResult {
  const notes: string[] = [];
  const baseline = prev.baseline;
  if (!baseline) {
    notes.push("前の下書きは旧形式のため、金額・稼働日・稼働店舗・共通項目の修正は引き継げませんでした（追加したスタッフ、宛名・件名・備考は引き継ぎ済み）。");
    return { staff: fresh.staff, clientExtras: fresh.clientExtras, notes };
  }

  const key = (x: { name: string; section?: string }) => `${normName(x.name)}|${x.section ?? ""}`;
  const staff = fresh.staff.map((f) => {
    // 同じ人の行が複数あるときは、稼働日のある行を元にする(稼働日のない行は、手で足した前の月の分など)。
    const rows = prev.staff.filter((x) => key(x) === key(f));
    const p = rows.find((x) => x.dates.length) ?? rows[0];
    const b = baseline.staff.find((x) => normName(x.name) === normName(f.name) && ((x as { section?: string }).section ?? "") === (f.section ?? ""));
    if (!p || !b) return f;
    const out: StatementStaff = { ...f };
    const carried: string[] = [];

    if (!sameDates(p.dates, b.dates)) {
      out.dates = [...p.dates].sort();
      out.days = out.dates.length;
      out.dayPlaces = { ...(f.dayPlaces ?? {}), ...(p.dayPlaces ?? {}) };
      carried.push("稼働日");
    }
    // 稼働日ごとの店舗: 手で直した日だけ上書きする。
    const placeEdits = Object.entries(p.dayPlaces ?? {}).filter(([d, v]) => (b.dayPlaces?.[d] ?? "") !== v && out.dates.includes(d));
    if (placeEdits.length) {
      out.dayPlaces = { ...(out.dayPlaces ?? {}), ...Object.fromEntries(placeEdits) };
      carried.push("稼働店舗");
    }
    if (carried.length) {
      const dp = out.dayPlaces ?? {};
      out.dayPlaces = Object.fromEntries(out.dates.flatMap((d) => (dp[d] ? [[d, dp[d]]] : [])));
      const places = [...new Set(out.dates.map((d) => out.dayPlaces?.[d]).filter((x): x is string => !!x))];
      if (places.length) out.places = places;
    }
    if (p.serviceExTax !== b.serviceExTax || p.serviceCalc !== b.serviceCalc) {
      out.serviceExTax = p.serviceExTax;
      out.serviceCalc = p.serviceCalc;
      carried.push("業務委託費");
    }
    if (!same(p.travel, b.travel)) {
      out.travel = p.travel;
      carried.push("交通費");
    }
    if (carried.length) notes.push(`${f.name}さん: 前の下書きで直した「${carried.join("・")}」を引き継ぎました。`);
    return out;
  });

  // 手で足した行(稼働日がなく、自動計算の元の値にない行。例: 前の月の分)は、そのまま引き継ぐ。同じ人の行があれば、その下に置く。
  const inBaseline = baseline.staff.filter((x) => !x.dates.length).map((x) => key(x as { name: string; section?: string }));
  for (const p of prev.staff) {
    if (p.dates.length || p.manual) continue;
    const i = inBaseline.indexOf(key(p));
    if (i >= 0) {
      inBaseline.splice(i, 1);
      continue;
    }
    const at = staff.map(key).lastIndexOf(key(p));
    staff.splice(at < 0 ? staff.length : at + 1, 0, p);
    notes.push(`${p.name}さん: 前の下書きで足した行を引き継ぎました。`);
  }

  for (const p of prev.staff) {
    if (!staff.some((x) => normName(x.name) === normName(p.name) && (x.section ?? "") === (p.section ?? ""))) {
      notes.push(`前の下書きにいた${p.name}さんは、今回の計算には含まれませんでした（稼働実績・契約を確認してください）。`);
    }
  }

  let clientExtras = fresh.clientExtras;
  if (!same(prev.clientExtras ?? [], baseline.clientExtras ?? [])) {
    clientExtras = prev.clientExtras ?? [];
    notes.push("共通の項目（新幹線代・広告費など）は、前の下書きで直した内容を引き継ぎました。");
  }
  return { staff, clientExtras, notes };
}
