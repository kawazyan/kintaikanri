"use client";

import { useRef, useState } from "react";

export function SignPad({ name }: { name: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const length = useRef(0);
  const last = useRef({ x: 0, y: 0 });
  const [value, setValue] = useState("");
  const pos = (e: React.PointerEvent) => {
    const c = ref.current!;
    const r = c.getBoundingClientRect();
    return { x: ((e.clientX - r.left) * c.width) / r.width, y: ((e.clientY - r.top) * c.height) / r.height };
  };
  return (
    <div>
      <canvas
        ref={ref}
        width={800}
        height={200}
        aria-label="署名欄"
        className="w-full touch-none rounded-xl border border-slate-300 bg-white"
        onPointerDown={(e) => { drawing.current = true; last.current = pos(e); e.currentTarget.setPointerCapture(e.pointerId); }}
        onPointerMove={(e) => {
          if (!drawing.current) return;
          const g = ref.current!.getContext("2d")!;
          const p = pos(e);
          g.lineWidth = 5;
          g.lineCap = "round";
          g.strokeStyle = "#111";
          g.beginPath();
          g.moveTo(last.current.x, last.current.y);
          g.lineTo(p.x, p.y);
          g.stroke();
          length.current += Math.hypot(p.x - last.current.x, p.y - last.current.y);
          last.current = p;
        }}
        onPointerUp={() => { drawing.current = false; if (length.current > 100) setValue(ref.current!.toDataURL("image/png")); }}
      />
      <button type="button" className="mt-1 text-sm font-bold text-slate-500 underline" onClick={() => { ref.current!.getContext("2d")!.clearRect(0, 0, 800, 200); length.current = 0; setValue(""); }}>書き直す</button>
      <input type="hidden" name={name} value={value} />
    </div>
  );
}
