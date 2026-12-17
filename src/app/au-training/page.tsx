import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { EstimateSimulator } from "../training/estimate/simulator";
import { checkTrainingSession, TRAINING_SESSION_COOKIE } from "@/lib/training-link";
import { Blocked, SessionGuard } from "./session-guard";

export const metadata = {
  title: "お支払い目安額 訓練用シミュレーター",
  // 取引先にURLを直接渡す用。検索には出さない
  robots: { index: false, follow: false },
};

// 利用券の期限を毎回サーバーで確認する
export const dynamic = "force-dynamic";

/**
 * 単独で開ける訓練用「お支払い目安額」シミュレーター(ログイン不要)。
 * URLを開くと、開いた時点から3時間だけ使える(同じブラウザでは延長されない)。
 * 入力はブラウザ内だけで計算・保持し、サーバー・DBへは何も送らない。
 */
export default async function AuTrainingPage({ searchParams }: { searchParams: Promise<{ e?: string | string[]; c?: string | string[] }> }) {
  const sp = await searchParams;
  const e = Array.isArray(sp.e) ? sp.e[0] : sp.e;
  const c = Array.isArray(sp.c) ? sp.c[0] : sp.c;
  const store = await cookies();
  const s = await checkTrainingSession(store.get(TRAINING_SESSION_COOKIE)?.value);
  if (s.state === "ok" && s.exp) {
    return (
      <SessionGuard expiresAt={s.exp}>
        <EstimateSimulator standalone />
      </SessionGuard>
    );
  }
  // 利用券がなく、まだ使い始めていない・理由の表示もない → 入口で3時間の利用券を受け取る
  if (!e && !c) redirect("/au-training/start");
  if (c) return <Blocked title="ブラウザのCookieが無効のため開けません" note="Cookieを有効にして、もう一度開いてください。" />;
  const title =
    e === "used" || s.state === "expired" ? "ご利用時間(3時間)が終了しました" : e === "expired" ? "このリンクは有効期限が切れています" : "このリンクは開けません";
  return <Blocked title={title} />;
}
