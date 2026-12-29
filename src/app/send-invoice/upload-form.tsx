"use client";

import { useState } from "react";
import { uploadInvoice } from "./actions";

// 大きい写真は送る前に縮小する(PDFはそのまま)。
async function shrink(file: File): Promise<File> {
  if (!file.type.startsWith("image/") || file.size <= 1.5 * 1024 * 1024) return file;
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, 2200 / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.85));
  return blob ? new File([blob], file.name.replace(/\.\w+$/, ".jpg"), { type: "image/jpeg" }) : file;
}

export function UploadForm() {
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);

  async function send(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formEl = e.currentTarget;
    setBusy(true);
    setResult(null);
    let last = { ok: false, message: "ファイルを選んでください。" };
    try {
      for (const f of files) {
        const body = new FormData();
        const small = await shrink(f);
        if (small.size > 3.5 * 1024 * 1024) {
          last = { ok: false, message: `「${f.name}」が大きすぎます(3.5MBまで)。` };
          break;
        }
        body.set("file", small);
        last = await uploadInvoice(body);
        if (!last.ok) break;
      }
    } catch {
      last = { ok: false, message: "送信できませんでした。時間をおいてもう一度お試しください。" };
    }
    setResult(last);
    if (last.ok) {
      setFiles([]);
      formEl.reset();
    }
    setBusy(false);
  }

  return (
    <form onSubmit={send} className="mt-6">
      <label className="block text-sm font-bold text-[#1e293b]">請求書ファイル(PDF・写真)</label>
      <input
        type="file"
        multiple
        accept="application/pdf,image/jpeg,image/png"
        onChange={(e) => setFiles(Array.from(e.target.files ?? []))}
        className="mt-2 block w-full rounded-xl border-2 border-dashed border-[#94a3b8] p-6 text-sm text-[#475569]"
      />
      <button type="submit" disabled={busy || !files.length} className="mt-5 w-full rounded-xl bg-[#16386b] py-4 text-lg font-bold text-white disabled:opacity-40">
        {busy ? "送信中…" : "送信する"}
      </button>
      {result && (
        <p role="status" className={`mt-4 rounded-lg p-3 text-sm font-bold ${result.ok ? "bg-[#ecfdf5] text-[#166534]" : "bg-[#fef2f2] text-[#b91c1c]"}`}>
          {result.message}
        </p>
      )}
    </form>
  );
}
