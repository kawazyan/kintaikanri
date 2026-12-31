"use server";

import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { applyMonthCheck, type ApplyTarget } from "@/lib/month-check-apply-run";

// 自動で反映できなかった回答を、管理画面から反映し直す。
export async function applyAnswer(t: ApplyTarget, formData: FormData) {
  await requireAdmin();
  const operatorName = String(formData.get("operatorName") ?? "").trim() || null;
  const result = await applyMonthCheck(t, operatorName);
  const msg = result.ok ? "反映しました。作成済みの請求書の下書きがあれば、作り直してください。" : `反映できませんでした: ${result.reason}`;
  redirect(`/admin/month-check?m=${t.date.slice(0, 7)}&msg=${encodeURIComponent(msg)}`);
}
