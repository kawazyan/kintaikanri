import { prisma } from "@/lib/prisma";
import { getLineToken, sendLinePush } from "@/lib/line";
import { TRANSFER_NOTIFY_EMPLOYEE_CODE } from "@/lib/transfer-request-notify";
import { isDemoMode } from "@/lib/demo";
import { toJstDateValue, toJstTimeValue } from "@/lib/time";

const ADMIN_URL = "https://kintai-joyxseed.vercel.app/admin/received-invoices";
// いたずらで LINE の無料枠を使い切らないように、到着通知は1日10件まで。
const DAILY_NOTIFY_LIMIT = 10;

export const addDays = (dateKey: string, n: number) => new Date(Date.parse(`${dateKey}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
export const dateLabel = (dateKey: string) => {
  const d = new Date(`${dateKey}T00:00:00Z`);
  return `${d.getUTCFullYear()}/${d.getUTCMonth() + 1}/${d.getUTCDate()}(${"日月火水木金土"[d.getUTCDay()]})`;
};
const yen = (n: number | null) => (n === null ? "金額未入力" : `${n.toLocaleString("ja-JP")}円`);

async function targetGroup() {
  if (isDemoMode()) return null; // デモはLINEを外部に送らない
  if (!getLineToken("default")) return null;
  const staff = await prisma.staff.findFirst({ where: { employeeCode: TRANSFER_NOTIFY_EMPLOYEE_CODE }, select: { lineGroupId: true } });
  return staff?.lineGroupId ?? null;
}

// アップロード直後の通知。失敗してもアップロードは成功扱い(例外を投げない)。
export async function notifyReceivedInvoice(id: string) {
  try {
    const now = new Date();
    const today = toJstDateValue(now);
    const count = await prisma.receivedInvoice.count({ where: { createdAt: { gte: new Date(`${today}T00:00:00+09:00`) } } });
    const group = await targetGroup();
    const inv = await prisma.receivedInvoice.findUnique({ where: { id }, omit: { fileData: true } });
    if (!group || !inv || count > DAILY_NOTIFY_LIMIT) return;
    const urgent = inv.dueDate !== null && inv.dueDate <= addDays(today, 7);
    const lines = [
      urgent ? "【請求書が届きました・期限が近いです】" : "【請求書が届きました】",
      `取引先: ${inv.vendorName ?? "未入力"}`,
      `金額: ${yen(inv.amount)}`,
      ...(inv.dueDate ? [`支払期限: ${dateLabel(inv.dueDate)}`] : []),
      "支払い期限や内訳を確認して承認してください",
      ADMIN_URL,
    ];
    if ((await sendLinePush(group, lines.join("\n"), `received-invoice:${id}`)) && urgent) {
      await prisma.receivedInvoice.update({ where: { id }, data: { urgentSentAt: now } });
    }
  } catch (e) {
    console.error("received invoice notify failed", e);
  }
}

// 朝9時台: 支払予定日の3日前になった未払いと、期限が7日以内の未確認をまとめて1通で知らせる(各請求書につき1回)。
export async function sendReceivedInvoiceReminder(now: Date): Promise<"skipped" | "none" | "sent" | "failed"> {
  const time = toJstTimeValue(now);
  if (!(time >= "09:00" && time < "10:00")) return "skipped";
  const group = await targetGroup();
  if (!group) return "skipped";
  const today = toJstDateValue(now);
  const [due, unconfirmed] = await Promise.all([
    prisma.receivedInvoice.findMany({
      where: { confirmedAt: { not: null }, paidDate: null, remindedAt: null, payDate: { lte: addDays(today, 3) } },
      orderBy: { payDate: "asc" },
      omit: { fileData: true },
    }),
    prisma.receivedInvoice.findMany({
      where: { confirmedAt: null, paidDate: null, urgentSentAt: null, dueDate: { lte: addDays(today, 7) } },
      orderBy: { dueDate: "asc" },
      omit: { fileData: true },
    }),
  ]);
  if (!due.length && !unconfirmed.length) return "none";
  const lines = ["【受け取った請求書のリマインド】"];
  if (due.length) lines.push("■支払予定", ...due.map((i) => `${dateLabel(i.payDate!)} ${i.vendorName} ${yen(i.amount)}`));
  if (unconfirmed.length) lines.push("■未確認で期限が近い", ...unconfirmed.map((i) => `期限${dateLabel(i.dueDate!)} ${i.vendorName ?? "取引先未入力"} ${yen(i.amount)}`));
  lines.push(ADMIN_URL);
  if (!(await sendLinePush(group, lines.join("\n"), `received-invoice-reminder:${today}:${[...due, ...unconfirmed].map((i) => i.id).join(",")}`))) return "failed";
  await prisma.receivedInvoice.updateMany({ where: { id: { in: due.map((i) => i.id) } }, data: { remindedAt: now } });
  await prisma.receivedInvoice.updateMany({ where: { id: { in: unconfirmed.map((i) => i.id) } }, data: { urgentSentAt: now } });
  return "sent";
}
