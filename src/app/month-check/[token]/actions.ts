"use server";

import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { CHOICES, itemKey } from "@/lib/month-check";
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
    const sub = String(formData.get(`s:${k}`) ?? "");
    const substituteDate = choice === "ABSENT_SUB" ? sub : null;
    if (choice === "ABSENT_SUB" && !/^\d{4}-\d{2}-\d{2}$/.test(sub)) {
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
