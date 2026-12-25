import { SubmitButton } from "@/components/submit-button";
import { EsignShell, card, input, primary } from "@/components/esign/shell";
import { login } from "../actions";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return (
    <EsignShell sub="電子契約" title="法人ログイン">
      {error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">ログインできません。IDとパスワードを確認してください(5回間違えると15分止まります)。</p>}
      <form action={login} className={`${card} space-y-2`}>
        <input name="loginId" placeholder="ログインID" required autoCapitalize="none" autoComplete="username" className={input} />
        <input name="password" type="password" placeholder="パスワード" required autoComplete="current-password" className={input} />
        <SubmitButton className={primary}>ログイン</SubmitButton>
      </form>
    </EsignShell>
  );
}
