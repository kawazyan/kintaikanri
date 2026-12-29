import type { Metadata } from "next";
import { UploadForm } from "./upload-form";

export const metadata: Metadata = { title: "請求書アップロード", robots: { index: false, follow: false } };

// 他社向け(ログインなし)。会社名や金額は入力させない。
export default function SendInvoicePage() {
  return (
    <main className="min-h-dvh bg-[#eef1f5] px-4 py-8">
      <div className="mx-auto max-w-md rounded-2xl bg-white p-6 shadow-sm">
        <h1 className="text-2xl font-extrabold text-[#1e293b]">請求書アップロード</h1>
        <p className="mt-2 text-sm text-[#475569]">株式会社JOYXSEED 宛ての請求書を送信できます。金額などの入力は不要です。</p>
        <p className="mt-3 rounded-lg border-2 border-[#f59e0b] bg-[#fff6e0] p-3 text-sm font-bold text-[#7c4a00]">これはデモ画面です。実際の請求書や個人情報は送らないでください(送った内容は、デモを見る人全員に表示されます)。</p>
        <UploadForm />
      </div>
    </main>
  );
}
