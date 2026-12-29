// 請求書PDFの文字から、取引先・金額(税込)・支払期限を拾う(AIは使わない)。
// 迷う場合(候補が複数など)は null にして、管理者が手で入力する。

export type ParsedInvoice = { vendorName: string | null; amount: number | null; dueDate: string | null; registrationNo: string | null };

const unique = <T>(list: T[]) => (new Set(list).size === 1 ? list[0] : null);
const squash = (s: string) => s.replace(/\s+/g, "");

function amountsIn(text: string): number[] {
  const out: number[] = [];
  for (const m of text.matchAll(/([¥\\]\s*)?(?<![\d,.\-/])(\d{1,3}(?:,\d{3})+|\d+)(?![\d,.%/年月日]|-\d)(\s*円)?-?/g)) {
    const marked = Boolean(m[1] || m[3]) || m[2].includes(",");
    const n = Number(m[2].replaceAll(",", ""));
    if (marked && n > 0 && n <= 2_000_000_000) out.push(n);
  }
  return out;
}

function findAmount(lines: string[]): number | null {
  const groups = [
    /(ご請求金額|請求金額|ご請求額|請求額|お支払い?金額)/,
    /(税込合計|合計金額|合計[(]税込[)]|^合計|\t合計)/,
  ];
  for (const re of groups) {
    const found: number[] = [];
    lines.forEach((line, i) => {
      // キーワード中の空白を無視するため、区切り(タブ)以外の空白を詰める
      const compact = line.replace(/[^\S\t]+/g, "");
      const hit = compact.match(re);
      if (!hit || /(小計|税抜)/.test(compact)) return;
      let nums = amountsIn(compact.slice(hit.index! + hit[0].length));
      // 次の行は「金額だけの行」のときに限る(小計など別の項目の数字を拾わない)
      if (!nums.length && lines[i + 1] && /^[¥\\]?[\d,]+円?-?$/.test(lines[i + 1].replace(/\s+/g, ""))) nums = amountsIn(lines[i + 1].replace(/[^\S\t]+/g, ""));
      if (nums.length === 1) found.push(nums[0]);
    });
    if (found.length) return unique(found);
  }
  return null;
}

function datesIn(text: string): string[] {
  const out: string[] = [];
  for (const m of squash(text).matchAll(/(?:(令和)(\d{1,2}|元)年|(20\d{2})[年/.\-])(\d{1,2})[月/.\-](\d{1,2})日?/g)) {
    const y = m[1] ? 2018 + (m[2] === "元" ? 1 : Number(m[2])) : Number(m[3]);
    const mo = Number(m[4]);
    const d = Number(m[5]);
    const date = new Date(Date.UTC(y, mo - 1, d));
    if (date.getUTCMonth() === mo - 1 && date.getUTCDate() === d) out.push(date.toISOString().slice(0, 10));
  }
  return out;
}

function findDueDate(lines: string[]): string | null {
  const found: string[] = [];
  lines.forEach((line, i) => {
    const compact = squash(line);
    const hit = compact.match(/(お?支払い?(期限|期日)|お?振込み?(期限|期日))/);
    if (!hit) return;
    let dates = datesIn(compact.slice(hit.index! + hit[0].length));
    if (!dates.length && lines[i + 1]) dates = datesIn(lines[i + 1]);
    if (dates.length) found.push(dates[0]);
  });
  return unique(found);
}

const CORP = "(?:株式会社|合同会社|有限会社)";

function findVendor(lines: string[]): string | null {
  const found: string[] = [];
  for (const line of lines) {
    for (const segment of line.split("\t")) {
      const s = segment.trim();
      if (!new RegExp(CORP).test(s)) continue;
      // 宛先(当社)・振込先の行は除く
      if (/(御中|銀行|口座|名義|支店|JOYXSEED|ジョイシード|K\s*\.?\s*J(?![A-Za-z])|ケイ\s*・?\s*ジェイ)/i.test(s)) continue;
      const name = s.replace(/^(会社名|発行元|請求元|発行者|社名)\s*[:]?\s*/, "").trim();
      if (name.length <= 40 && !/[。、:]/.test(name) && name.replace(new RegExp(CORP), "").trim()) found.push(name);
    }
  }
  return unique(found);
}

function findRegNo(lines: string[]): string | null {
  return unique(lines.flatMap((l) => [...l.matchAll(/(?<![A-Za-z])T[ -]?\d(?:[ -]?\d){12}(?![ -]?\d)/g)].map((m) => m[0].replace(/[ -]/g, ""))));
}

export function parseInvoiceText(text: string): ParsedInvoice {
  const lines = text.normalize("NFKC").split("\n").map((l) => l.trim()).filter(Boolean);
  return { vendorName: findVendor(lines), amount: findAmount(lines), dueDate: findDueDate(lines), registrationNo: findRegNo(lines) };
}
