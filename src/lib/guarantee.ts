import { prisma } from "@/lib/prisma";

// 他社から給料が直接出る人(外崎さん・イマキヨ)の、当社の支払い額の計算。
//   差額 = max(0, 保証額 − 他社からの手取り)
//   前借りの返済 = min(差額, その時点の前借り残)   … 返済は deductFromMonth の勤務月から。残りは持ち越す
//   当社の振込 = 差額 − 返済
export type GuaranteeRow = {
  workMonth: string;
  net: number; // 他社からの手取り
  note: string | null;
  diff: number; // 保証額との差額
  deduct: number; // 前借りの返済(差額から引く額)
  transfer: number; // 当社の振込額
  balanceAfter: number; // この月のあとの前借り残
};

const nextMonth = (ym: string) => {
  const [y, m] = ym.split("-").map(Number);
  const d = new Date(Date.UTC(y, m, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
};

// 前借りは「前借りした月」の月末払い分(=勤務月の翌月が前借りの月以降)から残高に入る。
// 後から登録した新しい前借りが、過去の月の計算を変えないようにするため。
export function computeGuaranteeRows(
  floor: number,
  deductFromMonth: string,
  advances: { yearMonth: string; amount: number }[],
  months: { workMonth: string; netAmount: number; note: string | null }[]
): GuaranteeRow[] {
  let balance = 0;
  const pending = [...advances].sort((a, b) => a.yearMonth.localeCompare(b.yearMonth));
  let k = 0;
  return [...months]
    .sort((a, b) => a.workMonth.localeCompare(b.workMonth))
    .map((m) => {
      const payMonth = nextMonth(m.workMonth); // 他社の給料・当社の差額の払い月(勤務月の翌月末)
      while (k < pending.length && pending[k].yearMonth <= payMonth) balance += pending[k++].amount;
      const diff = Math.max(0, floor - m.netAmount);
      const deduct = m.workMonth >= deductFromMonth ? Math.min(diff, balance) : 0;
      balance -= deduct;
      return { workMonth: m.workMonth, net: m.netAmount, note: m.note, diff, deduct, transfer: diff - deduct, balanceAfter: balance };
    });
}

export async function loadGuarantees() {
  const rules = await prisma.staffGuarantee.findMany();
  const out = [];
  for (const rule of rules) {
    const [staff, advances, months, done] = await Promise.all([
      prisma.staff.findUnique({ where: { id: rule.staffId }, select: { id: true, name: true, employeeCode: true } }),
      prisma.staffAdvance.findMany({ where: { staffId: rule.staffId }, orderBy: [{ yearMonth: "asc" }, { createdAt: "asc" }] }),
      prisma.staffGuaranteeMonth.findMany({ where: { staffId: rule.staffId } }),
      prisma.fixedPaymentCompletion.findMany({ where: { staffId: rule.staffId }, select: { closingYearMonth: true } }),
    ]);
    if (!staff) continue;
    const totalAdvance = advances.reduce((a, x) => a + x.amount, 0);
    const rows = computeGuaranteeRows(rule.floorAmount, rule.deductFromMonth, advances, months);
    out.push({ rule, staff, advances, totalAdvance, rows, doneMonths: new Set(done.map((d) => d.closingYearMonth)) });
  }
  return out;
}

// 計算した当社の振込額を「支払い金額(手入力)」に入れる(振込完了を記録した月は触らない)。
export async function syncGuaranteeManualPay(staffId: string) {
  const rule = await prisma.staffGuarantee.findUnique({ where: { staffId } });
  if (!rule) return;
  const [advances, months, done] = await Promise.all([
    prisma.staffAdvance.findMany({ where: { staffId } }),
    prisma.staffGuaranteeMonth.findMany({ where: { staffId } }),
    prisma.fixedPaymentCompletion.findMany({ where: { staffId }, select: { closingYearMonth: true } }),
  ]);
  const doneMonths = new Set(done.map((d) => d.closingYearMonth));
  const rows = computeGuaranteeRows(rule.floorAmount, rule.deductFromMonth, advances, months);
  for (const r of rows) {
    if (doneMonths.has(r.workMonth)) continue;
    await prisma.manualPayAmount.upsert({
      where: { staffId_yearMonth: { staffId, yearMonth: r.workMonth } },
      update: { amount: r.transfer },
      create: { staffId, yearMonth: r.workMonth, amount: r.transfer },
    });
  }
}
