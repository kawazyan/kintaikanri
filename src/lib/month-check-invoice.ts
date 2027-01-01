// 打刻の回答を反映したあと、請求下書きをどうするかの判断と知らせの文(純粋な関数)。
import type { StatementSnapshot } from "./invoice-draft";

export type InvoiceAction = { kind: "CREATE" } | { kind: "REBUILD" } | { kind: "WAIT"; waiting: string[] } | { kind: "MANUAL"; reason: string };

// latest はその取引先・月の稼働分の最新の請求(店舗指定なし)。waiting は回答がそろっていない人。
export function decideInvoiceAction(latest: { status: string; statement: StatementSnapshot | null } | null, waiting: string[]): InvoiceAction {
  if (!latest) return waiting.length ? { kind: "WAIT", waiting } : { kind: "CREATE" };
  if (latest.status === "APPROVED") return { kind: "MANUAL", reason: "承認済みのため、そのままにしています" };
  if (latest.status !== "DRAFT") return { kind: "MANUAL", reason: "送付済みのため、直すときは訂正版を作ってください" };
  const s = latest.statement;
  // 作り直すと引き継げない手直しがある下書きは、消さない。
  if (!s?.baseline || s.manualLines?.length || s.taxRounding || s.extrasNote) {
    return { kind: "MANUAL", reason: "手で作った内容が消えるため、そのままにしています" };
  }
  return { kind: "REBUILD" };
}

// 作り直した結果に、前の下書きにいた人や人ごとの経費が残っていなければ、その名前を返す(あれば前の下書きを残す)。
export function lostInRebuild(before: StatementSnapshot, after: StatementSnapshot): string[] {
  const key = (x: { name: string; section?: string }) => `${x.name}|${x.section ?? ""}`;
  const next = new Map(after.staff.map((x) => [key(x), x]));
  return [...new Set(before.staff.filter((x) => {
    const n = next.get(key(x));
    return !n || (x.extras?.length ?? 0) > (n.extras?.length ?? 0);
  }).map((x) => x.name))];
}

export function invoiceNotice(yearMonth: string, lines: string[], url: string): string {
  return [`【請求書の下書き】${Number(yearMonth.slice(5))}月分`, ...lines.map((l) => `・${l}`), "", "送る前に内容を確認してください", "▼", url].join("\n");
}
