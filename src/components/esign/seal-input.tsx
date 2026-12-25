"use client";

import { useState } from "react";

// 会社の印影: 画像をアップするか、社名から丸印を作る。結果は PNG の data URL を hidden で送る。
function makeSeal(name: string) {
  const c = document.createElement("canvas");
  c.width = c.height = 300;
  const g = c.getContext("2d")!;
  g.strokeStyle = g.fillStyle = "#c12a30";
  g.lineWidth = 12;
  g.beginPath();
  g.arc(150, 150, 140, 0, Math.PI * 2);
  g.stroke();
  const chars = [...name.replace(/\s/g, "")].slice(0, 25);
  const cols = Math.ceil(Math.sqrt(chars.length));
  const rows = Math.ceil(chars.length / cols);
  const size = Math.min(190 / cols, 190 / rows);
  g.font = `bold ${size}px serif`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  // 印鑑と同じく、右の列から縦書き
  chars.forEach((ch, i) => {
    const col = Math.floor(i / rows);
    const row = i % rows;
    g.fillText(ch, 150 + ((cols - 1) / 2 - col) * size, 150 + (row - (rows - 1) / 2) * size);
  });
  return c.toDataURL("image/png");
}

async function readImage(file: File) {
  const bmp = await createImageBitmap(file);
  const s = Math.min(1, 400 / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * s);
  c.height = Math.round(bmp.height * s);
  const g = c.getContext("2d")!;
  g.drawImage(bmp, 0, 0, c.width, c.height);
  // 白い背景は透明にする(契約書の文字を隠さないように)
  const d = g.getImageData(0, 0, c.width, c.height);
  for (let i = 0; i < d.data.length; i += 4) if (d.data[i] > 225 && d.data[i + 1] > 225 && d.data[i + 2] > 225) d.data[i + 3] = 0;
  g.putImageData(d, 0, 0);
  return c.toDataURL("image/png");
}

export function SealInput({ name, companyName, saved }: { name: string; companyName: string; saved?: string }) {
  const [mode, setMode] = useState<"saved" | "upload" | "make">(saved ? "saved" : "upload");
  const [value, setValue] = useState(saved ?? "");
  const [text, setText] = useState(companyName);
  const tab = (m: typeof mode) => `flex-1 rounded-xl border px-2 py-2 text-xs font-black ${mode === m ? "border-[#14294a] bg-[#14294a] text-white" : "border-slate-300 bg-white"}`;
  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        {saved && <button type="button" className={tab("saved")} onClick={() => { setMode("saved"); setValue(saved); }}>登録画像を使う</button>}
        <button type="button" className={tab("upload")} onClick={() => { setMode("upload"); setValue(""); }}>画像をアップ</button>
        <button type="button" className={tab("make")} onClick={() => { setMode("make"); setValue(makeSeal(text)); }}>社名から作る</button>
      </div>
      {mode === "upload" && <input type="file" accept="image/png,image/jpeg" className="w-full text-sm" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setValue(await readImage(f)); }} />}
      {mode === "make" && <input value={text} onChange={(e) => { setText(e.target.value); setValue(makeSeal(e.target.value)); }} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-base" aria-label="印影にする社名" />}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {value && <img src={value} alt="印影" className="h-24 w-24 object-contain" />}
      <input type="hidden" name={name} value={value} />
    </div>
  );
}
