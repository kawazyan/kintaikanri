"use server";

import { randomBytes } from "crypto";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { logEvent, newToken, pngFromDataUrl, setCompanySession, sha256 } from "@/lib/esign";
import { draftOf, emailList, parseFields, partyOf, type Party } from "@/lib/esign-fields";
import { appendRecord, stamp } from "@/lib/esign-pdf";
import { OWN_INFO_ACTION, ownCompany, type OwnInfo } from "@/lib/esign-own";
import { findTemplate, payError } from "@/lib/esign-templates";
import { renderOwnBlock, renderTemplate } from "@/lib/esign-template-pdf";
import { sendMailStrict } from "@/lib/mail";
import { isDemoMode } from "@/lib/demo";
import { jstTime } from "@/components/esign/shell";

const PAGE = "/admin/contract-issue";

const readOwn = (formData: FormData, name: string): OwnInfo => {
  const get = (k: string) => String(formData.get(`own_${k}`) ?? "").trim().slice(0, 120);
  return { name, postalCode: get("postalCode"), address: get("address"), phone: get("phone"), representative: get("representative") };
};

export type IssueState = { error?: string; preview?: string } | null;

// 署名捺印の依頼を送る(自社の印は、承認するときに付ける)。
// 相手の情報は、こちらで入力するか、相手に入力してもらうかを選べる。
export async function issueRequest(_: IssueState, formData: FormData): Promise<IssueState> {
  await requireAdmin();
  const get = (k: string, max = 100) => String(formData.get(k) ?? "").trim().slice(0, max);
  const t = findTemplate(get("template"));
  if (!t || t.person) return { error: "契約書の種類を選んでください。" };
  const byPartner = get("mode") === "partner";
  const emails = [...new Set(formData.getAll("email").map((v) => String(v).trim()).filter(Boolean))].slice(0, 10);
  const info = { contactName: get("contactName"), contactPhone: get("contactPhone", 20), name: get("name", 80), representative: get("representative", 60), postalCode: get("postalCode", 10), address: get("address", 120), phone: get("phone", 20) };
  const party: Party = byPartner ? { contactName: "", contactPhone: "", name: "", representative: "", postalCode: "", address: "", phone: "", emails } : { ...info, emails };
  const values = Object.fromEntries(t.inputs.map((i) => [i.name, get(`v_${i.name}`, 1000)]));
  if (t.parties[0] !== t.parties[1]) values.ownSide = get("ownSide") === "乙" ? "乙" : "甲";
  // プレビューは入力がそろっていなくても見られる(未入力は空欄で表示する)
  const preview = formData.get("intent") === "preview";
  if (!preview && (!emails.length || (!byPartner && Object.values(info).some((v) => !v)) || t.inputs.some((i) => !i.optional && !values[i.name]))) return { error: "入力もれがあります。" };
  const wrongDay = payError(values);
  if (!preview && wrongDay) return { error: wrongDay };
  if (!preview && emails.some((e) => !/^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/.test(e))) return { error: "メールアドレスの形を確認してください。" };

  const company = await ownCompany();
  const own = readOwn(formData, company.name);
  // 相手が入力する場合は、入力されるまで相手の欄を空けた下書きにしておく
  const partnerName = byPartner ? `先方入力待ち（${emails[0]}）` : party.name;
  const { pdf, fields } = byPartner
    ? await renderTemplate(t, values, company.name, "（先方の法人名）", "")
    : await renderTemplate(t, values, company.name, party.name || "（先方の法人名）", [party.postalCode && `〒${party.postalCode}`, party.address, party.phone && `電話 ${party.phone}`].filter(Boolean).join("\n"), party.representative);
  // プレビューは保存も送付もしない
  if (preview) return { preview: `data:application/pdf;base64,${Buffer.from(pdf).toString("base64")}` };
  const token = newToken();
  if (!isDemoMode()) {
    const base = process.env.NEXT_PUBLIC_APP_URL;
    if (!base) return { error: "メールの設定がありません。" };
    const to = byPartner ? "ご担当者様" : `${party.name}\n${party.contactName} 様`;
    try {
      await sendMailStrict({ to: emails, subject: `【${company.name}】契約書の捺印のお願い：${t.title}`, text: `${to}\n\n${company.name}より、契約書の確認と捺印のお願いです。\n次のページを開き、内容をご確認ください。\n${base}/sign/${token}\n` });
    } catch {
      return { error: "メールを送れませんでした。" };
    }
  }
  const partner = await prisma.contractPartner.upsert({
    where: { companyId_name: { companyId: company.id, name: partnerName } },
    create: { companyId: company.id, name: partnerName, email: emails.join(",") },
    update: { email: emails.join(",") },
  });
  const contract = await prisma.contract.create({
    data: { companyId: company.id, partnerId: partner.id, title: t.title, originalPdf: pdf, originalHash: sha256(pdf), fields: { ...fields, party, tpl: { key: t.key, values, byPartner } }, status: "SENT", token, sentAt: new Date() },
  });
  await logEvent(contract.id, "捺印の依頼を送付", emails.join(","));
  await logEvent(contract.id, OWN_INFO_ACTION, JSON.stringify(own));
  revalidatePath(PAGE);
  redirect(`${PAGE}?sent=${contract.id}`);
}

// 取引先の署名を承認して締結する。勤怠の取引先一覧に無い会社は追加する。
export async function approveContract(id: string, formData: FormData) {
  await requireAdmin();
  const company = await ownCompany();
  const c = await prisma.contract.findFirst({ where: { id, companyId: company.id, status: "SENT", signedAt: { not: null } }, include: { partner: true, events: { orderBy: { createdAt: "asc" } } } });
  if (!c || !c.signedPdf) redirect(PAGE);
  const seal = pngFromDataUrl(formData.get("seal"));
  const fields = parseFields(c.fields);
  const own = readOwn(formData, company.name);
  if (!seal || !fields || !own.representative || !own.postalCode || !own.address || !own.phone) redirect(`${PAGE}?error=seal`);
  const approvedAt = new Date();
  const side = draftOf(c.fields)?.values.ownSide;
  const signed = c.events.find((e) => e.action === "取引先が押印" || e.action === "取引先が署名・押印");
  const stamped = await stamp(await renderOwnBlock(c.signedPdf, fields.ownSeal.page, own, side), fields, { ownSeal: seal });
  const signedPdf = await appendRecord(stamped, [
    ["契約書", c.title],
    ["契約番号", c.id],
    ...(side === "乙" ? [["甲(取引先)", c.partner.name], ["乙(送付した法人)", company.name]] : [["甲(送付した法人)", company.name], ["乙(取引先)", c.partner.name]]) as [string, string][],
    ["押印した方", c.signerName ?? ""],
    ["依頼メールの送付先", emailList(c.partner.email).join(" ")],
    ["送付日時(日本時間)", c.sentAt ? jstTime(c.sentAt) : ""],
    ["取引先の押印日時(日本時間)", c.signedAt ? jstTime(c.signedAt) : ""],
    ["承認・締結日時(日本時間)", jstTime(approvedAt)],
    ["押印時の接続元IP", signed?.ip ?? "取得なし"],
    ["押印時の端末情報", signed?.userAgent ?? "取得なし"],
    ["元のPDFの照合値(SHA-256)", c.originalHash],
  ]);
  // 二重に押しても、締結は1回だけ
  const res = await prisma.contract.updateMany({ where: { id: c.id, status: "SENT" }, data: { status: "SIGNED", signedPdf, ownSealPng: seal } });
  if (!res.count) redirect(PAGE);
  await logEvent(c.id, "自社が承認して締結");
  await logEvent(c.id, OWN_INFO_ACTION, JSON.stringify(own));
  await prisma.contractCompany.update({ where: { id: company.id }, data: { sealPng: seal } });

  // 取引先一覧へ追加(同じ会社名があれば、登録内容は変えない)
  const party = partyOf(c.fields);
  if (party && !(await prisma.client.findFirst({ where: { name: party.name }, select: { id: true } }))) {
    await prisma.client.create({
      data: { name: party.name, clientCode: `CL-${Date.now()}-${randomBytes(3).toString("hex").toUpperCase()}`, contactName: party.contactName || c.signerName, phone: party.phone, email: party.emails[0], invoiceEmails: party.emails.join(", ") },
    });
  }
  if (!isDemoMode() && process.env.NEXT_PUBLIC_APP_URL && c.token) {
    try {
      await sendMailStrict({ to: emailList(c.partner.email), subject: `【${company.name}】契約を締結しました：${c.title}`, text: `${c.partner.name}\n\n契約の締結が完了しました。次のページから控えのPDFを保存してください。\n${process.env.NEXT_PUBLIC_APP_URL}/sign/${c.token}\n` });
    } catch {}
  }
  revalidatePath(PAGE);
  revalidatePath("/admin/clients");
  redirect(`${PAGE}?approved=1`);
}

export async function openContract(id: string) {
  await requireAdmin();
  const company = await ownCompany();
  await setCompanySession(company.id);
  redirect(`/contracts/${id}`);
}
