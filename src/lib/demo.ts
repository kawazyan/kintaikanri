// デモ環境(DEMO_MODE=1)の判定。メール・LINEを外部に送らず、通知はアプリ内の通知とプレビューだけにする。
export function isDemoMode() {
  return process.env.DEMO_MODE === "1";
}
