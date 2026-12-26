import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { requireCompany, statusOf } from "@/lib/esign";
import { isDemoMode } from "@/lib/demo";
import { Address } from "@/components/esign/address";
import { partyOf } from "@/lib/esign-fields";
import { EsignShell, badge, card, jstTime, primary, secondary } from "@/components/esign/shell";
import { PdfView } from "@/components/esign/pdf-view";
import { SealInput } from "@/components/esign/seal-input";
import { SubmitButton } from "@/components/submit-button";
import { cancelContract, sendContract } from "../actions";
import { Prepare } from "./prepare";

export default async function ContractPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string }> }) {
  const company = await requireCompany();
  const { id } = await params;
  const { error } = await searchParams;
  const c = await prisma.contract.findFirst({ where: { id, companyId: company.id }, include: { partner: true, events: { orderBy: { createdAt: "asc" } } } });
  if (!c) notFound();
  const src = `/contracts/${c.id}/file`;
  const party = partyOf(c.fields);
  return (
    <EsignShell sub="契約書管理" title={c.title}>
      <Link href="/contracts" className="text-sm text-slate-500">‹ 契約書一覧へ</Link>
      <div className={`${card} flex items-center justify-between`}><b>{c.partner.name}</b><span className={badge(c.status)}>{statusOf(c)}</span></div>
      {error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error === "mail" ? "メールを送れませんでした。メールの設定を確認してください。" : "3つの欄の位置と、自社の印影を指定してください。"}</p>}
      {c.status === "DRAFT" && c.fields ? (
        // ひな形から作った下書きは、欄の位置が決まっているので中身を見て送るだけ
        <form action={sendContract.bind(null, c.id)} className="space-y-3">
          <PdfView src={src} />
          <input type="hidden" name="fields" value={JSON.stringify(c.fields)} />
          <b className="block text-sm">自社の印影</b>
          <SealInput name="seal" companyName={company.name} saved={company.sealPng ? `data:image/png;base64,${Buffer.from(company.sealPng).toString("base64")}` : undefined} />
          <SubmitButton className={primary}>この内容で押印して取引先に送る</SubmitButton>
        </form>
      ) : c.status === "DRAFT" ? (
        <Prepare src={src} companyName={company.name} savedSeal={company.sealPng ? `data:image/png;base64,${Buffer.from(company.sealPng).toString("base64")}` : undefined} action={sendContract.bind(null, c.id)} />
      ) : (
        <>
          {c.status === "SENT" && c.signedAt && <Link href="/admin/contract-issue" className={primary}>承認する画面へ</Link>}
          {c.status === "SENT" && isDemoMode() && c.token && <Link href={`/sign/${c.token}`} className={secondary}>お試し：取引先の画面を開く</Link>}
          <a href={src} className={secondary}>PDFを開く・保存する</a>
          <PdfView src={src} />
        </>
      )}
      {party && (
        <div className={`${card} text-sm`}>
          <b>相手先の情報</b>
          {party.name ? (
            <>
              {party.contactName && <p>担当者：{party.contactName}（{party.contactPhone}）</p>}
              {party.representative && <p>{party.representative}</p>}
              <p>〒{party.postalCode}</p>
              <p><Address text={party.address} /></p>
              <p>電話：{party.phone}</p>
            </>
          ) : <p>先方の入力待ちです。</p>}
          <p className="break-all">メール：{party.emails.join("、")}</p>
        </div>
      )}
      <div className={card}>
        <b>操作の記録</b>
        {c.events.map((e) => <p key={e.id} className="text-sm text-slate-600">{jstTime(e.createdAt)}　{e.action}</p>)}
      </div>
      {(c.status === "DRAFT" || c.status === "SENT") && <form action={cancelContract.bind(null, c.id)}><button className="text-sm font-bold text-red-700 underline">この契約書を取り消す</button></form>}
    </EsignShell>
  );
}
