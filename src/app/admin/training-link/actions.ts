"use server";

import { headers } from "next/headers";
import { isAdmin } from "@/lib/auth";
import { createTrainingToken, TRAINING_LINK_TTL_SECONDS } from "@/lib/training-link";

export type TrainingLinkResult = { url: string; expiresAt: string } | { error: string } | null;

export async function issueTrainingLink(): Promise<TrainingLinkResult> {
  if (!(await isAdmin())) return { error: "管理者ログインが必要です" };
  const { token, exp } = await createTrainingToken(TRAINING_LINK_TTL_SECONDS);
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? "https";
  const url = `${proto}://${host}/au-training/start?t=${encodeURIComponent(token)}`;
  const expiresAt = new Date(exp * 1000).toLocaleString("ja-JP", { timeZone: "Asia/Tokyo", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });
  return { url, expiresAt };
}
