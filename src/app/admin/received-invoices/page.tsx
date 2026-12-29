import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { dateLabel } from "@/lib/received-invoice";
import { AdminNav } from "../admin-nav";
import { confirmInvoice, deleteInvoice, linkClient, registerClient, setPaid } from "./actions";
import { DeleteButton } from "./delete-button";

const yen = (n: number) => `${n.toLocaleString("ja-JP")}円`;
const input = "mt-1 w-full rounded-lg border border-[#94a3b8] bg-white px-3 py-2 text-[#1e293b]";
const button = "rounded-lg border-2 border-[#16386b] bg-white px-3 py-1.5 text-sm font-bold text-[#16386b]";

// デモは管理画面がログイン不要で cookies を読まないため、ビルド時の静的生成を止める。
export const dynamic = "force-dynamic";

// 受け取った請求書を取引先一覧とつなぐ2つのボタン。
function ClientLink({ invoice: i, clients }: { invoice: { id: string; clientId: string | null; vendorName: string | null }; clients: { id: string; name: string }[] }) {
  const linked = clients.find((c) => c.id === i.clientId);
  const summary = "cursor-pointer list-none rounded-lg border-2 border-[#16386b] bg-white px-3 py-2 text-center text-sm font-bold text-[#16386b]";
  const submit = "rounded-lg bg-[#16386b] py-2.5 text-sm font-bold text-white";
  return (
    <div className="mt-3 grid gap-2">
      {linked && <p className="text-sm font-bold text-[#2e7d32]">取引先一覧: {linked.name} に紐づけ済み</p>}
      <details>
        <summary className={summary}>{linked ? "別の取引先に変える" : "登録してある取引先と紐づける"}</summary>
        <form action={linkClient} className="mt-2 grid gap-2 text-sm font-bold">
          <input type="hidden" name="id" value={i.id} />
          <label>取引先を選ぶ
            <select name="clientId" required defaultValue={i.clientId ?? ""} className={input}>
              <option value="" disabled>選んでください</option>
              {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
          <button type="submit" className={submit}>紐づける</button>
        </form>
      </details>
      {!linked && (
        <details>
          <summary className={summary}>新しい取引先として登録する</summary>
          <form action={registerClient} className="mt-2 grid gap-2 text-sm font-bold">
            <input type="hidden" name="id" value={i.id} />
            <label>会社名<input name="vendorName" required defaultValue={i.vendorName ?? ""} className={input} /></label>
            <button type="submit" className={submit}>取引先一覧に追加する</button>
          </form>
        </details>
      )}
    </div>
  );
}

export default async function ReceivedInvoicesPage({ searchParams }: { searchParams: Promise<{ client?: string }> }) {
  await requireAdmin();
  const { client: clientId } = await searchParams;
  const [every, clients] = await Promise.all([
    prisma.receivedInvoice.findMany({ orderBy: { createdAt: "desc" }, omit: { fileData: true } }),
    prisma.client.findMany({ select: { id: true, name: true, invoiceRegNo: true }, orderBy: { name: "asc" } }),
  ]);
  const only = clients.find((c) => c.id === clientId);
  const all = only ? every.filter((i) => i.clientId === only.id) : every;
  const pending = all.filter((i) => !i.confirmedAt);
  const unpaid = all.filter((i) => i.confirmedAt && !i.paidDate).sort((a, b) => a.payDate!.localeCompare(b.payDate!));
  const paid = all.filter((i) => i.paidDate).sort((a, b) => b.paidDate!.localeCompare(a.paidDate!));
  const total = unpaid.reduce((s, i) => s + i.amount!, 0);
  const next = unpaid.filter((i) => i.payDate === unpaid[0]?.payDate);

  return (
    <main className="mx-auto max-w-3xl px-4 py-8">
      <AdminNav receivedCount={every.filter((i) => !i.confirmedAt).length} />
      <h1 className="kj-page-title">受取請求書</h1>
      <p className="mt-1 text-sm text-[#475569]">他社に送るアップロード用URL: <a className="font-bold underline" href="/send-invoice">/send-invoice</a></p>

      {only && (
        <p className="mt-3 rounded-xl border-2 border-[#16386b] bg-white px-4 py-2 font-bold text-[#16386b]">
          {only.name} の請求書だけを表示中　<a className="underline" href="/admin/received-invoices">全部を見る</a>
        </p>
      )}

      <section className="mt-4 rounded-2xl border-2 border-[#cbd5e1] bg-white p-5">
        <p className="text-sm font-bold text-[#475569]">未払い合計(確定した{unpaid.length}件)</p>
        <p className="text-3xl font-extrabold text-[#c62828]">{yen(total)}</p>
        {next.length > 0 && (
          <p className="mt-1 text-[#1e293b]">次の支払日 <b>{dateLabel(next[0].payDate!)} {yen(next.reduce((s, i) => s + i.amount!, 0))}</b>({next.length}件)</p>
        )}
        {pending.length > 0 && <p className="mt-1 font-bold text-[#b26a00]">要確認 {pending.length}件(合計には入っていません)</p>}
      </section>

      {all.length === 0 && <p className="mt-6 text-sm text-[#475569]">まだ届いていません。</p>}

      {[...pending, ...unpaid, ...paid].map((i) => (
        <section key={i.id} className={`mt-3 rounded-2xl border-2 p-4 text-[#1e293b] ${i.confirmedAt ? "border-[#3b82f6] bg-[#e3efff]" : "border-[#f59e0b] bg-[#fff6e0]"}`}>
          <div className="flex items-start justify-between gap-3">
            <p className="font-bold">{i.vendorName ?? "取引先 未入力"}</p>
            <p className={`shrink-0 text-sm font-bold ${i.paidDate ? "text-[#2e7d32]" : i.confirmedAt ? "text-[#c62828]" : "text-[#b26a00]"}`}>
              {i.paidDate ? "支払済" : i.confirmedAt ? "未払い" : "要確認"}
            </p>
          </div>
          {i.registrationNo && <p className="text-sm text-[#475569]">登録番号 {i.registrationNo}</p>}
          {i.contactName && <p className="text-sm text-[#475569]">担当者 {i.contactName}</p>}
          <p className="text-2xl font-extrabold">{i.amount === null ? "金額 未入力" : yen(i.amount)}</p>
          <p className="text-sm text-[#475569]">
            支払期限 {i.dueDate ? dateLabel(i.dueDate) : "未入力"}
            {i.paidDate ? ` ／ 支払日 ${dateLabel(i.paidDate)}` : i.payDate ? ` ／ 支払予定 ${dateLabel(i.payDate)}` : ""}
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <a className={button} href={`/admin/received-invoices/file/${i.id}`} target="_blank">請求書を見る</a>
            <a className={button} href={`/admin/received-invoices/file/${i.id}?download`}>ダウンロード</a>
            {i.confirmedAt && (
              <form action={setPaid}>
                <input type="hidden" name="id" value={i.id} />
                <input type="hidden" name="paid" value={i.paidDate ? "0" : "1"} />
                <button type="submit" className={button}>{i.paidDate ? "未払いに戻す" : "支払済にする"}</button>
              </form>
            )}
          </div>
          <ClientLink invoice={i} clients={clients} />
          <details className="mt-3" open={!i.confirmedAt}>
            <summary className="cursor-pointer text-sm font-bold">{i.confirmedAt ? "内容を直す" : "内容を確認して確定"}</summary>
            <form action={confirmInvoice} className="mt-2 grid gap-2 text-sm font-bold">
              <input type="hidden" name="id" value={i.id} />
              <label>会社名<input name="vendorName" required defaultValue={i.vendorName ?? ""} className={input} /></label>
              <label>インボイス登録番号(T＋13桁・なければ空欄)<input name="registrationNo" defaultValue={i.registrationNo ?? ""} pattern="[TtＴｔ][0-9０-９ \-]{13,}" className={input} /></label>
              <label>金額(税込)<input name="amount" required inputMode="numeric" defaultValue={i.amount?.toLocaleString("ja-JP") ?? ""} className={input} /></label>
              <label>支払期限<input type="date" name="dueDate" required defaultValue={i.dueDate ?? ""} className={input} /></label>
              <label>支払予定日(空欄なら期限と同じ)<input type="date" name="payDate" defaultValue={i.payDate ?? ""} className={input} /></label>
              <button type="submit" className="rounded-lg bg-[#16386b] py-2.5 text-white">確定する</button>
            </form>
            {i.paidDate && (
              <form action={setPaid} className="mt-3 flex items-end gap-2 text-sm font-bold">
                <input type="hidden" name="id" value={i.id} />
                <input type="hidden" name="paid" value="1" />
                <label className="flex-1">支払った日<input type="date" name="paidDate" required defaultValue={i.paidDate} className={input} /></label>
                <button type="submit" className={button}>日付を保存</button>
              </form>
            )}
            <form action={deleteInvoice} className="mt-3 text-right">
              <input type="hidden" name="id" value={i.id} />
              <DeleteButton />
            </form>
          </details>
        </section>
      ))}
    </main>
  );
}
