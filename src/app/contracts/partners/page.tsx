import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { requireCompany } from "@/lib/esign";
import { EsignShell, card, input, primary } from "@/components/esign/shell";

export default async function PartnersPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const company = await requireCompany();
  const q = (await searchParams).q?.trim() ?? "";
  const partners = await prisma.contractPartner.findMany({
    where: { companyId: company.id, ...(q ? { name: { contains: q, mode: "insensitive" as const } } : {}) },
    orderBy: { name: "asc" },
    include: { contracts: { where: { status: { not: "CANCELED" } }, select: { status: true } } },
  });
  return (
    <EsignShell sub="取引先と契約書" title="取引先一覧">
      <Link href="/contracts" className="text-sm text-slate-500">‹ 契約書一覧へ</Link>
      <form><input name="q" defaultValue={q} placeholder="取引先名で検索" className={input} /></form>
      {partners.map((p) => (
        <Link key={p.id} href={`/contracts/partners/${p.id}`} className={`${card} flex items-center justify-between`}>
          <span><b>{p.name}</b><span className="block text-sm text-slate-500">契約書 {p.contracts.length}件</span></span>
          <span className="text-sm font-black">開く ›</span>
        </Link>
      ))}
      {partners.length === 0 && <p className="text-sm text-slate-500">取引先はまだありません。</p>}
      <Link href="/contracts/new?past=1" className={primary}>＋ 紙で結んだ過去の契約書を登録</Link>
    </EsignShell>
  );
}
