"use client";

import { useActionState, useState } from "react";
import { card, input, primary, secondary } from "@/components/esign/shell";
import type { Template } from "@/lib/esign-templates";
import { issueRequest } from "./actions";
import { OwnForIssue } from "./own-info";
import type { OwnInfo } from "@/lib/esign-own";

export function IssueForm({ templates, today, own }: { templates: Template[]; today: string; own: OwnInfo }) {
  const [state, action, pending] = useActionState(issueRequest, null);
  const [key, setKey] = useState(templates[0].key);
  // 送信に失敗しても入力が消えないよう、値は画面側で持つ
  const [v, setV] = useState<Record<string, string>>({});
  const [emails, setEmails] = useState([""]);
  const [mode, setMode] = useState<"own" | "partner">("own");
  const tab = (m: typeof mode) => `flex-1 rounded-xl border-2 border-[#14294a] px-2 py-3 text-sm font-black ${mode === m ? "bg-[#14294a] text-white" : "bg-white text-[#14294a]"}`;
  const t = templates.find((x) => x.key === key)!;
  const bind = (name: string, initial = "") => ({ name, value: v[name] ?? initial, onChange: (e: { target: { value: string } }) => setV({ ...v, [name]: e.target.value }), required: true, className: input });
  const label = "block text-sm font-bold";
  return (
    <form action={action} className={`${card} space-y-3`}>
      <b>新しく発行する</b>
      <label className={label}>契約書の種類
        <select name="template" value={key} onChange={(e) => setKey(e.target.value)} className={input}>
          {templates.map((x) => <option key={x.key} value={x.key}>{x.title}</option>)}
        </select>
      </label>
      <OwnForIssue initial={own} />
      <b className="block border-t border-slate-200 pt-3 text-base">先方（契約する相手）の情報</b>
      <input type="hidden" name="mode" value={mode} />
      <div className="flex gap-2">
        <button type="button" aria-pressed={mode === "own"} onClick={() => setMode("own")} className={tab("own")}>こちらで入力する</button>
        <button type="button" aria-pressed={mode === "partner"} onClick={() => setMode("partner")} className={tab("partner")}>相手に入力してもらう</button>
      </div>
      {mode === "own" ? (
        <>
          <label className={label}>担当者名<input {...bind("contactName")} /></label>
          <label className={label}>担当者電話番号<input type="tel" {...bind("contactPhone")} /></label>
          <label className={label}>法人名<input {...bind("name")} /></label>
          <label className={label}>代表者名<input placeholder="代表取締役　氏名" {...bind("representative")} /></label>
          <label className={label}>郵便番号<input inputMode="numeric" placeholder="980-0000" {...bind("postalCode")} /></label>
          <label className={label}>住所<input {...bind("address")} /></label>
          <label className={label}>電話番号<input type="tel" {...bind("phone")} /></label>
        </>
      ) : (
        <p className="rounded-xl bg-amber-50 p-3 text-sm">法人名・代表者名・郵便番号・住所・電話番号は、相手が依頼の画面で入力します。</p>
      )}
      <div className="space-y-2">
        <span className={label}>メールアドレス</span>
        {emails.map((e, i) => (
          <input key={i} name="email" type="email" required={i === 0} value={e} placeholder={i === 0 ? "必須" : "追加のアドレス"} aria-label={`メールアドレス${i + 1}`} onChange={(ev) => setEmails(emails.map((x, j) => (j === i ? ev.target.value : x)))} className={input} />
        ))}
        {emails.length < 10 && <button type="button" onClick={() => setEmails([...emails, ""])} className={secondary}>＋ メールアドレスを追加</button>}
      </div>
      <b className="block border-t border-slate-200 pt-3 text-sm">契約の内容</b>
      {t.inputs.map((i) => (
        <label key={`${t.key}-${i.name}`} className={label}>{i.label}
          {i.type === "textarea"
            ? <textarea rows={3} {...bind(`v_${i.name}`, i.value)} />
            : <input type={i.type ?? "text"} {...bind(`v_${i.name}`, i.type === "date" ? today : i.value)} />}
        </label>
      ))}
      {state?.error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{state.error}</p>}
      <button type="submit" disabled={pending} className={primary}>{pending ? "送っています…" : "捺印依頼メールを送る"}</button>
    </form>
  );
}
