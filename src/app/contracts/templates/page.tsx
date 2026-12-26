import Link from "next/link";
import { requireCompany } from "@/lib/esign";
import { TEMPLATES } from "@/lib/esign-templates";
import { EsignShell, card } from "@/components/esign/shell";

export default async function TemplatesPage({ searchParams }: { searchParams: Promise<{ partner?: string }> }) {
  await requireCompany();
  const { partner } = await searchParams;
  return (
    <EsignShell sub="契約書管理" title="ひな形を選ぶ">
      <Link href="/contracts" className="text-sm text-slate-500">‹ 契約書一覧へ</Link>
      <p className="rounded-xl bg-amber-50 p-3 text-sm">一般的な内容のたたき台です。実際に使う前に、弁護士や社労士の確認を受けてください。</p>
      {TEMPLATES.map((t) => (
        <Link key={t.key} href={`/contracts/templates/${t.key}${partner ? `?partner=${partner}` : ""}`} className={`${card} flex items-center justify-between gap-2`}>
          <span><b>{t.title}</b><span className="block text-sm text-slate-500">{t.note}</span></span>
          <span className="whitespace-nowrap text-sm font-black">選ぶ ›</span>
        </Link>
      ))}
    </EsignShell>
  );
}
