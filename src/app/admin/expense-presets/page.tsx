import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { transportLabel } from "@/lib/expense-constants";
import { AdminNav } from "../admin-nav";
import { PresetForm } from "./preset-form";
import { deletePreset } from "./actions";

export default async function ExpensePresetsPage() {
  await requireAdmin();
  const [presets, staff] = await Promise.all([
    prisma.expensePreset.findMany({ orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] }),
    prisma.staff.findMany({ select: { id: true, name: true }, orderBy: { employeeCode: "asc" } }),
  ]);
  const nameOf = new Map(staff.map((s) => [s.id, s.name]));

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 text-slate-100">
      <AdminNav />
      <h1 className="text-2xl font-black">経費の品目</h1>
      <p className="mt-1 text-sm text-slate-400">
        よく使う区間と金額を登録すると スタッフの経費申請の「交通種別」のプルダウンに出ます。選ぶと金額は自動で入ります（往復なら2倍）。
        登録にない交通手段は スタッフが「その他（手入力）」で名前と金額を入れます。
      </p>

      <div className="mt-5 overflow-hidden rounded-2xl border border-slate-700">
        <table className="w-full text-sm">
          <thead className="bg-slate-900 text-left text-xs text-slate-400">
            <tr><th className="p-3">区間・品目</th><th className="p-3">交通手段</th><th className="p-3">片道（税込）</th><th className="p-3">使えるスタッフ</th><th className="p-3"></th></tr>
          </thead>
          <tbody>
            {presets.map((p) => (
              <tr key={p.id} className="border-t border-slate-800">
                <td className="p-3 font-black">{p.label}</td>
                <td className="p-3 text-slate-300">{transportLabel(p.transportType)}</td>
                <td className="p-3">¥{p.oneWayAmount.toLocaleString()}</td>
                <td className="p-3 text-slate-300">{p.staffId ? `${nameOf.get(p.staffId) ?? "—"} だけ` : "全員"}</td>
                <td className="p-3 text-right">
                  <form action={deletePreset.bind(null, p.id)}>
                    <button className="rounded-lg px-3 py-1 text-xs font-black text-slate-300 ring-1 ring-slate-600">消す</button>
                  </form>
                </td>
              </tr>
            ))}
            {!presets.length && <tr><td className="p-4 text-slate-400" colSpan={5}>まだ登録がありません。</td></tr>}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-slate-500">消しても すでに申請された経費はそのまま残ります。</p>

      <h2 className="mt-8 text-lg font-black">品目を追加</h2>
      <div className="mt-3">
        <PresetForm staff={staff} />
      </div>
    </main>
  );
}
