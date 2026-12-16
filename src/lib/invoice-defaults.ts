// 請求書テンプレート(K.J 請求書テンプレート.xlsx)の固定文言。
export const INVOICE_REGISTRATION_NUMBER = "T0000000000000"; // デモ用の架空の番号

// 請求書の振込先(PDFでは表にして表示する。備考欄の文章には入れない)。
export const INVOICE_BANK = {
  // デモ用の架空の口座
  bank: "デモ銀行",
  branch: "サンプル支店",
  accountType: "普通",
  accountNumber: "0000000",
  accountHolder: "カ）デモ",
};

// 「振込先情報・備考」欄の既定文(テンプレートのとおり)。請求ごとに修正画面で変更できる。
export const DEFAULT_INVOICE_NOTE = [
  "いつも大変お世話になっております。",
  "",
  "請求内訳書は別途添付いたします。",
  "※お振込み手数料は御社ご負担にてお願いいたします。",
].join("\n");

export const defaultSubject = (yearMonth: string) => {
  const [y, m] = yearMonth.split("-").map(Number);
  return `${y}年${m}月請求に関して`;
};

// 稼働月(YYYY-MM)の月末日(YYYY-MM-DD)。請求書の発行日はこの日付にする。
export function monthEndOf(yearMonth: string) {
  const [y, m] = yearMonth.split("-").map(Number);
  const d = new Date(Date.UTC(y, m, 0));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
}

// 発行日(JST日付 YYYY-MM-DD)の翌月末日(YYYY-MM-DD)。
export function nextMonthEnd(issueDate: string) {
  const [y, m] = issueDate.split("-").map(Number);
  const d = new Date(Date.UTC(y, m + 1, 0)); // 翌月の0日 = 翌月末
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
}

// メールアドレスの区切り(カンマ・セミコロン・読点・空白・改行)で分ける。
export function splitEmails(raw: string | null | undefined) {
  return (raw ?? "")
    .split(/[,;、\s]+/)
    .map((x) => x.trim())
    .filter(Boolean);
}

// この請求書の送信先: 請求書ごとに手入力した宛先があればそれを使い、なければ取引先に登録した請求用の宛先を使う。
export function resolveInvoiceRecipients(
  manual: string | null | undefined,
  client: { invoiceEmails?: string | null; email?: string | null }
) {
  const typed = [...new Set(splitEmails(manual))];
  return typed.length ? typed : invoiceRecipients(client);
}

// 請求書メールの宛先。請求用の宛先(invoiceEmails)があればそれを、なければ従来の email を使う。重複は除く。
export function invoiceRecipients(client: { invoiceEmails?: string | null; email?: string | null }) {
  const list = splitEmails(client.invoiceEmails);
  return [...new Set(list.length ? list : splitEmails(client.email))];
}
