import { requireAdmin } from "@/lib/auth";
import { AdminNav } from "../../admin-nav";
import { toJstDateValue } from "@/lib/time";
import { ShiftImportForm } from "./import-form";

function sampleCsv(): string {
  const d = (n: number) => toJstDateValue(new Date(Date.now() + n * 86400000)).replace(/-/g, "/");
  return [
    "日付,社員コード,氏名,現場名,現場住所,開始,終了",
    `${d(2)},90005,デモ 健太,サンプルモール 催事場,東京都江東区青海1-1-10,10:00,19:00`,
    `${d(3)},90005,デモ 健太,テスト電機 横浜店,神奈川県横浜市西区高島2-16-1,10:00,19:00`,
    `${d(4)},90002,デモ 花子,サンプルモール 催事場,東京都江東区青海1-1-10,11:00,20:00`,
  ].join("\n");
}

export default async function ShiftImportPage() {
  await requireAdmin();
  return (
    <main className="mx-auto max-w-6xl px-4 py-8 text-slate-100">
      <AdminNav />
      <h1 className="text-2xl font-black">シフト取込（CSV）</h1>
      <p className="mt-1 text-sm text-slate-400">
        Excelやスプレッドシートで作ったシフトを、CSVで保存してまとめて登録します。列は「日付・社員コード・氏名・現場名・現場住所・開始・終了」です（社員コードが分からなければ氏名で探します）。
        取り込んだシフトは スポット稼働として登録し、スタッフの経費精算画面にその日の「申請する」が出ます。現場名と住所は経費の現場の候補に入ります。
      </p>
      <ShiftImportForm sample={sampleCsv()} />
    </main>
  );
}
