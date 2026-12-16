import Link from "next/link";
import { redirect } from "next/navigation";
import { getStaffId } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { toJstDateValue } from "@/lib/time";
import { formatDeadline, shiftDeadline } from "@/lib/expense-rules";
import { ExpenseForm } from "../expense-form";
import { createExpense } from "../actions";

const WD = ["日", "月", "火", "水", "木", "金", "土"];

export default async function NewExpensePage({ searchParams }: { searchParams: Promise<{ shift?: string }> }) {
  const staffId = await getStaffId();
  if (!staffId) redirect("/");
  const { shift: shiftId } = await searchParams;
  const [shift, sites, presets] = await Promise.all([
    shiftId ? prisma.shift.findFirst({ where: { id: shiftId, staffId, cancelledAt: null } }) : null,
    prisma.staffSite.findMany({ where: { staffId }, orderBy: { updatedAt: "desc" } }),
    prisma.expensePreset.findMany({ where: { OR: [{ staffId: null }, { staffId }] }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] }),
  ]);
  let shiftInfo: { id: string; dateLabel: string; storeName: string } | null = null;
  let deadlineLabel: string | null = null;
  if (shift) {
    const k = toJstDateValue(shift.startTime);
    shiftInfo = { id: shift.id, storeName: shift.storeName, dateLabel: `${k.replace(/-/g, "/")}（${WD[new Date(`${k}T12:00:00+09:00`).getDay()]}）` };
    deadlineLabel = formatDeadline(await shiftDeadline(shift));
  }
  return (
    <main className="request-screen min-h-dvh text-slate-100">
      <div className="mx-auto max-w-md px-4 pb-16 pt-[calc(100px_+_env(safe-area-inset-top))]">
        <Link href="/expenses" className="text-sm font-bold text-slate-300">← 経費精算に戻る</Link>
        <h1 className="mt-3 text-2xl font-black">経費を申請する</h1>
        <div className="mt-4">
          <ExpenseForm
            action={createExpense}
            presets={presets.map((p) => ({ id: p.id, label: p.label, transportType: p.transportType, oneWayAmount: p.oneWayAmount }))}
            multi
            sites={sites.map((s) => ({ siteName: s.siteName, siteAddress: s.siteAddress, oneWayKm: s.oneWayKm }))}
            shift={shiftInfo}
            deadlineLabel={deadlineLabel}
            defaults={{ siteName: shift?.storeName ?? null }}
            submitLabel="申請する"
          />
        </div>
      </div>
    </main>
  );
}
