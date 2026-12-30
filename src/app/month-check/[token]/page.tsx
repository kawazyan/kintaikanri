import { CHOICES, DATE_LABELS, ISSUE_LABELS, itemKey, md, TIME_FIELDS } from "@/lib/month-check";
import { loadMonthCheck, readMonthCheckToken } from "@/lib/month-check-data";
import { SubmitButton } from "@/components/submit-button";
import { saveAnswers } from "./actions";

export const metadata = { title: "打刻の確認", robots: { index: false, follow: false } };

const weekday = (d: string) => new Date(`${d}T12:00:00+09:00`).toLocaleDateString("ja-JP", { timeZone: "Asia/Tokyo", weekday: "short" });

export default async function MonthCheckPage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ saved?: string }> }) {
  const { token } = await params;
  const { saved } = await searchParams;
  // プレビュー環境だけの見本。DBは読まず、保存もしない。
  const demo = process.env.VERCEL_ENV === "preview" && token === "demo";
  const session = demo ? { staffId: "demo", yearMonth: "2026-12" } : await readMonthCheckToken(token);
  const me = demo
    ? { name: "見本　太郎", items: [{ date: "2026-12-03", issue: "NO_IN" as const }, { date: "2026-12-11", issue: "NO_OUT" as const }], answers: [] as { date: string; issue: string; choice: string; substituteDate: string | null }[] }
    : session
      ? (await loadMonthCheck(session.yearMonth, session.staffId))[0]
      : null;
  if (!session || !me) {
    return (
      <div className="admin-theme min-h-dvh">
        <main className="mx-auto max-w-md px-4 py-10">
          <h1 className="text-xl font-black text-[#1e293b]">このリンクは使えません</h1>
          <p className="mt-3 text-sm text-[#475569]">担当者に連絡してください。</p>
        </main>
      </div>
    );
  }

  return (
    <div className="admin-theme min-h-dvh">
      <main className="mx-auto max-w-md px-4 py-8">
        <h1 className="text-2xl font-black text-[#1e293b]">打刻の確認（{Number(session.yearMonth.slice(5))}月分）</h1>
        <p className="mt-1 text-sm font-bold text-[#475569]">{me.name}さん　当てはまるボタンを押してください</p>
        {saved && (
          <p className="mt-4 rounded-xl border border-[#34d399] bg-[#ecfdf5] p-3 text-sm font-bold text-[#047857]">
            {saved === "nodate" ? "日付や時間がない項目は保存されていません。入力してください。" : "回答を受け付けました。"}
          </p>
        )}
        {me.items.length === 0 ? (
          <p className="mt-6 text-sm font-bold text-[#1e293b]">確認する項目はありません。</p>
        ) : (
          <form action={saveAnswers.bind(null, token)} className="mt-5 space-y-4">
            {me.items.map((item) => {
              const k = itemKey(item);
              const answer = me.answers.find((a) => itemKey(a) === k);
              return (
                <fieldset key={k} className="group rounded-2xl border border-[#cbd5e1] bg-white p-4">
                  <div className="flex items-baseline gap-3">
                    <span className="text-xl font-black text-[#1e293b]">
                      {md(item.date)}（{weekday(item.date)}）
                    </span>
                    <span className="text-sm font-bold text-[#dc2626]">{ISSUE_LABELS[item.issue]}</span>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    {Object.entries(CHOICES).map(([value, label]) => (
                      <label key={value} className="flex min-h-12 cursor-pointer items-center justify-center rounded-xl border-2 border-[#1d4ed8] px-2 text-center text-sm font-bold text-[#1d4ed8] has-[:checked]:bg-[#1d4ed8] has-[:checked]:!text-white">
                        <input type="radio" name={`c:${k}`} value={value} data-date={value === "ABSENT_SUB" ? "sub" : value === "SHIFT_CHANGE" ? "shift" : value === "LATE_EARLY" ? "late" : undefined} defaultChecked={answer?.choice === value} className="sr-only" />
                        {label}
                      </label>
                    ))}
                  </div>
                  {(
                    [
                      ["ABSENT_SUB", "group-has-[input[data-date=sub]:checked]:block"],
                      ["SHIFT_CHANGE", "group-has-[input[data-date=shift]:checked]:block"],
                    ] as const
                  ).map(([choice, show]) => (
                    <label key={choice} className={`mt-3 hidden text-sm font-bold text-[#1e293b] ${show}`}>
                      {DATE_LABELS[choice]}
                      <input type="date" name={`${choice}:${k}`} defaultValue={answer?.choice === choice ? (answer.substituteDate ?? "") : ""} className="mt-1 w-full rounded-xl border border-[#94a3b8] bg-white px-3 py-3 text-[#1e293b]" />
                    </label>
                  ))}
                  <div className="hidden group-has-[input[data-date=late]:checked]:block">
                    {TIME_FIELDS.map((f) => (
                      <label key={f.key} className="mt-3 block text-sm font-bold text-[#1e293b]">
                        {f.label}
                        <input type="time" name={`${f.key}:${k}`} defaultValue={answer?.choice === "LATE_EARLY" ? (answer.substituteDate?.match(new RegExp(`${f.word} (\\d\\d:\\d\\d)`))?.[1] ?? "") : ""} className="mt-1 block w-full rounded-xl border border-[#94a3b8] bg-white px-3 py-3 text-[#1e293b]" />
                      </label>
                    ))}
                  </div>
                </fieldset>
              );
            })}
            <SubmitButton className="w-full rounded-2xl bg-[#1d4ed8] py-4 text-lg font-black !text-white">送信する</SubmitButton>
          </form>
        )}
      </main>
    </div>
  );
}
