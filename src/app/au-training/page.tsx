import { EstimateSimulator } from "../training/estimate/simulator";
import { checkTrainingToken } from "@/lib/training-link";

export const metadata = {
  title: "お支払い目安額 訓練用シミュレーター",
  // 取引先にURLを直接渡す用。検索には出さない
  robots: { index: false, follow: false },
};

// リンクごとに有効期限を確認するので、毎回サーバーで判定する
export const dynamic = "force-dynamic";

/**
 * 単独で開ける訓練用「お支払い目安額」シミュレーター(ログイン不要)。
 * 管理画面で作った専用リンク(3時間有効)でだけ開ける。
 * 入力はブラウザ内だけで計算・保持し、サーバー・DBへは何も送らない。
 */
export default async function AuTrainingPage({ searchParams }: { searchParams: Promise<{ t?: string | string[] }> }) {
  const sp = await searchParams;
  const t = Array.isArray(sp.t) ? sp.t[0] : sp.t;
  const { state } = await checkTrainingToken(t);
  if (state !== "ok") {
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-white px-6 text-center text-slate-900">
        <p className="text-xl font-black">{state === "expired" ? "このリンクは有効期限が切れています" : "このリンクは開けません"}</p>
        <p className="text-sm text-slate-700">お手数ですが、新しいリンクをお求めください。</p>
      </main>
    );
  }
  return <EstimateSimulator standalone />;
}
