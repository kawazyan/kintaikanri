import type { Metadata } from "next";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { isSigner } from "@/lib/esign";
import { isDemoMode } from "@/lib/demo";
import Link from "next/link";
import { draftOf, partyOf } from "@/lib/esign-fields";
import { SubmitButton } from "@/components/submit-button";
import { EsignShell, card, input, primary, secondary } from "@/components/esign/shell";
import { PdfView } from "@/components/esign/pdf-view";
import { SealInput } from "@/components/esign/seal-input";
import { SignPad } from "@/components/esign/sign-pad";
import { fillParty, sendCode, sign, verifyCode } from "./actions";

export const metadata: Metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" };

const ERRORS: Record<string, string> = {
  code: "確認コードが違います。",
  wait: "送り直しは1分後にできます。",
  expired: "コードの期限切れか、間違いが5回になりました。もう一度コードを送ってください。",
  mail: "メールを送れませんでした。送付元にご連絡ください。",
  input: "お名前・印影・同意などの入力もれがあります。",
  info: "すべての欄を入力してください。",
};

export default async function SignPage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ step?: string; error?: string; edit?: string }> }) {
  const { token } = await params;
  const { step, error, edit } = await searchParams;
  const c = await prisma.contract.findUnique({ where: { token }, select: { id: true, title: true, status: true, signedAt: true, ownSealPng: true, fields: true, company: { select: { name: true } }, partner: { select: { name: true } } } });
  if (!c) return <EsignShell sub="電子契約" title="このページは開けません"><p className="text-sm">リンクが取り消されたか、間違っています。送付元にご確認ください。</p></EsignShell>;
  // こちらから発行した依頼は、リンクを開くだけで内容を確認できる(確認コードと署名なし)
  const party = partyOf(c.fields);
  const byPartner = Boolean(draftOf(c.fields)?.byPartner);
  const verified = Boolean(party) || (await isSigner(c.id));
  const demoCode = isDemoMode() ? (await cookies()).get("esign_demo_code")?.value : undefined;
  const message = error ? <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{ERRORS[error] ?? "もう一度お試しください。"}</p> : null;
  const file = `/sign/${token}/file`;

  if (!verified) {
    return (
      <EsignShell sub="電子契約" title={step === "code" ? "確認コードの入力" : "本人確認"}>
        <div className={card}>{c.company.name}から<br /><b>{c.title}</b>が届いています。</div>
        {message}
        {step === "code" ? (
          <>
            {demoCode && <p className="rounded-xl bg-amber-50 p-3 text-sm">お試し用のため、メールは送っていません。コード：<b>{demoCode}</b></p>}
            <form action={verifyCode.bind(null, token)} className="space-y-2">
              <input name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required placeholder="6桁の数字" className={`${input} text-center text-2xl tracking-[0.4em]`} />
              <SubmitButton className={primary}>確認して契約書を開く</SubmitButton>
            </form>
          </>
        ) : null}
        <form action={sendCode.bind(null, token)}><SubmitButton className={step === "code" ? secondary : primary}>{step === "code" ? "コードを送り直す" : "メールで確認コードを受け取る"}</SubmitButton></form>
      </EsignShell>
    );
  }
  if (c.status === "SIGNED") {
    return (
      <EsignShell sub="電子契約" title="締結しました">
        <p className="text-sm">控えのPDFを保存してください。</p>
        <a href={file} className={primary}>締結済みPDFを開く・保存する</a>
        {/* 署名前の表示が残らないよう、締結後は別の表示として読み直す */}
        <PdfView key="signed" src={`${file}?signed=1`} />
      </EsignShell>
    );
  }
  if (c.status === "SENT" && c.signedAt) {
    return (
      <EsignShell sub="電子契約" title={party ? "捺印を受け付けました" : "署名を受け付けました"}>
        <p className="text-sm">{c.company.name}の承認後に締結となります。締結後、このページから締結済みPDFを保存できます。</p>
        <PdfView key="waiting" src={`${file}?waiting=1`} />
      </EsignShell>
    );
  }
  if (party && byPartner && (!party.name || edit)) {
    const items: [string, string, string][] = [["name", "法人名", party.name], ["representative", "代表者名", party.representative ?? ""], ["postalCode", "郵便番号", party.postalCode], ["address", "住所", party.address], ["phone", "電話番号", party.phone]];
    return (
      <EsignShell sub="電子契約" title="貴社の情報を入力">
        <div className={card}>{c.company.name}から<br /><b>{c.title}</b>が届いています。</div>
        {message}
        <form action={fillParty.bind(null, token)} className="space-y-3">
          {items.map(([name, label, value]) => <label key={name} className="block text-sm font-bold">{label}<input name={name} defaultValue={value} required className={input} /></label>)}
          <SubmitButton className={primary}>入力して契約書を確認する</SubmitButton>
        </form>
      </EsignShell>
    );
  }
  return (
    <EsignShell sub="電子契約" title={party ? "内容を確認して捺印" : "内容を確認して署名"}>
      <p className="text-sm">{c.partner.name} {c.title.includes("雇用") ? "様" : "御中"}</p>
      {message}
      {party && byPartner && <Link href={`/sign/${token}?edit=1`} className={secondary}>入力した情報を直す</Link>}
      <PdfView key={c.partner.name} src={party ? `${file}?v=${encodeURIComponent(party.address + c.partner.name)}` : file} />
      <form action={sign.bind(null, token)} className="space-y-3">
        <label className="block text-sm font-bold">ご担当者のお名前<input name="signerName" defaultValue={party?.contactName} required maxLength={60} className={input} /></label>
        {!party && (
          <>
            <b className="block text-sm">署名(指で書く)</b>
            <SignPad name="signature" />
          </>
        )}
        <b className="block text-sm">{c.title.includes("雇用") ? "ご本人の印影(認印)" : "会社の印影"}</b>
        <SealInput name="seal" companyName={c.partner.name} />
        <label className={`${card} flex items-center gap-2`}><input type="checkbox" name="agree" required />内容を確認し、同意します</label>
        <SubmitButton className={primary}>{party ? "押印して送る" : c.ownSealPng ? "署名・押印して締結する" : "署名・押印して送る"}</SubmitButton>
      </form>
    </EsignShell>
  );
}
