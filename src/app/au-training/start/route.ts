import { NextRequest, NextResponse } from "next/server";
import { checkTrainingSession, checkTrainingToken, createTrainingSession, TRAINING_SESSION_COOKIE, TRAINING_SESSION_TTL_SECONDS } from "@/lib/training-link";

export const dynamic = "force-dynamic";

/** 「このブラウザでは、すでに使い始めた」印。3時間たったあと、同じブラウザで開き直しても延びないようにする */
export const TRAINING_USED_COOKIE = "au_training_used";

/**
 * 入口。ログイン不要で、開いた時点から3時間使える利用券(Cookie)を渡してシミュレーターへ移動する。
 * - すでに有効な利用券があれば、作り直さない(開き直しで3時間が延びないように)。
 * - 管理画面で作った専用リンク(?t=)でも開ける(こちらは使用済みの印があっても新しく3時間)。
 * - 使い始めたブラウザで3時間が過ぎたあと、リンクなしで開き直しても、新しい3時間にはならない。
 */
export async function GET(req: NextRequest) {
  const dest = (q = "") => new URL(`/au-training${q}`, req.url);
  const existing = await checkTrainingSession(req.cookies.get(TRAINING_SESSION_COOKIE)?.value);
  if (existing.state === "ok") return NextResponse.redirect(dest());

  const t = req.nextUrl.searchParams.get("t");
  if (t) {
    const link = await checkTrainingToken(t);
    if (link.state !== "ok") return NextResponse.redirect(dest(link.state === "expired" ? "?e=expired" : "?e=invalid"));
  } else if (req.cookies.get(TRAINING_USED_COOKIE)?.value) {
    return NextResponse.redirect(dest("?e=used"));
  }

  const { token } = await createTrainingSession();
  const res = NextResponse.redirect(dest("?c=1"));
  const base = { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax" as const, path: "/au-training" };
  res.cookies.set(TRAINING_SESSION_COOKIE, token, { ...base, maxAge: TRAINING_SESSION_TTL_SECONDS });
  res.cookies.set(TRAINING_USED_COOKIE, "1", { ...base, maxAge: 60 * 60 * 24 * 30 });
  return res;
}
