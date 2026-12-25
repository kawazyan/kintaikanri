"use client";

import { useEffect, useRef, useState } from "react";

// PDFを1ページずつ画像にして並べる。overlay にはそのページに重ねる欄を描く。
export function PdfView({ src, overlay, onTap }: { src: string; overlay?: (page: number) => React.ReactNode; onTap?: (page: number, x: number, y: number) => void }) {
  const [pages, setPages] = useState<string[]>([]);
  const [failed, setFailed] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const pdfjs = await import("pdfjs-dist");
        pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.mjs", import.meta.url).toString();
        const res = await fetch(src, { cache: "no-store" });
        if (!res.ok) throw new Error("fetch");
        const doc = await pdfjs.getDocument({ data: new Uint8Array(await res.arrayBuffer()) }).promise;
        const out: string[] = [];
        for (let n = 1; n <= doc.numPages; n++) {
          const page = await doc.getPage(n);
          const width = (ref.current?.clientWidth || 600) * Math.min(window.devicePixelRatio || 1, 2);
          const viewport = page.getViewport({ scale: width / page.getViewport({ scale: 1 }).width });
          const canvas = document.createElement("canvas");
          canvas.width = Math.floor(viewport.width);
          canvas.height = Math.floor(viewport.height);
          await page.render({ canvas, canvasContext: canvas.getContext("2d")!, viewport }).promise;
          out.push(canvas.toDataURL("image/png"));
          if (cancelled) return;
          setPages([...out]);
        }
      } catch {
        if (!cancelled) setFailed(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [src]);

  return (
    <div ref={ref} className="space-y-2">
      {failed && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">PDFを表示できませんでした。再読み込みしてください。</p>}
      {!failed && pages.length === 0 && <p className="p-3 text-sm text-slate-500">読み込み中…</p>}
      {pages.map((url, i) => (
        <div
          key={i}
          className="relative border border-slate-300 bg-white"
          onClick={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            onTap?.(i, (e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={url} alt={`${i + 1}ページ`} className="block w-full" />
          {overlay?.(i)}
        </div>
      ))}
    </div>
  );
}
