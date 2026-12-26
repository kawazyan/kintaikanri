"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { isSigner, logEvent, newCode, pngFromDataUrl, setSignerSession, sha256 } from "@/lib/esign";
import { emailList, parseFields } from "@/lib/esign-fields";
import { appendRecord, stamp } from "@/lib/esign-pdf";
import { sendMailStrict } from "@/lib/mail";
import { isDemoMode } from "@/lib/demo";
import { jstTime } from "@/components/esign/shell";

const find = (token: string) => prisma.contract.findUnique({ where: { token }, include: { partner: true, company: { select: { name: true } } } });

export async function sendCode(token: string) {
  const c = await find(token);
  if (!c || (c.status !== "SENT" && c.status !== "SIGNED") || !c.partner.email) redirect(`/sign/${token}`);
  if (c.codeSentAt && Date.now() - c.codeSentAt.getTime() < 60_000) redirect(`/sign/${token}?step=code&error=wait`);
  const code = newCode();
  if (!isDemoMode()) {
    try {
      await sendMailStrict({ to: emailList(c.partner.email), subject: "契約書の確認コード", text: `確認コード：${code}\n10分以内に入力してください。` });
    } catch {
      redirect(`/sign/${token}?error=mail`);
    }
  }
  await prisma.contract.update({ where: { id: c.id }, data: { codeHash: sha256(`${c.id}:${code}`), codeExpiresAt: new Date(Date.now() + 10 * 60_000), codeAttempts: 0, codeSentAt: new Date() } });
  // お試し環境だけ、コードを画面に出す(メールは送らないため)
  if (isDemoMode()) (await cookies()).set("esign_demo_code", code, { httpOnly: true, sameSite: "lax", maxAge: 600, path: "/sign" });
  await logEvent(c.id, "確認コードを送信");
  redirect(`/sign/${token}?step=code`);
}

export async function verifyCode(token: string, formData: FormData) {
  const c = await find(token);
  if (!c || (c.status !== "SENT" && c.status !== "SIGNED")) redirect(`/sign/${token}`);
  // 試行回数を先に増やす(同時に何度も送られても5回まで)
  const counted = await prisma.contract.updateMany({ where: { id: c.id, codeAttempts: { lt: 5 }, codeExpiresAt: { gt: new Date() } }, data: { codeAttempts: { increment: 1 } } });
  if (!counted.count) redirect(`/sign/${token}?error=expired`);
  if (c.codeHash !== sha256(`${c.id}:${String(formData.get("code") ?? "").trim()}`)) redirect(`/sign/${token}?step=code&error=code`);
  await prisma.contract.update({ where: { id: c.id }, data: { codeHash: null } });
  await setSignerSession(c.id);
  await logEvent(c.id, "取引先がメールで本人確認");
  redirect(`/sign/${token}`);
}

export async function sign(token: string, formData: FormData) {
  const c = await find(token);
  if (!c || c.status !== "SENT" || c.signedAt || !(await isSigner(c.id))) redirect(`/sign/${token}`);
  const signerName = String(formData.get("signerName") ?? "").trim().slice(0, 60);
  const signature = pngFromDataUrl(formData.get("signature"));
  const seal = pngFromDataUrl(formData.get("seal"));
  const fields = parseFields(c.fields);
  if (!signerName || !signature || !seal || !formData.get("agree") || !fields) redirect(`/sign/${token}?error=input`);
  const signedAt = new Date();
  // 自社の印がまだ無い契約は、取引先が先に署名し、自社の承認で締結になる
  if (!c.ownSealPng) {
    const partnerOnly = await stamp(c.originalPdf, fields, { partnerSign: signature, partnerSeal: seal });
    const res = await prisma.contract.updateMany({ where: { id: c.id, status: "SENT", signedAt: null }, data: { signedPdf: partnerOnly, signedAt, signerName } });
    if (res.count) await logEvent(c.id, "取引先が署名・押印", signerName);
    redirect(`/sign/${token}`);
  }
  await logEvent(c.id, "取引先が署名・押印", signerName);
  const events = await prisma.contractEvent.findMany({ where: { contractId: c.id }, orderBy: { createdAt: "asc" } });
  const last = events[events.length - 1];
  const stamped = await stamp(c.originalPdf, fields, { ownSeal: c.ownSealPng, partnerSign: signature, partnerSeal: seal });
  const signedPdf = await appendRecord(stamped, [
    ["契約書", c.title],
    ["契約番号", c.id],
    ["甲(送付した法人)", c.company.name],
    ["乙(取引先)", c.partner.name],
    ["署名した方", signerName],
    ["確認したメール", c.partner.email ?? ""],
    ["送付日時(日本時間)", c.sentAt ? jstTime(c.sentAt) : ""],
    ["締結日時(日本時間)", jstTime(signedAt)],
    ["接続元IP", last?.ip ?? "取得なし"],
    ["端末情報", last?.userAgent ?? "取得なし"],
    ["元のPDFの照合値(SHA-256)", c.originalHash],
  ]);
  // 二重送信しても、締結は1回だけ
  await prisma.contract.updateMany({ where: { id: c.id, status: "SENT" }, data: { status: "SIGNED", signedPdf, signedAt, signerName } });
  redirect(`/sign/${token}`);
}
