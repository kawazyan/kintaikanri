import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getStaffId } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { toJstDateValue } from "@/lib/time";
import { formatDeadline } from "@/lib/expense-rules";
import { ExpenseForm } from "../../expense-form";
import { updateExpense } from "../../actions";

export default async function EditExpensePage({ params }: { params: Promise<{ id: string }> }) {
  const staffId = await getStaffId();
  if (!staffId) redirect("/");
  const { id } = await params;
  const [x, sites, presets] = await Promise.all([
    prisma.expense.findFirst({ where: { id, staffId } }),
    prisma.staffSite.findMany({ where: { staffId }, orderBy: { updatedAt: "desc" } }),
    prisma.expensePreset.findMany({ where: { OR: [{ staffId: null }, { staffId }] }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] }),
  ]);
  if (!x) notFound();
  const closed = x.status !== "SUBMITTED" || (x.deadlineAt && new Date() >= x.deadlineAt);
  return (
    <main className="request-screen min-h-dvh text-slate-100">
      <div className="mx-auto max-w-md px-4 pb-16 pt-[calc(100px_+_env(safe-area-inset-top))]">
        <Link href="/expenses" className="text-sm font-bold text-slate-300">← 経費精算に戻る</Link>
        <h1 className="mt-3 text-2xl font-black">経費を直す</h1>
        <p className="mt-1 text-xs text-slate-400">{toJstDateValue(x.expenseDate).replace(/-/g, "/")}{x.storeName ? `・${x.storeName}` : ""}。直すと管理者に通知が届きます。</p>
        <div className="mt-4">
          {closed ? (
            <p className="rounded-2xl bg-white p-5 text-sm font-bold text-slate-700">この経費は締切を過ぎたか、すでに確認済みのため直せません。</p>
          ) : (
            <ExpenseForm
              action={updateExpense.bind(null, x.id)}
              presets={presets.map((p) => ({ id: p.id, label: p.label, transportType: p.transportType, oneWayAmount: p.oneWayAmount }))}
            sites={sites.map((s) => ({ siteName: s.siteName, siteAddress: s.siteAddress, oneWayKm: s.oneWayKm }))}
              deadlineLabel={x.deadlineAt ? formatDeadline(x.deadlineAt) : null}
              shift={{ id: "", dateLabel: toJstDateValue(x.expenseDate).replace(/-/g, "/"), storeName: x.storeName ?? x.siteName ?? "—" }}
              defaults={{
                category: x.category,
                transportType: x.transportType,
                tripType: x.tripType,
                distanceKm: x.distanceKm,
                oneWayAmount: x.oneWayAmount,
                amountTaxInclusive: x.amountTaxInclusive,
                siteName: x.siteName,
                siteAddress: x.siteAddress,
                description: x.description,
                receiptImage: x.receiptImage,
                itemLabel: x.itemLabel,
              }}
              submitLabel="この内容で直す"
            />
          )}
        </div>
      </div>
    </main>
  );
}
