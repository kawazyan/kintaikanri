import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { STATUS_LABEL, requireCompany } from "@/lib/esign";
import { EsignShell, badge, card, jstDate, primary, secondary } from "@/components/esign/shell";

export default async function PartnerPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ signed?: string }> }) {
  const company = await requireCompany();
  const { id } = await params;
  const signedOnly = (await searchParams).signed === "1";
  const p = await prisma.contractPartner.findFirst({
    where: { id, companyId: company.id },
    include: { contracts: { orderBy: { createdAt: "desc" }, select: { id: true, title: true, status: true, sentAt: true, signedAt: true, signedOn: true, createdAt: true } } },
  });
  if (!p) notFound();
  return (
    <EsignShell sub="取引先と契約書" title={p.name}>
      <Link href="/contracts/partners" className="text-sm text-slate-500">‹ 取引先一覧へ</Link>
      {signedOnly && <p className="text-sm font-bold">締結済契約書</p>}
      {signedOnly && !p.contracts.some((c) => c.status === "SIGNED" || c.status === "MANUAL") && <p className="text-sm text-slate-500">締結済の契約書はまだありません。</p>}
      {p.contracts.filter((c) => !signedOnly || c.status === "SIGNED" || c.status === "MANUAL").map((c) => (
        <Link key={c.id} href={`/contracts/${c.id}`} className={`${card} flex items-center justify-between gap-2`}>
          <span><b>{c.title}</b>
            <span className="block text-sm text-slate-500">
              {c.signedOn ? `締結 ${c.signedOn.replaceAll("-", "/")}` : c.signedAt ? `締結 ${jstDate(c.signedAt)}` : c.sentAt ? `送付 ${jstDate(c.sentAt)}` : `作成 ${jstDate(c.createdAt)}`}
            </span>
          </span>
          <span className={badge(c.status)}>{STATUS_LABEL[c.status]}</span>
        </Link>
      ))}
      <Link href={`/contracts/new?past=1&partner=${p.id}`} className={secondary}>＋ 紙で結んだ過去の契約書を登録</Link>
      <Link href={`/contracts/new?partner=${p.id}`} className={secondary}>手持ちのPDFを送る</Link>
      <Link href={`/contracts/templates?partner=${p.id}`} className={primary}>＋ ひな形から契約書を発行</Link>
    </EsignShell>
  );
}
