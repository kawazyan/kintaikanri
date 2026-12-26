"use server";

import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { MAX_UPLOAD, checkPassword, clearCompanySession, logEvent, newToken, pngFromDataUrl, requireCompany, setCompanySession, sha256 } from "@/lib/esign";
import { parseFields, type Fields } from "@/lib/esign-fields";
import { stamp, toPdf } from "@/lib/esign-pdf";
import { sendMailStrict } from "@/lib/mail";
import { isDemoMode } from "@/lib/demo";
import { findTemplate, payError } from "@/lib/esign-templates";
import { renderTemplate } from "@/lib/esign-template-pdf";
import { seedSamples } from "@/lib/esign-sample";

export async function login(formData: FormData) {
  const loginId = String(formData.get("loginId") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const c = await prisma.contractCompany.findUnique({ where: { loginId } });
  if (!c || (c.lockedUntil && c.lockedUntil > new Date())) redirect("/contracts/login?error=1");
  if (!checkPassword(password, c.passwordHash)) {
    const failed = c.failedLogins + 1; // 5回失敗で15分止める
    await prisma.contractCompany.update({ where: { id: c.id }, data: failed >= 5 ? { failedLogins: 0, lockedUntil: new Date(Date.now() + 15 * 60_000) } : { failedLogins: failed } });
    redirect("/contracts/login?error=1");
  }
  await prisma.contractCompany.update({ where: { id: c.id }, data: { failedLogins: 0, lockedUntil: null } });
  await seedSamples(c.id, c.name);
  await setCompanySession(c.id);
  redirect("/contracts");
}

export async function logout() {
  await clearCompanySession();
  redirect("/contracts/login");
}

// 新しい契約書(送付用)と、紙で結んだ過去の契約書の登録
export async function createContract(formData: FormData) {
  const company = await requireCompany();
  const past = formData.get("past") === "1";
  const back = `/contracts/new${past ? "?past=1&" : "?"}error=`;
  const partnerName = String(formData.get("partnerName") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim() || null;
  const title = String(formData.get("title") ?? "").trim();
  const signedOn = String(formData.get("signedOn") ?? "");
  const file = formData.get("file");
  if (!partnerName || !title || (past ? !/^\d{4}-\d{2}-\d{2}$/.test(signedOn) : !email)) redirect(back + "input");
  if (!(file instanceof File) || file.size === 0 || file.size > MAX_UPLOAD) redirect(back + "file");
  let pdf: Uint8Array<ArrayBuffer>;
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (!past && Buffer.from(bytes.subarray(0, 4)).toString() !== "%PDF") throw new Error("pdf only");
    pdf = await toPdf(bytes);
  } catch {
    redirect(back + "file");
  }
  const partner = await prisma.contractPartner.upsert({
    where: { companyId_name: { companyId: company.id, name: partnerName } },
    create: { companyId: company.id, name: partnerName, email },
    update: email ? { email } : {},
  });
  const contract = await prisma.contract.create({
    data: { companyId: company.id, partnerId: partner.id, title, originalPdf: pdf, originalHash: sha256(pdf), status: past ? "MANUAL" : "DRAFT", signedOn: past ? signedOn : null },
  });
  await logEvent(contract.id, past ? "過去の契約書を登録" : "下書きを作成");
  redirect(past ? `/contracts/partners/${partner.id}` : `/contracts/${contract.id}`);
}

// 自社が押印して、取引先へ送る
export async function sendContract(id: string, formData: FormData) {
  const company = await requireCompany();
  const contract = await prisma.contract.findFirst({ where: { id, companyId: company.id, status: "DRAFT" }, include: { partner: true } });
  if (!contract) redirect("/contracts");
  const seal = pngFromDataUrl(formData.get("seal"));
  let fields = null;
  try {
    fields = parseFields(JSON.parse(String(formData.get("fields") ?? "null")));
  } catch {}
  if (!seal || !fields || !contract.partner.email) redirect(`/contracts/${id}?error=input`);
  const ok = await deliver(company, contract, fields, seal);
  if (!ok) redirect(`/contracts/${id}?error=mail`);
  if (formData.get("saveSeal")) await prisma.contractCompany.update({ where: { id: company.id }, data: { sealPng: seal } });
  redirect(`/contracts/${id}`);
}

// 自社の印を付けて「署名待ち」にし、取引先へ知らせる
async function deliver(
  company: { name: string },
  contract: { id: string; title: string; originalPdf: Uint8Array; partner: { name: string; email: string | null } },
  fields: Fields,
  seal: Uint8Array<ArrayBuffer>,
) {
  await stamp(contract.originalPdf, fields, { ownSeal: seal }); // 重ねられないPDFはここで止める
  const email = contract.partner.email!;
  const token = newToken();
  if (!isDemoMode()) {
    const base = process.env.NEXT_PUBLIC_APP_URL;
    if (!base) return false;
    try {
      await sendMailStrict({ to: [email], subject: `【${company.name}】契約書の署名のお願い：${contract.title}`, text: `${contract.partner.name} ${contract.title.includes("雇用") ? "様" : "御中"}\n\n${company.name}より、契約書の確認と署名のお願いです。\n次のページを開き、内容をご確認ください。\n${base}/sign/${token}\n` });
    } catch {
      return false;
    }
  }
  await prisma.contract.update({ where: { id: contract.id }, data: { status: "SENT", token, fields, ownSealPng: seal, sentAt: new Date() } });
  await logEvent(contract.id, "自社が押印して送付", email);
  return true;
}

// ひな形から発行する。intent=send ならそのまま送り、preview なら下書きで止める
export async function issueFromTemplate(key: string, formData: FormData) {
  const company = await requireCompany();
  const t = findTemplate(key);
  if (!t) redirect("/contracts/templates");
  const back = `/contracts/templates/${key}?error=`;
  const partnerName = String(formData.get("partnerName") ?? "").trim().slice(0, 80);
  const email = String(formData.get("email") ?? "").trim();
  const values = Object.fromEntries(t.inputs.map((i) => [i.name, String(formData.get(`v_${i.name}`) ?? "").trim().slice(0, 1000)]));
  const send = formData.get("intent") === "send";
  const seal = pngFromDataUrl(formData.get("seal"));
  if (!partnerName || !email || t.inputs.some((i) => !i.optional && !values[i.name]) || payError(values)) redirect(back + "input");
  if (send && !seal) redirect(back + "seal");
  const { pdf, fields } = await renderTemplate(t, values, company.name, partnerName);
  const partner = await prisma.contractPartner.upsert({
    where: { companyId_name: { companyId: company.id, name: partnerName } },
    create: { companyId: company.id, name: partnerName, email },
    update: { email },
  });
  const contract = await prisma.contract.create({
    data: { companyId: company.id, partnerId: partner.id, title: t.title, originalPdf: pdf, originalHash: sha256(pdf), fields },
  });
  await logEvent(contract.id, "ひな形から作成");
  if (seal) await prisma.contractCompany.update({ where: { id: company.id }, data: { sealPng: seal } });
  if (send && !(await deliver(company, { ...contract, partner }, fields, seal!))) redirect(`/contracts/${contract.id}?error=mail`);
  redirect(`/contracts/${contract.id}`);
}

export async function cancelContract(id: string) {
  const company = await requireCompany();
  const res = await prisma.contract.updateMany({ where: { id, companyId: company.id, status: { in: ["DRAFT", "SENT"] } }, data: { status: "CANCELED", token: null } });
  if (res.count) await logEvent(id, "取り消し");
  redirect("/contracts");
}
