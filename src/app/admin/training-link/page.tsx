import { requireAdmin } from "@/lib/auth";
import { TrainingLinkForm } from "./link-form";

export const metadata = { title: "訓練シミュレーター 取引先用リンク" };

export default async function TrainingLinkPage() {
  await requireAdmin();
  return (
    <main className="mx-auto max-w-xl space-y-4 p-4">
      <h1 className="text-lg font-black">訓練シミュレーター 取引先用リンク</h1>
      <p className="text-sm text-slate-500">
        ボタンを押すたびに、新しいリンクが作られます。リンクは、作ってから3時間以内に開く必要があります。
        取引先がリンクを開くと、その時点から3時間、ログインなしでシミュレーターを使えます(3時間たつと画面も止まります)。
        期限が過ぎたら、もう一度作り直して渡してください。
      </p>
      <TrainingLinkForm />
    </main>
  );
}
