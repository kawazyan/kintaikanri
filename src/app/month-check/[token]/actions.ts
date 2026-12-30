"use server";

import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { CHOICES, DATE_LABELS, itemKey, timeDetail } from "@/lib/month-check";
import { loadMonthCheck, readMonthCheckToken } from "@/lib/month-check-data";

export async function saveAnswers(token: string, formData: FormData) {
  if (process.env.VERCEL_ENV === "preview" && token === "demo") redirect("/month-check/demo?saved=1");
  const session = await readMonthCheckToken(token);
  if (!session) redirect(`/month-check/${token}`);
  const [me] = await loadMonthCheck(session.yearMonth, session.staffId);
  let missingDate = false;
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
    await prisma.monthCheckAnswer.upsert({
      where: { staffId_date_issue: { staffId: session.staffId, date: item.date, issue: item.issue } },
      create: { staffId: session.staffId, date: item.date, issue: item.issue, choice, substituteDate },
      update: { choice, substituteDate },
    });
  }
  redirect(`/month-check/${token}?saved=${missingDate ? "nodate" : "1"}`);
}
