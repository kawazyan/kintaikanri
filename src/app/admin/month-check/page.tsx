import { requireAdmin } from "@/lib/auth";
import { AdminNav } from "../admin-nav";
import { CHOICES, DATE_LABELS, ISSUE_LABELS, itemKey, md, FIRST_MONTH } from "@/lib/month-check";
import { loadMonthCheck } from "@/lib/month-check-data";
import { currentJstYearMonth, yearMonthLabel } from "@/lib/time";

const INK = "text-[#1e293b]";
const MUTED = "text-[#475569]";

export default async function MonthCheckAdminPage({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  await requireAdmin();
  const { m } = await searchParams;
  const month = m && /^\d{4}-(0[1-9]|1[0-2])$/.test(m) ? m : currentJstYearMonth();
  const [y, mo] = month.split("-").map(Number);
  const shift = (k: number) => new Date(Date.UTC(y, mo - 1 + k, 1)).toISOString().slice(0, 7);
  const rows = (await loadMonthCheck(month)).filter((r) => r.items.length);
  const open = rows.reduce((n, r) => n + r.open.length, 0);

  return (
    <>
      <AdminNav />
      <main className="mx-auto max-w-3xl px-4 py-6">
        <h1 className={`text-2xl font-black ${INK}`}>打刻の回答</h1>
        <div className="mt-3 flex items-center gap-4 text-sm font-bold">
          {month > FIRST_MONTH && <a href={`?m=${shift(-1)}`} className="text-[#1d4ed8]">← 前の月</a>}
          <span className={INK}>{yearMonthLabel(month)}分</span>
          <a href={`?m=${shift(1)}`} className="text-[#1d4ed8]">次の月 →</a>
          <span className={MUTED}>未回答 {open}件</span>
        </div>
        {rows.length === 0 && <p className={`mt-6 text-sm ${MUTED}`}>打刻の抜けはありません。</p>}
        {rows.map((r) => (
          <section key={r.id} className="mt-4 rounded-2xl border border-[#cbd5e1] bg-white p-4">
            <h2 className={`font-black ${INK}`}>{r.name}</h2>
            <ul className="mt-2 divide-y divide-[#e2e8f0] text-sm">
              {r.items.map((item) => {
                const a = r.answers.find((x) => itemKey(x) === itemKey(item));
                return (
                  <li key={itemKey(item)} className="flex flex-wrap gap-x-4 py-2">
                    <span className={`w-12 font-bold ${INK}`}>{md(item.date)}</span>
                    <span className={`w-32 ${MUTED}`}>{ISSUE_LABELS[item.issue]}</span>
                    {a ? (
                      <span className={`font-bold ${INK}`}>
                        {CHOICES[a.choice as keyof typeof CHOICES] ?? a.choice}
                        {a.substituteDate && `　${DATE_LABELS[a.choice] ?? "日付"} ${md(a.substituteDate)}`}
                      </span>
                    ) : (
                      <span className="font-bold text-[#dc2626]">未回答</span>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </main>
    </>
  );
}
