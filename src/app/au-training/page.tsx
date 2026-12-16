import { EstimateSimulator } from "../training/estimate/simulator";

export const metadata = {
  title: "お支払い目安額 訓練用シミュレーター",
  // 取引先にURLを直接渡す用。検索には出さない
  robots: { index: false, follow: false },
};

/**
 * 単独で開ける訓練用「お支払い目安額」シミュレーター(ログイン不要)。
 * 入力はブラウザ内だけで計算・保持し、サーバー・DBへは何も送らない。
 */
export default function AuTrainingPage() {
  return <EstimateSimulator standalone />;
}
