import { OperatorNameInput } from "@/components/operator-name-input";
import { addAdvance, deleteAdvance, saveGuaranteeNet } from "./guarantee-actions";
import type { loadGuarantees } from "@/lib/guarantee";

const yen = (n: number) => `${n.toLocaleString("ja-JP")}円`;
const monthText = (ym: string) => `${Number(ym.slice(5))}月`;

type Item = Awaited<ReturnType<typeof loadGuarantees>>[number];

// 他社から給料が直接出る人の「最低保証」と前借り。管理画面のみ(本人の画面には出さない)。
export function GuaranteeSection({ items, today }: { items: Item[]; today: string }) {
  if (!items.length) return null;
  const defaultMonth = today.slice(0, 7);
  return (
    <section className="mt-6">
      <h2 className="mb-1 text-sm font-semibold text-slate-300">最低保証・前借り</h2>
      <p className="mb-3 text-xs text-slate-500">
        他社から給料が直接出る人です。他社の手取りが保証額に届かない月は、差額を当社が払います。前借りは差額から引き、残りは次の月に持ち越します。計算した振込額は「支払い金額(手入力)」に自動で入ります。
      </p>
      <div className="space-y-4">
        {items.map(({ rule, staff, advances, totalAdvance, rows, doneMonths }) => {
          const balance = totalAdvance - rows.reduce((a, r) => a + r.deduct, 0);
          return (
            <div key={staff.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-slate-900">
              <div className="mb-1 font-medium text-slate-100">
                {staff.name}さん（{rule.thirdPartyName}から直接支給・保証 {yen(rule.floorAmount)}）
              </div>
              <div className="mb-3 text-xs text-slate-500">
                前借りの返済は {monthText(rule.deductFromMonth)}勤務分の差額から。前借り合計 {yen(totalAdvance)} ／ 現在の残り <span className="font-bold text-slate-100">{yen(balance)}</span>
              </div>

              <ul className="space-y-2">
                {rows.map((r) => {
                  const locked = doneMonths.has(r.workMonth);
                  return (
                    <li key={r.workMonth} className="rounded-lg bg-white p-3 text-sm shadow-sm">
                      <div className="flex items-start justify-between gap-2">
                        <div className="font-semibold">{monthText(r.workMonth)}勤務分{r.note ? <span className="ml-2 text-xs font-normal text-slate-500">{r.note}</span> : null}</div>
                        <div className="text-right">
                          <div className="text-lg font-bold">{yen(r.transfer)}</div>
                          <div className="text-xs text-slate-500">当社の振込額{locked ? "（振込済み・変更不可）" : ""}</div>
                        </div>
                      </div>
                      <ul className="mt-2 divide-y divide-slate-100 rounded bg-slate-50 px-2 text-xs">
                        <li className="flex justify-between py-1"><span>{rule.thirdPartyName}からの手取り</span><span>{yen(r.net)}</span></li>
                        <li className="flex justify-between py-1"><span>差額（{yen(rule.floorAmount)} − 手取り）</span><span>{yen(r.diff)}</span></li>
                        <li className="flex justify-between py-1"><span>− 前借りの返済</span><span>{yen(r.deduct)}</span></li>
                        <li className="flex justify-between py-1 font-bold"><span>当社の振込額</span><span>{yen(r.transfer)}</span></li>
                        <li className="flex justify-between py-1 text-slate-500"><span>前借りの残り</span><span>{yen(r.balanceAfter)}</span></li>
                      </ul>
                    </li>
                  );
                })}
              </ul>

              <form action={saveGuaranteeNet.bind(null, staff.id)} className="mt-3 flex flex-wrap items-center gap-2 rounded-lg bg-white p-3 text-xs shadow-sm">
                <span className="font-semibold">{rule.thirdPartyName}の手取りを入力</span>
                <input name="workMonth" type="month" defaultValue={defaultMonth} className="rounded border border-slate-300 px-2 py-1" />
                <span>勤務分</span>
                <input name="net" inputMode="numeric" placeholder="手取り額(円)" className="w-32 rounded border border-slate-300 px-2 py-1" />
                <OperatorNameInput className="w-24 rounded border border-slate-300 px-2 py-1" />
                <button type="submit" className="rounded bg-slate-800 px-3 py-1 font-bold text-white">保存</button>
              </form>

              <div className="mt-3 rounded-lg bg-white p-3 text-xs shadow-sm">
                <div className="mb-1 font-semibold">前借り</div>
                <ul className="mb-2 divide-y divide-slate-100">
                  {advances.map((a) => (
                    <li key={a.id} className="flex items-center justify-between gap-2 py-1">
                      <span>{monthText(a.yearMonth)}　{yen(a.amount)}{a.note ? `（${a.note}）` : ""}</span>
                      <form action={deleteAdvance.bind(null, staff.id, a.id)} className="flex items-center gap-1">
                        <OperatorNameInput className="w-20 rounded border border-slate-300 px-1 py-0.5" />
                        <button type="submit" className="text-slate-500 underline">削除</button>
                      </form>
                    </li>
                  ))}
                  {!advances.length && <li className="py-1 text-slate-500">登録なし</li>}
                </ul>
                <form action={addAdvance.bind(null, staff.id)} className="flex flex-wrap items-center gap-2">
                  <input name="yearMonth" type="month" defaultValue={defaultMonth} className="rounded border border-slate-300 px-2 py-1" />
                  <input name="amount" inputMode="numeric" placeholder="前借り額(円)" className="w-28 rounded border border-slate-300 px-2 py-1" />
                  <input name="note" placeholder="メモ(任意)" className="w-28 rounded border border-slate-300 px-2 py-1" />
                  <OperatorNameInput className="w-24 rounded border border-slate-300 px-2 py-1" />
                  <button type="submit" className="rounded bg-slate-800 px-3 py-1 font-bold text-white">追加</button>
                </form>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
