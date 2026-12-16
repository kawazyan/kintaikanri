import { requireAdmin } from "@/lib/auth";
import { AdminNav } from "../admin-nav";
import { SubmitButton } from "@/components/submit-button";
import { resetDemoData } from "./actions";

export default async function DemoResetPage() {
  await requireAdmin();
  return (
    <main className="mx-auto max-w-6xl px-4 py-8 text-slate-100">
      <AdminNav />
      <h1 className="text-2xl font-black">デモを初期化</h1>
      <p className="mt-2 text-sm text-slate-400">
        試しに入れた打刻・経費・シフトなどをすべて消して、最初の見本データに戻します。日付は今日を基準に作り直します。
      </p>
      <form action={resetDemoData} className="mt-6">
        <SubmitButton pendingText="初期化しています…（30秒ほど）" className="rounded-xl bg-red-600 px-6 py-3 font-black text-white">
          初期データに戻す
        </SubmitButton>
      </form>
    </main>
  );
}
