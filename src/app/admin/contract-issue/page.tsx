import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isDemoMode } from "@/lib/demo";
import { statusOf } from "@/lib/esign";
import { ownCompany } from "@/lib/esign-own";
import { TEMPLATES } from "@/lib/esign-templates";
import { SealInput } from "@/components/esign/seal-input";
import { SubmitButton } from "@/components/submit-button";
import { badge, card, primary, secondary } from "@/components/esign/shell";
import { AdminNav } from "../admin-nav";
import { approveContract, openContract } from "./actions";
import { IssueForm } from "./issue-form";

export default async function ContractIssuePage({ searchParams }: { searchParams: Promise<{ sent?: string; approved?: string; error?: string }> }) {
  await requireAdmin();
  const { sent, approved, error } = await searchParams;
  const company = await ownCompany();
  const contracts = await prisma.contract.findMany({
    where: { companyId: company.id, status: { in: ["SENT", "SIGNED", "MANUAL"] } },
    orderBy: { createdAt: "desc" },
    select: { id: true, title: true, status: true, signedAt: true, token: true, partner: { select: { name: true } } },
  });
  const waiting = contracts.filter((c) => c.status === "SENT" && c.signedAt);
  const unsigned = contracts.filter((c) => c.status === "SENT" && !c.signedAt);
  const done = contracts.filter((c) => c.status !== "SENT");
  const just = contracts.find((c) => c.id === sent);
  const saved = company.sealPng ? `data:image/png;base64,${Buffer.from(company.sealPng).toString("base64")}` : undefined;
  const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Tokyo" }).format(new Date());
  const row = (c: (typeof contracts)[number]) => (
    <form key={c.id} action={openContract.bind(null, c.id)}>
      <button className={`${card} flex w-full items-center justify-between gap-2 text-left`}>
        <span><b>{c.partner.name}</b><span className="block text-sm text-slate-500">{c.title}</span></span>
        <span className={badge(c.status)}>{statusOf(c)}</span>
      </button>
    </form>
  );
  return (
    <main className="mx-auto max-w-2xl space-y-3 px-4 py-8">
      <AdminNav />
      <h1 className="text-2xl font-black">電子契約書発行</h1>
      {just && (
        <div className="space-y-2 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">
          <p>{just.partner.name}への署名捺印依頼を作りました。{isDemoMode() && "お試し用のため、メールは送っていません。"}</p>
          {isDemoMode() && just.token && <Link href={`/sign/${just.token}`} className={secondary}>お試し：取引先の画面を開く</Link>}
        </div>
      )}
      {approved && <p className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">締結しました。取引先一覧に反映しています。</p>}
      {error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">自社の印影を指定してください。</p>}
      {waiting.length > 0 && <h2 className="font-black">承認待ち（{waiting.length}件）</h2>}
      {waiting.map((c) => (
        <div key={c.id} className="space-y-2">
          {row(c)}
          <form action={approveContract.bind(null, c.id)} className={`${card} space-y-2`}>
            <b className="block text-sm">自社の印影（上の枠を押すと中身を確認できます）</b>
            <SealInput name="seal" companyName={company.name} saved={saved} />
            <SubmitButton className={primary}>承認して締結する</SubmitButton>
          </form>
        </div>
      ))}
      <IssueForm templates={TEMPLATES.filter((t) => !t.person)} today={today} />
      <h2 className="font-black">署名待ち（{unsigned.length}件）</h2>
      {unsigned.map(row)}
      <h2 className="font-black">締結済み（{done.length}件）</h2>
      {done.map(row)}
      <Link href="/admin/contract-companies" className="block text-sm font-bold text-slate-500 underline">他の法人の利用登録</Link>
    </main>
  );
}
