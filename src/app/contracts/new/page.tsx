import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { requireCompany } from "@/lib/esign";
import { SubmitButton } from "@/components/submit-button";
import { EsignShell, card, input, primary } from "@/components/esign/shell";
import { createContract } from "../actions";

export default async function NewContractPage({ searchParams }: { searchParams: Promise<{ past?: string; error?: string; partner?: string }> }) {
  const company = await requireCompany();
  const { past, error, partner } = await searchParams;
  const partners = await prisma.contractPartner.findMany({ where: { companyId: company.id }, orderBy: { name: "asc" } });
  const chosen = partners.find((p) => p.id === partner);
  return (
    <EsignShell sub="契約書管理" title={past ? "過去の契約書を登録" : "新しい契約書"}>
      <Link href="/contracts" className="text-sm text-slate-500">‹ 契約書一覧へ</Link>
      {error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error === "file" ? `ファイルを確認してください(${past ? "PDF・JPG・PNG" : "PDFのみ"}、3MBまで、パスワードなし)。` : "入力もれがあります。"}</p>}
      <form action={createContract} className={`${card} space-y-3`}>
        {past && <input type="hidden" name="past" value="1" />}
        <label className="block text-sm font-bold">取引先名
          <input name="partnerName" list="partners" defaultValue={chosen?.name} required className={input} />
        </label>
        <datalist id="partners">{partners.map((p) => <option key={p.id} value={p.name} />)}</datalist>
        {!past && <label className="block text-sm font-bold">送付先メール<input name="email" type="email" defaultValue={chosen?.email ?? ""} required className={input} /></label>}
        <label className="block text-sm font-bold">契約書の名前<input name="title" required placeholder="例：業務委託基本契約書" className={input} /></label>
        {past && <label className="block text-sm font-bold">締結日<input name="signedOn" type="date" required className={input} /></label>}
        <label className="block text-sm font-bold">{past ? "PDFまたは写真(3MBまで)" : "契約書のPDF(3MBまで)"}
          <input name="file" type="file" accept={past ? "application/pdf,image/jpeg,image/png" : "application/pdf"} required className="mt-1 w-full text-sm" />
        </label>
        <SubmitButton className={primary}>{past ? "登録する" : "次へ(署名欄・押印欄を置く)"}</SubmitButton>
      </form>
    </EsignShell>
  );
}
