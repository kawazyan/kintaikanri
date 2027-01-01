import { prisma } from "@/lib/prisma";
import { activeShiftRules, normName, type BillingTerms } from "@/lib/billing-terms";
import { buildInvoiceDraft, NO_BILLABLE_WORK_MESSAGE, type StatementSnapshot } from "@/lib/invoice-draft";
import { INVOICE_KIND_WORK } from "@/lib/invoice-kind";
import { decideInvoiceAction, invoiceNotice, lostInRebuild } from "@/lib/month-check-invoice";
import { loadMonthCheck } from "@/lib/month-check-data";
import { getLineToken, sendLinePush } from "@/lib/line";
import { TRANSFER_NOTIFY_EMPLOYEE_CODE } from "@/lib/transfer-request-notify";

const yen = (n: number) => `¥${n.toLocaleString("ja-JP")}`;

// 反映した回答があれば、関係する取引先の請求下書きを作り直す/作る(cronから毎分呼ぶ)。
// 同じ回答には1回だけ動く(記録は LineDailySummary の month-check-invoice:月:取引先:最後の反映日時)。
export async function syncMonthCheckInvoices(now: Date) {
  const answers = await prisma.monthCheckAnswer.findMany({
    where: { appliedAt: { gte: new Date(now.getTime() - 14 * 86_400_000) } },
    select: { staffId: true, date: true, appliedAt: true },
  });
  if (!answers.length) return "skipped" as const;

  const target = await prisma.staff.findFirst({ where: { employeeCode: TRANSFER_NOTIFY_EMPLOYEE_CODE }, select: { lineGroupId: true } });
  const groupId = target?.lineGroupId ?? "";
  const clients = await prisma.client.findMany({ select: { id: true, name: true, billingTerms: true } });
  const staff = await prisma.staff.findMany({ select: { id: true, name: true } });
  let done = 0;

  for (const yearMonth of [...new Set(answers.map((a) => a.date.slice(0, 7)))]) {
    const monthAnswers = answers.filter((a) => a.date.startsWith(yearMonth));
    const orders = await prisma.workOrder.findMany({
      where: { yearMonth, status: { in: ["APPROVED", "CHANGES_PENDING", "TERMINATED"] } },
      select: { clientId: true, staffAssignments: { where: { active: true }, select: { staffId: true } } },
    });
    const notes: string[] = [];
    let open: Set<string> | null = null;

    for (const client of clients) {
      const names = new Set(activeShiftRules((client.billingTerms ?? {}) as BillingTerms, yearMonth).map((r) => normName(r.staffName)));
      const ids = new Set(staff.filter((s) => names.has(normName(s.name))).map((s) => s.id));
      for (const o of orders) if (o.clientId === client.id) for (const a of o.staffAssignments) if (a.staffId) ids.add(a.staffId);
      const mine = monthAnswers.filter((a) => ids.has(a.staffId));
      if (!mine.length) continue;
      const last = Math.max(...mine.map((a) => a.appliedAt!.getTime()));
      const dateKey = `month-check-invoice:${yearMonth}:${client.id}:${last}`;
      if (await prisma.lineDailySummary.findFirst({ where: { dateKey }, select: { dateKey: true } })) continue;

      const where = { clientId: client.id, yearMonth, kind: INVOICE_KIND_WORK, branch: null };
      const latest = await prisma.invoice.findFirst({
        where,
        orderBy: { revision: "desc" },
        select: { id: true, status: true, statement: true, invoiceNumber: true, revision: true, totalInclTax: true, createdAt: true },
      });
      // 回答より後に作った下書きには、もう入っている。
      if (latest?.status === "DRAFT" && latest.createdAt.getTime() > last) continue;
      open ??= new Set((await loadMonthCheck(yearMonth)).filter((r) => r.open.length).map((r) => r.id));
      const waiting = staff.filter((s) => ids.has(s.id) && open!.has(s.id)).map((s) => s.name);
      const statement = (latest?.statement ?? null) as unknown as StatementSnapshot | null;
      const action = decideInvoiceAction(latest ? { status: latest.status, statement } : null, waiting);
      if (action.kind === "WAIT") continue; // そろった回答が反映されたときに作る

      try {
        await prisma.lineDailySummary.create({ data: { dateKey, groupId } });
      } catch {
        continue; // 別の回が処理中
      }
      done++;
      try {
        if (action.kind === "MANUAL") {
          notes.push(`${client.name}：${action.reason}`);
        } else if (action.kind === "CREATE") {
          const { id } = await buildInvoiceDraft(client.id, yearMonth);
          const made = await prisma.invoice.findUniqueOrThrow({ where: { id }, select: { totalInclTax: true } });
          notes.push(`${client.name}：下書きを作りました（税込 ${yen(made.totalInclTax)}）`);
        } else {
          notes.push(`${client.name}：${await rebuild(client.id, yearMonth, latest!, statement!)}`);
        }
      } catch (e) {
        const message = e instanceof Error ? e.message : String(e);
        if (message !== NO_BILLABLE_WORK_MESSAGE) notes.push(`${client.name}：⚠️自動で作れませんでした（${message.slice(0, 200)}）`);
      }
    }

    if (notes.length && groupId && getLineToken("default")) {
      const url = "https://kintaikanri-2.vercel.app/admin/invoices";
      await sendLinePush(groupId, invoiceNotice(yearMonth, notes, url).slice(0, 4900), `month-check-invoice:${yearMonth}:${now.getTime()}`);
    }
  }
  return done ? ("done" as const) : ("skipped" as const);
}

// 新しい下書きを作ってから古いものを消し、請求番号はそのまま使う。
async function rebuild(clientId: string, yearMonth: string, old: { id: string; invoiceNumber: string; revision: number; totalInclTax: number }, before: StatementSnapshot) {
  const { id } = await buildInvoiceDraft(clientId, yearMonth, { carryOver: true });
  const made = await prisma.invoice.findUniqueOrThrow({ where: { id }, select: { totalInclTax: true, statement: true } });
  const lost = lostInRebuild(before, made.statement as unknown as StatementSnapshot);
  if (lost.length) {
    await prisma.invoice.delete({ where: { id } });
    return `⚠️作り直すと${lost.join("・")}の分が消えるため、そのままにしています`;
  }
  // 作り直している間に承認・送付されていたら、古い方を残す。
  const removed = await prisma.invoice.deleteMany({ where: { id: old.id, status: "DRAFT" } });
  if (!removed.count) {
    await prisma.invoice.delete({ where: { id } });
    return "作り直し中に状態が変わったため、そのままにしています";
  }
  await prisma.invoice.update({ where: { id }, data: { invoiceNumber: old.invoiceNumber, revision: old.revision } });
  // 手で直した項目は新しい打刻より優先されるので、知らせに書く。
  const kept = ((made.statement as unknown as StatementSnapshot).warnings ?? []).filter((w) => w.includes("を引き継ぎました"));
  return [`下書きを作り直しました（税込 ${yen(old.totalInclTax)} → ${yen(made.totalInclTax)}）`, ...kept.map((w) => `　※${w}`)].join("\n");
}
