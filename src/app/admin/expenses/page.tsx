import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { AdminNav } from "../admin-nav";
import { reviewExpense } from "./actions";
import { formatJst } from "@/lib/time";
import { SubmitButton } from "@/components/submit-button";
import { formatDeadline, transportLabel } from "@/lib/expense-rules";

const categoryLabel = (c: string) => (c === "TRAVEL" ? "交通費" : c === "LODGING" ? "宿泊費" : "その他経費");
const statusLabel = (s: string) =>
  s === "DRAFT" ? "下書き" : s === "SUBMITTED" ? "申請中" : s === "APPROVED" ? "承認済み" : s === "REJECTED" ? "却下" : s;

export default async function AdminExpenses() {
  await requireAdmin();
  const items = await prisma.expense.findMany({
    include: {
      staff: true,
      workOrderStaff: { include: { workOrder: { include: { client: true } } } },
    },
    orderBy: { createdAt: "desc" },
    take: 200,
  });
  const now = new Date();

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 text-slate-100">
      <AdminNav />
      <h1 className="text-2xl font-black">経費確認</h1>
      <p className="mt-1 text-sm text-slate-400">スタッフが申請した経費です。編集されたものには「編集あり」が付き、ダッシュボードと「通知」にも出ます。</p>
      <div className="mt-6 space-y-3">
        {items.map((x) => (
          <article key={x.id} className={`rounded-2xl border bg-slate-900 p-5 ${x.editCount > 0 && x.status === "SUBMITTED" ? "border-amber-500" : "border-slate-700"}`}>
            <div className="flex flex-wrap justify-between gap-3">
              <div className="min-w-0">
                <p className="font-black">
                  {x.staff.name} ・ {x.category === "TRAVEL" ? `交通費（${transportLabel(x.transportType)}${x.tripType ? x.tripType === "ROUND" ? "・往復" : "・片道" : ""}）` : categoryLabel(x.category)}
                  {x.editCount > 0 && <span className="ml-2 rounded-full bg-amber-500/20 px-2 py-0.5 text-xs font-black text-amber-300">編集あり（{x.editCount}回）</span>}
                </p>
                <p className="text-sm text-slate-400">
                  {formatJst(x.expenseDate).slice(0, 10)} ・ {x.storeName || x.workOrderStaff?.workOrder.client.name || "店舗指定なし"}
                  {x.siteName && ` ・ 現場：${x.siteName}`}
                  {x.siteAddress && `（${x.siteAddress}）`}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {x.distanceKm != null && `片道 ${x.distanceKm}km × 10円 × ${x.tripType === "ROUND" ? 2 : 1} ・ `}
                  {x.oneWayAmount != null && `${x.transportType === "PARKING" ? "金額" : "片道"} ¥${x.oneWayAmount.toLocaleString()}${x.tripType === "ROUND" ? " × 2" : ""} ・ `}
                  {x.description || ""}
                  {x.deadlineAt && ` ・ 締切 ${formatDeadline(x.deadlineAt)}${now >= x.deadlineAt ? "（締切済み）" : ""}`}
                </p>
              </div>
              <div className="text-right">
                <p className="font-black">税込 ¥{x.amountTaxInclusive.toLocaleString()}</p>
                <p className="text-xs text-slate-400">税抜 ¥{x.amountExTax.toLocaleString()} / 税 ¥{x.taxAmount.toLocaleString()} ・ {statusLabel(x.status)}</p>
                {x.receiptImage ? (
                  <a href={x.receiptImage} target="_blank" rel="noreferrer" className="mt-2 inline-block">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={x.receiptImage} alt="領収書" className="h-16 w-16 rounded-lg border border-slate-600 object-cover" />
                  </a>
                ) : (
                  <p className="mt-2 text-xs text-slate-500">{x.transportType === "GASOLINE" ? "領収書不要（距離から自動計算）" : x.transportType === "NONE" ? "交通費なし" : "領収書なし"}</p>
                )}
              </div>
            </div>
            {x.status === "SUBMITTED" && (
              <form className="mt-4 grid gap-2 md:grid-cols-[1fr_160px_1fr_auto_auto]">
                <input name="reviewerName" required placeholder="確認者名" className="rounded-lg bg-slate-800 px-3 py-2 text-sm" />
                <input name="amountTaxInclusive" type="number" defaultValue={x.amountTaxInclusive} className="rounded-lg bg-slate-800 px-3 py-2 text-sm" />
                <input name="reviewNote" placeholder="確認メモ" className="rounded-lg bg-slate-800 px-3 py-2 text-sm" />
                <SubmitButton formAction={reviewExpense.bind(null, x.id, "APPROVED")} className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-black">承認</SubmitButton>
                <SubmitButton formAction={reviewExpense.bind(null, x.id, "REJECTED")} className="rounded-lg bg-red-700 px-4 py-2 text-sm font-black">却下</SubmitButton>
              </form>
            )}
          </article>
        ))}
        {!items.length && <p className="text-sm text-slate-400">経費の申請はまだありません。</p>}
      </div>
    </main>
  );
}
