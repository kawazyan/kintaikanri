"use client";

import { useState } from "react";

// public/demo/training.mp4 を再生する。ファイルがまだないときは準備中と表示する。
export function TrainingVideo() {
  const [missing, setMissing] = useState(false);
  if (missing) {
    return <p className="rounded-2xl bg-slate-100 p-6 text-center text-sm text-slate-600">研修動画は準備中です。</p>;
  }
  return (
    <video
      className="w-full rounded-2xl bg-black"
      controls
      playsInline
      preload="metadata"
      src="/demo/training.mp4"
      onError={() => setMissing(true)}
    />
  );
}
