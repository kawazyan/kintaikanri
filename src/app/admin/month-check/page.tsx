import { requireAdmin } from "@/lib/auth";
import { AdminNav } from "../admin-nav";
import { CHOICES, answerDetail, ISSUE_LABELS, itemKey, md, FIRST_MONTH, type Issue } from "@/lib/month-check";
import { loadMonthCheck, loadMonthCheckSends } from "@/lib/month-check-data";
import { checkLog } from "@/lib/month-check-log";
import { currentJstYearMonth, yearMonthLabel } from "@/lib/time";
import { planFor } from "@/lib/month-check-apply-data";
import { OperatorNameInput } from "@/components/operator-name-input";
import { SubmitButton } from "@/components/submit-button";
import { applyAnswer } from "./actions";

const INK = "text-[#1e293b]";
const MUTED = "text-[#475569]";

export default async function MonthCheckAdminPage({ searchParams }: { searchParams: Promise<{ m?: string; msg?: string }> }) {
  await requireAdmin();
  const { m, msg } = await searchParams;
  const month = m && /^\d{4}-(0[1-9]|1[0-2])$/.test(m) ? m : currentJstYearMonth();
  const [y, mo] = month.split("-").map(Number);
  const shift = (k: number) => new Date(Date.UTC(y, mo - 1 + k, 1)).toISOString().slice(0, 7);
  const loaded = (await loadMonthCheck(month)).filter((r) => r.items.length || r.answers.length);
  const sends = await loadMonthCheckSends(month);
  // 抜けがなくなった回答は「反映済み」。残っていて回答がある項目には、反映する内容を出す。
  const rows = await Promise.all(
    loaded.map(async (r) => {
      const open = new Map(r.items.map((x) => [itemKey(x), x]));
      const all = [...r.items, ...r.answers.filter((a) => !open.has(itemKey(a)))].sort((a, b) => a.date.localeCompare(b.date));
      const lines = await Promise.all(
        all.map(async (item) => {
          const a = r.answers.find((x) => itemKey(x) === itemKey(item));
          const target = a && open.has(itemKey(item)) ? { staffId: r.id, date: a.date, issue: a.issue, choice: a.choice, detail: a.substituteDate } : null;
          return { item, a, target, plan: target ? await planFor(target) : null, log: checkLog(item.date, sends.get(r.id) ?? [], a) };
        }),
      );
      return { ...r, lines };
    }),
  );
  const open = rows.reduce((n, r) => n + r.open.length, 0);
  const waiting = rows.reduce((n, r) => n + r.lines.filter((l) => l.target).length, 0);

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
          {waiting > 0 && <span className="text-[#b45309]">未反映 {waiting}件</span>}
        </div>
        {msg && <p className={`mt-3 rounded-xl border border-[#cbd5e1] bg-white p-3 text-sm font-bold ${INK}`}>{msg}</p>}
        {rows.length === 0 && <p className={`mt-6 text-sm ${MUTED}`}>打刻の抜けはありません。</p>}
        {rows.map((r) => (
          <section key={r.id} className="mt-4 rounded-2xl border border-[#cbd5e1] bg-white p-4">
            <h2 className={`font-black ${INK}`}>{r.name}</h2>
            <ul className="mt-2 divide-y divide-[#e2e8f0] text-sm">
              {r.lines.map(({ item, a, target, plan, log }) => (
                <li key={itemKey(item)} className="py-2">
                  <div className="flex flex-wrap gap-x-4">
                    <span className={`w-12 font-bold ${INK}`}>{md(item.date)}</span>
                    <span className={`w-32 ${MUTED}`}>{ISSUE_LABELS[item.issue as Issue]}</span>
                    {a ? (
                      <span className={`font-bold ${INK}`}>
                        {CHOICES[a.choice as keyof typeof CHOICES] ?? a.choice}
                        {a.substituteDate && `　${answerDetail(a.choice, a.substituteDate)}`}
                      </span>
                    ) : (
                      <span className="font-bold text-[#dc2626]">未回答</span>
                    )}
                    {a && !target && <span className="font-bold text-[#047857]">反映済み</span>}
                  </div>
                  {log.length > 0 && (
                    <ul className={`mt-1 text-xs ${MUTED}`}>
                      {log.map((line) => <li key={line}>{line}</li>)}
                    </ul>
                  )}
                  {target && plan?.ok && (
                    <form action={applyAnswer.bind(null, target)} className="mt-2 rounded-xl bg-[#fffbeb] p-3">
                      <p className="font-bold text-[#92400e]">押すと：{plan.summary}</p>
                      <div className="mt-2 flex gap-2">
                        <OperatorNameInput className="min-w-0 flex-1 rounded-lg border border-[#94a3b8] bg-white px-3 py-2 text-[#1e293b]" />
                        <SubmitButton className="rounded-lg bg-[#1d4ed8] px-5 py-2 font-black !text-white">反映する</SubmitButton>
                      </div>
                    </form>
                  )}
                  {target && plan && !plan.ok && <p className="mt-2 font-bold text-[#b45309]">手で直してください（{plan.reason}）</p>}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </main>
    </>
  );
}
