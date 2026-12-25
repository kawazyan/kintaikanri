"use client";

import { useState } from "react";
import { PdfView } from "@/components/esign/pdf-view";
import { SealInput } from "@/components/esign/seal-input";
import { SubmitButton } from "@/components/submit-button";
import { primary } from "@/components/esign/shell";
import { FIELD_INFO, type Field, type FieldKey } from "@/lib/esign-fields";

const KEYS = Object.keys(FIELD_INFO) as FieldKey[];

export function Prepare({ src, companyName, savedSeal, action }: { src: string; companyName: string; savedSeal?: string; action: (f: FormData) => Promise<void> }) {
  const [current, setCurrent] = useState<FieldKey>("ownSeal");
  const [fields, setFields] = useState<Partial<Record<FieldKey, Field>>>({});
  const done = KEYS.every((k) => fields[k]);
  return (
    <form action={action} className="space-y-3">
      <p className="text-sm">下のボタンを選び、契約書の置きたい場所をタップしてください。</p>
      <div className="sticky top-0 z-10 flex gap-2 bg-slate-100 py-2">
        {KEYS.map((k) => (
          <button key={k} type="button" onClick={() => setCurrent(k)} className={`flex-1 rounded-xl border px-1 py-2 text-xs font-black ${current === k ? "border-blue-600 bg-blue-600 text-white" : "border-slate-300 bg-white"}`}>
            {fields[k] ? "✓ " : ""}{FIELD_INFO[k].label}
          </button>
        ))}
      </div>
      <PdfView
        src={src}
        onTap={(page, x, y) => {
          const { w, h } = FIELD_INFO[current];
          const next = { ...fields, [current]: { page, x: Math.min(Math.max(x - w / 2, 0), 1 - w), y: Math.min(Math.max(y - h / 2, 0), 1 - h) } };
          setFields(next);
          setCurrent(KEYS.find((k) => !next[k]) ?? current);
        }}
        overlay={(page) =>
          KEYS.filter((k) => fields[k]?.page === page).map((k) => (
            <div key={k} className="pointer-events-none absolute grid place-items-center rounded border-2 border-dashed border-blue-600 bg-blue-500/10 text-[10px] font-black text-blue-700"
              style={{ left: `${fields[k]!.x * 100}%`, top: `${fields[k]!.y * 100}%`, width: `${FIELD_INFO[k].w * 100}%`, height: `${FIELD_INFO[k].h * 100}%` }}>
              {FIELD_INFO[k].label}
            </div>
          ))
        }
      />
      <input type="hidden" name="fields" value={done ? JSON.stringify(fields) : ""} />
      <b className="block">自社の印影</b>
      <SealInput name="seal" companyName={companyName} saved={savedSeal} />
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="saveSeal" defaultChecked />この印影を次回も使う</label>
      <SubmitButton className={primary}>押印して取引先に送る</SubmitButton>
    </form>
  );
}
