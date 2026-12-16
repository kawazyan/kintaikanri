import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { AdminNav } from "../admin-nav";
import { SubmitButton } from "@/components/submit-button";
import { NOTICE_KIND_LABEL, linePreview, mailPreview } from "@/lib/app-notice";
import { formatJst } from "@/lib/time";
import { markAllNoticesRead, triggerDeadlineRemindersNow } from "./actions";

export default async function AdminNoticesPage() {
  await requireAdmin();
  const notices = await prisma.appNotice.findMany({ orderBy: { createdAt: "desc" }, take: 60 });
  const staffIds = [...new Set(notices.map((n) => n.staffId).filter((x): x is string => !!x))];
  const staff = await prisma.staff.findMany({ where: { id: { in: staffIds } }, select: { id: true, name: true } });
  const nameOf = (id: string | null) => staff.find((s) => s.id === id)?.name ?? null;
  const monthStart = new Date(new Date().toISOString().slice(0, 7) + "-01T00:00:00+09:00");
  const lineCountThisMonth = notices.filter((n) => n.createdAt >= monthStart).length;

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 text-slate-100">
      <AdminNav />
      <h1 className="text-2xl font-black">通知</h1>
      <p className="mt-1 text-sm text-slate-400">
        管理画面とスタッフ画面のトップに出したアラートの一覧です。本番では同じ内容を メール または 公式LINE でも自動で送れます（このデモでは外部には送りません。下に送った場合の見本を出しています）。
      </p>

      <div className="mt-5 grid gap-3 md:grid-cols-2">
        <div className="rounded-2xl border border-slate-700 bg-slate-900 p-4 text-sm">
          <p className="font-black">公式LINEの通数の目安</p>
          <p className="mt-1 text-slate-400">今月の通知 {lineCountThisMonth}件。LINE公式アカウントの無料プランは月200通までで、1通を10人に送ると10通と数えます。超えるとその月は送れなくなるため、多い場合は有料プランかメールを使います。</p>
        </div>
        <div className="rounded-2xl border border-slate-700 bg-slate-900 p-4 text-sm">
          <p className="font-black">締切2時間前の案内を試す（デモ用）</p>
          <p className="mt-1 text-slate-400">本番は締切（案件終了日の翌日10時）の2時間前に自動で出します。ここでは時間に関係なく、締切前で未提出の日の案内を今すぐ出します。</p>
          <form action={triggerDeadlineRemindersNow} className="mt-3">
            <SubmitButton className="rounded-lg bg-amber-500 px-4 py-2 text-sm font-black text-slate-950">今すぐ案内を出す</SubmitButton>
          </form>
        </div>
      </div>

      <form action={markAllNoticesRead} className="mt-5">
        <SubmitButton className="rounded-lg border border-slate-600 px-4 py-2 text-sm font-black">管理者あての通知をすべて既読にする</SubmitButton>
      </form>

      <div className="mt-5 space-y-4">
        {notices.map((n) => {
          const mail = mailPreview(n, nameOf(n.staffId));
          return (
            <article key={n.id} className={`rounded-2xl border bg-slate-900 p-5 ${n.readAt ? "border-slate-700" : "border-amber-500"}`}>
              <div className="flex flex-wrap items-center gap-2">
                <span className={`rounded-full px-2 py-0.5 text-xs font-black ${n.audience === "ADMIN" ? "bg-blue-500/20 text-blue-300" : "bg-emerald-500/20 text-emerald-300"}`}>
                  {n.audience === "ADMIN" ? "管理者あて" : `スタッフあて（${nameOf(n.staffId) ?? "—"}）`}
                </span>
                <span className="rounded-full bg-slate-800 px-2 py-0.5 text-xs font-bold text-slate-300">{NOTICE_KIND_LABEL[n.kind] ?? n.kind}</span>
                {!n.readAt && <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-xs font-black text-amber-300">未読</span>}
                <span className="ml-auto text-xs text-slate-500">{formatJst(n.createdAt)}</span>
              </div>
              <p className="mt-2 font-black">{n.title}</p>
              <div className="mt-3 grid gap-3 md:grid-cols-3">
                <div className="rounded-xl bg-white p-3 text-slate-900">
                  <p className="text-[11px] font-black text-slate-500">画面のアラート（{n.audience === "ADMIN" ? "管理画面トップ" : "スタッフ画面トップ"}）</p>
                  <p className="mt-2 text-sm font-black">⚠ {n.title}</p>
                  <p className="mt-1 whitespace-pre-line text-xs">{n.body}</p>
                </div>
                <div className="rounded-xl bg-white p-3 text-slate-900">
                  <p className="text-[11px] font-black text-slate-500">メールで送った場合の見本</p>
                  <p className="mt-2 text-[11px] text-slate-500">宛先：{mail.to}</p>
                  <p className="text-[11px] font-black">件名：{mail.subject}</p>
                  <p className="mt-2 whitespace-pre-line border-t pt-2 text-xs">{mail.text}</p>
                </div>
                <div className="rounded-xl bg-[#8cabd9] p-3">
                  <p className="text-[11px] font-black text-white">公式LINEで送った場合の見本</p>
                  <div className="mt-2 flex items-start gap-2">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#06c755] text-[10px] font-black text-white">公式</span>
                    <p className="whitespace-pre-line rounded-2xl rounded-tl-none bg-white px-3 py-2 text-xs text-slate-900">{linePreview(n)}</p>
                  </div>
                </div>
              </div>
            </article>
          );
        })}
        {!notices.length && <p className="text-sm text-slate-400">通知はまだありません。</p>}
      </div>
    </main>
  );
}
