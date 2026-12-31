"use server";

import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { CHOICES, DATE_LABELS, itemKey, timeDetail } from "@/lib/month-check";
import { loadMonthCheck, readMonthCheckToken } from "@/lib/month-check-data";
import { notifyAnswers } from "@/lib/month-check-notify";
import { applyMonthCheck, type ApplyResult } from "@/lib/month-check-apply-run";

export async function saveAnswers(token: string, formData: FormData) {
  if (process.env.VERCEL_ENV === "preview" && token === "demo") redirect("/month-check/demo?saved=1");
  const session = await readMonthCheckToken(token);
  if (!session) redirect(`/month-check/${token}`);
  const [me] = await loadMonthCheck(session.yearMonth, session.staffId);
  let missingDate = false;
  const changed: { date: string; choice: string; detail: string | null; result: ApplyResult }[] = [];
  // いま聞いている項目だけを受け付ける。
  for (const item of me?.items ?? []) {
    const k = itemKey(item);
    const choice = String(formData.get(`c:${k}`) ?? "");
    if (!Object.hasOwn(CHOICES, choice)) continue;
    const needsDate = choice in DATE_LABELS;
    let substituteDate = needsDate ? String(formData.get(`${choice}:${k}`) ?? "") : null;
    if (choice === "LATE_EARLY") {
      // 遅刻・早退は、どちらかの時間が必要。
      substituteDate = timeDetail({ in: String(formData.get(`in:${k}`) ?? ""), out: String(formData.get(`out:${k}`) ?? "") });
      if (!substituteDate) {
        missingDate = true;
        continue;
      }
    }
    if (needsDate && !/^\d{4}-\d{2}-\d{2}$/.test(substituteDate!)) {
      missingDate = true;
      continue;
    }
    const before = me!.answers.find((x) => itemKey(x) === k);
    // 同じ内容の送り直しは、回答の時刻を変えない。
    if (before?.choice === choice && before.substituteDate === substituteDate) continue;
    await prisma.monthCheckAnswer.upsert({
      where: { staffId_date_issue: { staffId: session.staffId, date: item.date, issue: item.issue } },
      create: { staffId: session.staffId, date: item.date, issue: item.issue, choice, substituteDate },
      update: { choice, substituteDate, appliedAt: null, appliedBy: null, appliedShiftId: null },
    });
    // 回答したらその場で反映する。失敗しても回答は残し、知らせて手で直してもらう。
    const result = await applyMonthCheck({ staffId: session.staffId, date: item.date, issue: item.issue, choice, detail: substituteDate }, "本人の回答(自動反映)").catch((e): ApplyResult => {
      console.error("month-check apply failed", e);
      return { ok: false, reason: "反映中にエラーが起きました" };
    });
    changed.push({ date: item.date, choice, detail: substituteDate, result });
  }
  // 知らせが送れなくても、回答の保存は成功のままにする。
  if (changed.length) await notifyAnswers(me!.name, session.yearMonth, changed).catch((e) => console.error("month-check answer notify failed", e));
  redirect(`/month-check/${token}?saved=${missingDate ? "nodate" : "1"}`);
}
