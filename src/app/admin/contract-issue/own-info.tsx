"use client";

import { useState } from "react";
import { card, input, primary, secondary } from "@/components/esign/shell";
import { SealInput } from "@/components/esign/seal-input";
import { Address } from "@/components/esign/address";
import { SubmitButton } from "@/components/submit-button";
import type { OwnInfo } from "@/lib/esign-own";

const LABELS: [keyof OwnInfo, string][] = [["name", "法人名"], ["representative", "代表者名"], ["postalCode", "郵便番号"], ["address", "住所"], ["phone", "電話番号"]];

// 自社の法人名は変更不可(グレー表示)
function FixedName({ name }: { name: string }) {
  return <label className="block text-sm font-bold">自社の法人名（変更不可）<input value={name} disabled className={`${input} !bg-slate-200 !text-slate-500`} /></label>;
}

function Summary({ v }: { v: OwnInfo }) {
  const none = <span className="font-bold text-red-700">未入力</span>;
  return (
    <div className="min-w-0 text-sm">
      <p className="font-black">{v.name}</p>
      {v.representative && <p>{v.representative}</p>}
      <p>〒{v.postalCode || none}</p>
      <p>{v.address ? <Address text={v.address} /> : <>住所：{none}</>}</p>
      <p>電話：{v.phone || none}</p>
    </div>
  );
}

// 発行するとき: 自社(甲)の情報を表示し、必要なら変更する
export function OwnForIssue({ initial, side }: { initial: OwnInfo; side: string }) {
  const [v, setV] = useState(initial);
  const [edit, setEdit] = useState(false);
  return (
    <div className="space-y-2 rounded-xl border-2 border-[#14294a] p-3">
      <b className="block text-sm">自社（{side}・ジョイシード側）</b>
      <Summary v={v} />
      {edit && <FixedName name={v.name} />}
      {LABELS.filter(([k]) => k !== "name").map(([k, label]) => edit
        ? <label key={k} className="block text-sm font-bold">自社の{label}<input name={`own_${k}`} value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} className={input} /></label>
        : <input key={k} type="hidden" name={`own_${k}`} value={v[k]} />)}
      <button type="button" onClick={() => setEdit(!edit)} className={secondary}>{edit ? "変更を閉じる" : "自社情報を変更する"}</button>
    </div>
  );
}

// 承認するとき: 自社の印影と情報を確認してから締結する
export function ApproveForm({ initial, saved, side, action }: { initial: OwnInfo; saved?: string; side: string; action: (formData: FormData) => void }) {
  const complete = (x: OwnInfo) => Boolean(x.representative && x.postalCode && x.address && x.phone);
  const [v, setV] = useState(initial);
  // 印影か情報が未登録なら、最初から入力欄を開く
  const [edit, setEdit] = useState(!saved || !complete(initial));
  const [checked, setChecked] = useState(false);
  return (
    <form action={action} className={`${card} space-y-3`}>
      <b className="block text-sm">自社（{side}）の情報と印影</b>
      <div className="space-y-2">
        <Summary v={v} />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {!edit && saved && <img src={saved} alt="自社の印影" className="ml-auto block h-24 w-24 object-contain" />}
      </div>
      {edit ? (
        <>
          <FixedName name={v.name} />
          {LABELS.filter(([k]) => k !== "name").map(([k, label]) => (
            <label key={k} className="block text-sm font-bold">自社の{label}<input name={`own_${k}`} value={v[k]} onChange={(e) => { setV({ ...v, [k]: e.target.value }); setChecked(false); }} className={input} /></label>
          ))}
          <b className="block text-sm">自社の印影</b>
          <SealInput name="seal" companyName={v.name} saved={saved} />
        </>
      ) : (
        <>
          {LABELS.filter(([k]) => k !== "name").map(([k]) => <input key={k} type="hidden" name={`own_${k}`} value={v[k]} />)}
          <input type="hidden" name="seal" value={saved ?? ""} />
          <button type="button" onClick={() => { setEdit(true); setChecked(false); }} className={secondary}>変更する</button>
        </>
      )}
      <label className="flex items-center gap-2 text-sm font-bold"><input type="checkbox" required checked={checked} onChange={(e) => setChecked(e.target.checked)} />自社情報に相違ありません</label>
      <SubmitButton className={primary} disabled={!checked || !complete(v)}>承認して締結する</SubmitButton>
    </form>
  );
}
