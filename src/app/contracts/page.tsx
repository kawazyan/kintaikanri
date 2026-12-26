import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { requireCompany, statusOf } from "@/lib/esign";
import { EsignShell, badge, card, primary, secondary } from "@/components/esign/shell";
import { logout } from "./actions";

export default async function ContractsPage() {
  const company = await requireCompany();
  const contracts = await prisma.contract.findMany({
    where: { companyId: company.id, status: { in: ["DRAFT", "SENT", "SIGNED"] } },
    orderBy: { createdAt: "desc" },
    select: { id: true, title: true, status: true, signedAt: true, ownSealPng: true, partner: { select: { name: true } } },
  });
  return (
    <EsignShell sub="契約書管理" title="契約書">
      <p className="text-sm text-slate-500">法人：{company.name}(自社の契約だけ表示)</p>
      <Link href="/contracts/templates" className={primary}>＋ ひな形から契約書を発行</Link>
      <Link href="/contracts/new" className={secondary}>手持ちのPDFを送る</Link>
      <Link href="/contracts/partners" className={secondary}>取引先一覧・過去の契約書</Link>
      {contracts.map((c) => (
        <Link key={c.id} href={`/contracts/${c.id}`} className={`${card} flex items-center justify-between gap-2`}>
          <span><b>{c.partner.name}</b><span className="block text-sm text-slate-500">{c.title}</span></span>
          <span className={badge(c.status)}>{statusOf(c)}</span>
        </Link>
      ))}
      <form action={logout}><button className="text-sm font-bold text-slate-500 underline">ログアウト</button></form>
    </EsignShell>
  );
}
