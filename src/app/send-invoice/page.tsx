import type { Metadata } from "next";
import { UploadForm } from "./upload-form";

export const metadata: Metadata = { title: "請求書アップロード", robots: { index: false, follow: false } };

// 他社向け(ログインなし)。会社名や金額は入力させない。
export default function SendInvoicePage() {
  return (
    <main className="min-h-dvh bg-[#eef1f5] px-4 py-8">
      <div className="mx-auto max-w-md rounded-2xl bg-white p-6 shadow-sm">
        <h1 className="text-2xl font-extrabold text-[#1e293b]">請求書アップロード</h1>
        <p className="mt-2 text-sm text-[#475569]">株式会社K.J 宛ての請求書を送信できます。金額などの入力は不要です。</p>
        <UploadForm />
      </div>
    </main>
  );
}
