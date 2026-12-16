import { prisma } from "@/lib/prisma";

// アプリ内の通知(管理画面・スタッフ画面のトップにアラートで出す)。
// 本番ではここから メール・公式LINE にも同じ内容を送る。デモでは送らず、管理画面の「通知」で見本を見られる。
export type NoticeAudience = "ADMIN" | "STAFF";

export async function addNotice(params: {
  audience: NoticeAudience;
  staffId?: string | null;
  kind: string;
  title: string;
  body: string;
  dedupeKey?: string;
}) {
  const data = {
    audience: params.audience,
    staffId: params.staffId ?? null,
    kind: params.kind,
    title: params.title,
    body: params.body,
    dedupeKey: params.dedupeKey ?? null,
  };
  if (params.dedupeKey) {
    // 同じ通知は1回だけ(締切前の案内など)
    await prisma.appNotice.upsert({ where: { dedupeKey: params.dedupeKey }, update: {}, create: data });
    return;
  }
  await prisma.appNotice.create({ data });
}

export const NOTICE_KIND_LABEL: Record<string, string> = {
  EXPENSE_EDITED: "経費の編集",
  EXPENSE_DEADLINE_SOON: "締切2時間前の案内",
  EXPENSE_SUBMITTED: "経費の申請",
  WAKE_UP: "起床報告",
};

// メールで送るときの見本
export function mailPreview(n: { title: string; body: string; audience: string }, staffName?: string | null) {
  const to = n.audience === "ADMIN" ? "管理者（通知先に登録したアドレス）" : `${staffName ?? "スタッフ"} 様（登録メールアドレス）`;
  const subject = `【勤怠管理】${n.title}`;
  const text = [
    n.audience === "ADMIN" ? "管理者各位" : `${staffName ?? ""} 様`,
    "",
    n.body,
    "",
    n.audience === "ADMIN" ? "管理画面で内容を確認してください。" : "スタッフ画面から確認・提出してください。",
    "",
    "※このメールは送信専用です。",
  ].join("\n");
  return { to, subject, text };
}

// 公式LINEで送るときの見本(LINEは1通につき受け取る人数分を数える。無料は月200通まで)
export function linePreview(n: { title: string; body: string }) {
  return `【${n.title}】\n${n.body}`;
}
