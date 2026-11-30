import { prisma } from "@/lib/prisma";
import { loadStaffMonthSummaries } from "@/lib/staff-month-summary";
import { invoiceFamilyBase, isExtraInvoice } from "@/lib/invoice-kind";
import type { StatementSnapshot } from "@/lib/invoice-draft";
import { OUTSOURCING_CATEGORY } from "@/lib/company-expense";
import { normName } from "@/lib/billing-terms";
import { staffBillableExTax } from "@/lib/invoice-draft";
import { loadPayeeRows } from "@/lib/referral-payee";
import { computeMonthlyConfirmedList } from "@/lib/earnings";
import { allocateTransfersByMonth } from "@/lib/transfer-allocation";

// 請求書の入金ボタン(入金済/相違有/未入金)がある最初の月。これより前の月は、請求額を入金済みとして数える。
export const PAYMENT_TRACKING_FROM = "2026-10";

// 請求書1通のうち、売上に数える割合(入金ベース)。入金済=1、相違有=入金額÷請求の税込合計、未入金=0。
export function receivedRatio(i: { yearMonth: string; paymentStatus?: string | null; receivedAmount?: number | null; totalInclTax: number }): number {
  if (i.yearMonth < PAYMENT_TRACKING_FROM) return 1;
  if (i.paymentStatus === "PAID") return 1;
  if (i.paymentStatus === "DIFF" && i.receivedAmount != null && i.totalInclTax > 0) return i.receivedAmount / i.totalInclTax;
  return 0;
}

// 請求管理の「月の売上・支払い予定・粗利」。
// 売上 = その月(請求の対象月)の送付済みの請求のうち、入金された分(入金ベース。2026-11-30〜)。訂正版があるときは、送付済みの一番新しい版だけを数える。
//   入金済=請求額 / 相違有=入金額(税込)を税抜に直した額(入金額×税抜÷税込、円未満切り捨て) / 未入金=入れない。
//   2026年9月稼働分以前は入金ボタンがないので、請求額を入金済みとして数える。
// 支払い予定 = スタッフへの報酬＋経費精算(振込関係ページと同じ計算) ＋ 別途報酬(リファラルなど) ＋ 広告費(請求した広告費の行 = Meta への実費) ＋ 外注費(会社経費の「外注費」)。
// 粗利 = 売上(入金ベース・税抜) − 支払い予定。固定費・税金などは含まない。
// 実際の手残り = 売上(入金ベース・税抜) − 支払い済み(スタッフ報酬の振込完了＋リファラルのみの人の振込完了。広告費・外注費は記録がないので含まない)。
export type MonthProfit = {
  yearMonth: string;
  salesExTax: number;
  salesInclTax: number;
  invoiceCount: number;
  staffPay: number; // 金額が決まっている人の合計
  staffPayUnknown: string[]; // 金額が決まっていない人(報酬の目標額が未入力など)
  adCost: number;
  bonus: number; // 別途報酬(リファラル報酬・インセンティブなど。申請中＋承認済み)
  outsourcing: number; // 外注費(会社経費の「外注費」。他社からの請求・税抜)
  payTotal: number;
  grossProfit: number;
  // スタッフ別。sales=請求書のこの人の行(税抜) / earnings=報酬 / expenses=経費 / bonus=別途報酬。pay=null は報酬未確定。
  // 勤怠に登録されていない人の行(外部スタッフなど)と、広告費・外注費は others にまとめる。
  byStaff: { name: string; sales: number; earnings: number | null; expenses: number; bonus: number; gross: number | null }[];
  otherSales: number; // 勤怠のスタッフに当てはまらない売上(外部スタッフ・広告費など)
  billedExTax: number; // 請求ベースの売上(税抜。入金に関係なく全額)
  paidCount: number; // 入金済の請求の件数(9月以前の請求も含む)
  diffCount: number; // 相違有の請求の件数
  unpaidCount: number; // 未入金の請求の件数
  unpaidExTax: number; // 未入金の請求の税抜合計(相違有の差額は含まない)
  receivedInclTax: number; // 入金額の合計(税込)
  paidOut: number; // 支払い済み(振込完了を押した分)
  netCash: number; // 実際の手残り = 売上(入金ベース・税抜) − 支払い済み
};

type SentInvoice = { paymentStatus?: string | null; receivedAmount?: number | null; clientId: string; kind: string; branch: string | null; invoiceNumber: string; revision: number; yearMonth: string; subtotalExTax: number; totalInclTax: number; statement: unknown };

// 同じ請求の系列(取引先・種類・店舗、別途請求は請求番号の系列)ごとに、一番新しい版だけ残す。
export function latestSent<T extends SentInvoice>(rows: T[]): T[] {
  const best = new Map<string, T>();
  for (const r of rows) {
    const key = [r.clientId, r.yearMonth, r.kind, r.branch ?? "", isExtraInvoice(r.kind) ? invoiceFamilyBase(r.invoiceNumber) : ""].join("|");
    const cur = best.get(key);
    if (!cur || r.revision > cur.revision) best.set(key, r);
  }
  return [...best.values()];
}

export function adCostOf(statement: unknown): number {
  const s = statement as StatementSnapshot | null;
  return (s?.clientExtras ?? []).filter((e) => e.store && e.period).reduce((a, e) => a + e.amountExTax, 0);
}

export async function loadMonthProfits(months: string[]): Promise<Map<string, MonthProfit>> {
  const out = new Map<string, MonthProfit>();
  if (!months.length) return out;
  const [sent, staff, outs, comps] = await Promise.all([
    prisma.invoice.findMany({
      where: { yearMonth: { in: months }, sentAt: { not: null }, status: { in: ["FINALIZED", "REISSUED"] } },
      select: { paymentStatus: true, receivedAmount: true, clientId: true, kind: true, branch: true, invoiceNumber: true, revision: true, yearMonth: true, subtotalExTax: true, totalInclTax: true, statement: true },
    }),
    prisma.staff.findMany({
      where: { status: "ACTIVE", excludeFromPayroll: false },
      select: { id: true, name: true, paymentMethod: true, fixedClosingDay: true, fixedPaymentMonthOffset: true, fixedPaymentDay: true },
    }),
    prisma.companyExpense.findMany({ where: { yearMonth: { in: months }, category: OUTSOURCING_CATEGORY }, select: { yearMonth: true, amount: true } }),
    prisma.compensationRequest.findMany({ where: { yearMonth: { in: months }, status: { in: ["SUBMITTED", "APPROVED"] } }, select: { yearMonth: true, staffId: true, amountTaxInclusive: true } }),
  ]);
  const latest = latestSent(sent);
  // リファラルのみの人(松浦・十河)への支払い。稼働月ごとに「別途報酬」に入れる。計算できない月は、金額が決まっていない扱い。
  const payeeRows = await loadPayeeRows().catch(() => []);
  // 申請支払の人の「振込済み」を、古い月の確定受取から順に月へ割り振る(振込関係の画面と同じ充当)。
  const requestStaff = staff.filter((x) => x.paymentMethod === "REQUEST");
  const requestPaid = await Promise.all(
    requestStaff.map(async (x) => {
      const [list, paidRows] = await Promise.all([
        computeMonthlyConfirmedList(x.id),
        prisma.transferRequest.findMany({ where: { staffId: x.id, status: "PAID" }, select: { amount: true } }),
      ]);
      const alloc = allocateTransfersByMonth(list.map((m) => ({ yearMonth: m.yearMonth, confirmed: m.confirmed })), paidRows.reduce((a, t) => a + t.amount, 0), 0);
      return new Map(alloc.rows.map((row) => [row.yearMonth, row.paid]));
    }),
  );
  for (const ym of months) {
    const inv = latest.filter((i) => i.yearMonth === ym);
    const summaries = await loadStaffMonthSummaries(staff, ym);
    let staffPay = 0;
    const unknown: string[] = [];
    for (const s of staff) {
      const m = summaries.get(s.id);
      if (!m) continue;
      if (m.total === null) unknown.push(s.name);
      else staffPay += m.total;
    }
    // 入金ベースの売上。ratio=売上に数える割合(入金済1・相違有=入金額÷税込・未入金0)。
    const ratioOf = new Map(inv.map((i) => [i, receivedRatio(i)]));
    const salesExTaxOf = (i: (typeof inv)[number]) => Math.floor((i.subtotalExTax * (ratioOf.get(i) ?? 0)) + 1e-9);
    const salesExTax = inv.reduce((a, i) => a + salesExTaxOf(i), 0);
    const billedExTax = inv.reduce((a, i) => a + i.subtotalExTax, 0);
    const unpaidInv = inv.filter((i) => (ratioOf.get(i) ?? 0) === 0);
    const diffInv = inv.filter((i) => i.yearMonth >= PAYMENT_TRACKING_FROM && i.paymentStatus === "DIFF" && (ratioOf.get(i) ?? 0) > 0);
    const receivedInclTax = inv.reduce((a, i) => a + (i.yearMonth < PAYMENT_TRACKING_FROM || i.paymentStatus === "PAID" ? i.totalInclTax : i.paymentStatus === "DIFF" ? (i.receivedAmount ?? 0) : 0), 0);
    const adCost = inv.reduce((a, i) => a + adCostOf(i.statement), 0);
    const outsourcing = outs.filter((o) => o.yearMonth === ym).reduce((a, o) => a + o.amount, 0);
    const payeeOfMonth = payeeRows.filter((p) => p.workMonth === ym);
    for (const p of payeeOfMonth) if (p.amount === null) unknown.push(`${p.payeeName}（${p.label}・計算待ち）`);
    const bonus =
      comps.filter((c) => c.yearMonth === ym).reduce((a, c) => a + c.amountTaxInclusive, 0) +
      payeeOfMonth.reduce((a, p) => a + (p.amount ?? 0), 0);
    const payTotal = staffPay + bonus + adCost + outsourcing;
    // スタッフ別の売上: 請求内訳書のスタッフの行を、勤怠の名前(空白を除いて一致)に振り分ける。
    const salesBy = new Map<string, number>();
    let staffSalesTotal = 0;
    const keyToId = new Map(staff.map((x) => [normName(x.name), x.id]));
    for (const i of inv) {
      const ratio = ratioOf.get(i) ?? 0;
      for (const row of (i.statement as StatementSnapshot | null)?.staff ?? []) {
        const id = keyToId.get(normName(row.name));
        if (!id) continue;
        const v = Math.floor(staffBillableExTax(row) * ratio + 1e-9);
        salesBy.set(id, (salesBy.get(id) ?? 0) + v);
        staffSalesTotal += v;
      }
    }
    const bonusBy = new Map<string, number>();
    for (const c of comps.filter((c) => c.yearMonth === ym)) bonusBy.set(c.staffId, (bonusBy.get(c.staffId) ?? 0) + c.amountTaxInclusive);
    const byStaff = staff
      .map((x) => {
        const m = summaries.get(x.id);
        const sales = salesBy.get(x.id) ?? 0;
        const earnings = m ? m.earnings : 0;
        const expenses = m?.expenses ?? 0;
        const b = bonusBy.get(x.id) ?? 0;
        return { name: x.name, sales, earnings, expenses, bonus: b, gross: earnings === null ? null : sales - earnings - expenses - b };
      })
      .filter((r) => r.sales || r.earnings || r.expenses || r.bonus || r.earnings === null)
      .sort((a, b) => (a.gross ?? -Infinity) - (b.gross ?? -Infinity));
    // 支払い済み = 固定支払の人の振込完了 + 申請支払の人の振込済み(月へ割り振り) + リファラルのみの人の振込完了。
    let paidOut = 0;
    for (const x of staff) if (x.paymentMethod === "FIXED") paidOut += summaries.get(x.id)?.paidAmount ?? 0;
    for (const m of requestPaid) paidOut += m.get(ym) ?? 0;
    paidOut += payeeOfMonth.reduce((a, p) => a + (p.paid?.amount ?? 0), 0);
    out.set(ym, {
      billedExTax,
      paidCount: inv.length - unpaidInv.length - diffInv.length,
      diffCount: diffInv.length,
      unpaidCount: unpaidInv.length,
      unpaidExTax: unpaidInv.reduce((a, i) => a + i.subtotalExTax, 0),
      receivedInclTax,
      paidOut,
      netCash: salesExTax - paidOut,
      byStaff,
      otherSales: salesExTax - staffSalesTotal,
      yearMonth: ym,
      salesExTax,
      salesInclTax: receivedInclTax,
      invoiceCount: inv.length,
      staffPay,
      staffPayUnknown: unknown,
      adCost,
      bonus,
      outsourcing,
      payTotal,
      grossProfit: salesExTax - payTotal,
    });
  }
  return out;
}
