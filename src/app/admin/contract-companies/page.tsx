import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { SubmitButton } from "@/components/submit-button";
import { card, input, primary, secondary } from "@/components/esign/shell";
import { AdminNav } from "../admin-nav";
import { createCompany } from "./actions";

export default async function ContractCompaniesPage({ searchParams }: { searchParams: Promise<{ error?: string; ok?: string }> }) {
  await requireAdmin();
  const { error, ok } = await searchParams;
  const companies = await prisma.contractCompany.findMany({ orderBy: { createdAt: "asc" }, select: { id: true, name: true, loginId: true } });
  return (
    <main className="mx-auto max-w-2xl space-y-3 px-4 py-8">
      <AdminNav />
      <h1 className="text-2xl font-black">電子契約を使う法人</h1>
      <p className="text-sm">法人ごとにログインIDとパスワードを作ります。各法人には、自社の取引先と契約書だけが表示されます。</p>
      <Link href="/contracts/login" className={secondary}>契約書の画面を開く</Link>
      {ok && <p className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">登録しました。</p>}
      {error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error === "dup" ? "そのログインIDは使われています。" : "法人名、ログインID(半角4文字以上)、パスワード(10文字以上)を確認してください。"}</p>}
      {companies.map((c) => (
        <div key={c.id} className={card}>
          <b>{c.name}</b>
          <p className="text-sm text-slate-500">ログインID：{c.loginId}</p>
        </div>
      ))}
      <form action={createCompany} className={`${card} space-y-2`}>
        <b>法人を追加</b>
        <input name="name" placeholder="法人名" required className={input} />
        <input name="loginId" placeholder="ログインID(半角英数字)" required autoCapitalize="none" className={input} />
        <input name="password" type="password" placeholder="パスワード(10文字以上)" required minLength={10} autoComplete="new-password" className={input} />
        <SubmitButton className={primary}>登録する</SubmitButton>
      </form>
    </main>
  );
}
