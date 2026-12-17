import { NextRequest, NextResponse } from "next/server";
import { checkTrainingSession, checkTrainingToken, createTrainingSession, TRAINING_SESSION_COOKIE, TRAINING_SESSION_TTL_SECONDS } from "@/lib/training-link";

export const dynamic = "force-dynamic";

/**
 * 専用リンクの入口。リンクが有効なら、開いた時点から3時間使える利用券(Cookie)を渡して
 * シミュレーターへ移動する。すでに有効な利用券があれば、作り直さない(開き直しで3時間が延びないように)。
 */
export async function GET(req: NextRequest) {
  const dest = (q = "") => new URL(`/au-training${q}`, req.url);
  const existing = await checkTrainingSession(req.cookies.get(TRAINING_SESSION_COOKIE)?.value);
  if (existing.state === "ok") return NextResponse.redirect(dest());

  const link = await checkTrainingToken(req.nextUrl.searchParams.get("t") ?? undefined);
  if (link.state !== "ok") return NextResponse.redirect(dest(link.state === "expired" ? "?e=expired" : "?e=invalid"));

  const { token } = await createTrainingSession();
  const res = NextResponse.redirect(dest());
  res.cookies.set(TRAINING_SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: TRAINING_SESSION_TTL_SECONDS,
    path: "/au-training",
  });
  return res;
}
