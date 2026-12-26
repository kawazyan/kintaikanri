import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { requireCompany } from "@/lib/esign";
import { findTemplate } from "@/lib/esign-templates";
import { EsignShell, card, input, primary, secondary } from "@/components/esign/shell";
import { SealInput } from "@/components/esign/seal-input";
import { SubmitButton } from "@/components/submit-button";
import { issueFromTemplate } from "../../actions";

const ERRORS: Record<string, string> = { input: "入力もれがあります。", seal: "自社の印影を指定してください。" };

export default async function TemplatePage({ params, searchParams }: { params: Promise<{ key: string }>; searchParams: Promise<{ partner?: string; error?: string }> }) {
  const company = await requireCompany();
  const t = findTemplate((await params).key);
  if (!t) notFound();
  const { partner, error } = await searchParams;
  const partners = await prisma.contractPartner.findMany({ where: { companyId: company.id }, orderBy: { name: "asc" } });
  const chosen = partners.find((p) => p.id === partner);
  const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Tokyo" }).format(new Date());
  return (
    <EsignShell sub="契約書管理" title={t.title}>
      <Link href="/contracts/templates" className="text-sm text-slate-500">‹ ひな形の一覧へ</Link>
      {error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{ERRORS[error] ?? "もう一度お試しください。"}</p>}
      <form action={issueFromTemplate.bind(null, t.key)} className={`${card} space-y-3`}>
        <label className="block text-sm font-bold">{t.person ? "相手の氏名" : "取引先名"}
          <input name="partnerName" list="partners" defaultValue={chosen?.name} required className={input} />
        </label>
        <datalist id="partners">{partners.map((p) => <option key={p.id} value={p.name} />)}</datalist>
        <label className="block text-sm font-bold">送付先メール<input name="email" type="email" defaultValue={chosen?.email ?? ""} required className={input} /></label>
        {t.inputs.map((i) => i.fixed ? <input key={i.name} type="hidden" name={`v_${i.name}`} value={i.value} /> : (
          <label key={i.name} className="block text-sm font-bold">{i.label}
            {i.options
              ? <select name={`v_${i.name}`} defaultValue={i.value} className={input}>{i.options.map((o) => <option key={o}>{o}</option>)}</select>
              : i.type === "textarea"
              ? <textarea name={`v_${i.name}`} defaultValue={i.value} required={!i.optional} rows={3} className={input} />
              : <input name={`v_${i.name}`} type={i.type ?? "text"} defaultValue={i.type === "date" ? today : i.value} required={!i.optional} className={input} />}
          </label>
        ))}
        <b className="block text-sm">自社の印影</b>
        <SealInput name="seal" companyName={company.name} saved={company.sealPng ? `data:image/png;base64,${Buffer.from(company.sealPng).toString("base64")}` : undefined} />
        <SubmitButton className={primary} name="intent" value="send">発行して取引先に送る</SubmitButton>
        <SubmitButton className={secondary} name="intent" value="preview">送らずに中身を確認する</SubmitButton>
      </form>
    </EsignShell>
  );
}
