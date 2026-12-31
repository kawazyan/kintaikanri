import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { findClockDuplicateError } from "@/lib/clock-duplicate";
import { planFor } from "@/lib/month-check-apply-data";

export type ApplyTarget = { staffId: string; date: string; issue: string; choice: string; detail: string | null };
export type ApplyResult = { ok: true; summary: string } | { ok: false; reason: string };

// 保存済みの回答を、打刻・欠勤・シフトに反映する。今の記録から判断し直し、迷う形は反映しない。
export async function applyMonthCheck(t: ApplyTarget, operatorName: string | null): Promise<ApplyResult> {
  const answer = await prisma.monthCheckAnswer.findUnique({ where: { staffId_date_issue: { staffId: t.staffId, date: t.date, issue: t.issue } } });
  if (!answer || answer.choice !== t.choice || answer.substituteDate !== t.detail) return { ok: false, reason: "回答が変わりました。もう一度確認してください" };
  // 同じ回答を同時に2回反映しないように、先に押さえる(updatedAt は本人が回答した時刻なので変えない)。
  const claimed = await prisma.monthCheckAnswer.updateMany({
    where: { id: answer.id, OR: [{ appliedAt: null }, { appliedAt: { lt: new Date(Date.now() - 60_000) } }] },
    data: { appliedAt: new Date(), appliedBy: operatorName, updatedAt: answer.updatedAt },
  });
  if (!claimed.count) return { ok: false, reason: "反映中です" };
  const release = () => prisma.monthCheckAnswer.update({ where: { id: answer.id }, data: { appliedAt: null, appliedBy: null, updatedAt: answer.updatedAt } });
  try {
    const result = await write(t, operatorName, answer);
    if (!result.ok) await release();
    return result;
  } catch (e) {
    await release();
    throw e;
  }
}

async function write(t: ApplyTarget, operatorName: string | null, answer: { id: string; updatedAt: Date }): Promise<ApplyResult> {
  const plan = await planFor(t);
  if (!plan.ok) return { ok: false, reason: plan.reason };
  const { shift, action } = plan;

  if (action.kind === "CLOCK") {
    for (const c of action.clocks) {
      const error = await findClockDuplicateError({ staffId: t.staffId, type: c.type, shiftId: shift.id, timestamp: c.timestamp });
      if (error) return { ok: false, reason: error };
    }
    await prisma.$transaction(async (tx) => {
      for (const c of action.clocks) {
        const created = await tx.clockRecord.create({
          data: { staffId: t.staffId, type: c.type, timestamp: c.timestamp, storeName: shift.storeName, shiftId: shift.id, editedByAdmin: true },
        });
        await tx.clockRecordHistory.create({
          data: { clockRecordId: created.id, staffId: t.staffId, changeType: "CREATE", after: JSON.parse(JSON.stringify(created)), operatorName },
        });
      }
    });
  } else if (action.kind === "ABSENCE") {
    await prisma.irregularReport.create({
      data: {
        staffId: t.staffId,
        targetDate: new Date(`${t.date}T00:00:00+09:00`),
        reportType: "ABSENCE",
        reason: "月末の打刻確認の回答",
        details: "本人が「欠勤(振替なし)」と回答",
        status: "RESOLVED",
        reviewerName: operatorName,
        reviewedAt: new Date(),
      },
    });
  } else {
    await prisma.$transaction(async (tx) => {
      const before = await tx.shift.findUniqueOrThrow({ where: { id: shift.id } });
      const history = (shiftId: string, changeType: string, after: object, prev?: object) =>
        tx.shiftHistory.create({
          data: { shiftId, staffId: t.staffId, changeType, before: prev && JSON.parse(JSON.stringify(prev)), after: JSON.parse(JSON.stringify(after)) },
        });
      if (action.kind === "MOVE") {
        const updated = await tx.shift.update({ where: { id: shift.id }, data: { startTime: action.startTime, endTime: action.endTime } });
        await history(shift.id, "UPDATE", updated, before);
        return;
      }
      // 振替は、シフト変更申請の承認と同じく、元を取り消して振替日に作る。
      const cancel = { cancelledAt: new Date(), cancellationReason: "月末の打刻確認の回答による振替", cancelledBy: operatorName };
      await tx.shift.update({ where: { id: shift.id }, data: cancel });
      await history(shift.id, "UPDATE", cancel, before);
      const created = await tx.shift.create({
        data: {
          staffId: t.staffId,
          workType: before.workType,
          carrier: before.carrier,
          storeName: before.storeName,
          startTime: action.startTime,
          endTime: action.endTime,
          unitAmount: before.unitAmount,
          workOrderStaffId: before.workOrderStaffId,
        },
      });
      await history(created.id, "CREATE", created);
    });
  }

  // updatedAt は本人が回答した時刻なので、変えずに残す。
  await prisma.monthCheckAnswer.update({ where: { id: answer.id }, data: { appliedAt: new Date(), appliedBy: operatorName, appliedShiftId: shift.id, updatedAt: answer.updatedAt } });

  for (const p of ["/admin/month-check", "/admin/records", "/admin/shifts", "/clock", "/titles"]) revalidatePath(p);
  return { ok: true, summary: plan.summary };
}
