"use client";

import { useEffect, useState } from "react";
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

const ACCEPT = ["application/pdf", "image/jpeg", "image/png"];

export function UploadForm() {
  const [files, setFiles] = useState<File[]>([]);
  const [contactName, setContactName] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);

  const [dragging, setDragging] = useState(false);

  // 枠を少し外して落としても、ブラウザがファイルを開いてしまわないよう画面全体で受け取る。
  useEffect(() => {
    const hasFiles = (e: DragEvent) => !!e.dataTransfer?.types.includes("Files");
    const over = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      setDragging(true);
    };
    const leave = (e: DragEvent) => {
      if (!e.relatedTarget) setDragging(false);
    };
    const drop = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      setDragging(false);
      if (busy) return;
      const all = Array.from(e.dataTransfer!.files);
      const ok = all.filter((f) => ACCEPT.includes(f.type));
      setFiles(ok);
      setResult(ok.length === all.length ? null : { ok: false, message: "PDFか写真(JPEG・PNG)以外は追加できません。" });
    };
    window.addEventListener("dragover", over);
    window.addEventListener("dragleave", leave);
    window.addEventListener("drop", drop);
    return () => {
      window.removeEventListener("dragover", over);
      window.removeEventListener("dragleave", leave);
      window.removeEventListener("drop", drop);
    };
  }, [busy]);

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
        body.set("contactName", contactName);
        last = await uploadInvoice(body);
        if (!last.ok) break;
      }
    } catch {
      last = { ok: false, message: "送信できませんでした。時間をおいてもう一度お試しください。" };
    }
    setResult(last);
    if (last.ok) {
      setFiles([]);
      setContactName("");
      formEl.reset();
    }
    setBusy(false);
  }

  return (
    <form onSubmit={send} className="mt-6">
      <label className="mb-4 block text-sm font-bold text-[#1e293b]">
        担当者名(必須)
        <input
          type="text"
          value={contactName}
          onChange={(e) => setContactName(e.target.value)}
          required
          maxLength={50}
          autoComplete="name"
          className="mt-2 block w-full rounded-xl border-2 border-[#94a3b8] bg-white px-3 py-3 text-base font-normal text-[#1e293b]"
        />
      </label>
      <p className="text-sm font-bold text-[#1e293b]">請求書ファイル(PDF・写真)</p>
      <label
        className={`mt-2 block cursor-pointer rounded-xl border-2 border-dashed p-8 text-center focus-within:ring-2 focus-within:ring-[#16386b] ${dragging ? "border-[#16386b] bg-[#e8eefb]" : "border-[#94a3b8]"}`}
      >
        <span className="block font-bold text-[#1e293b]">{dragging ? "ここで離してください" : "ここにファイルをドラッグ＆ドロップ"}</span>
        <span className="mt-1 block text-sm text-[#475569]">またはタップして選ぶ</span>
        <input
          type="file"
          multiple
          accept={ACCEPT.join(",")}
          onChange={(e) => setFiles(Array.from(e.target.files ?? []))}
          className="sr-only"
        />
      </label>
      {files.length > 0 && (
        <ul className="mt-3 space-y-1 text-sm text-[#1e293b]">
          {files.map((f, i) => (
            <li key={`${f.name}-${i}`} className="break-all rounded-lg bg-[#f1f5f9] px-3 py-2">{f.name}</li>
          ))}
        </ul>
      )}
      <button type="submit" disabled={busy || !files.length || !contactName.trim()} className="mt-5 w-full rounded-xl bg-[#16386b] py-4 text-lg font-bold text-white disabled:opacity-40">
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
