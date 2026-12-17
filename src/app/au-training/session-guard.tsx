"use client";

import { useEffect, useState } from "react";

/** 利用券の期限(開いてから3時間)が来たら、開いている画面も止める */
export function SessionGuard({ expiresAt, children }: { expiresAt: number; children: React.ReactNode }) {
  const [over, setOver] = useState(false);
  useEffect(() => {
    // 期限が来たら画面を止める(すでに過ぎていれば直ちに)。setTimeout は約24日までなので3時間なら問題ない
    const id = setTimeout(() => setOver(true), Math.max(0, expiresAt * 1000 - Date.now()));
    return () => clearTimeout(id);
  }, [expiresAt]);
  if (over) return <Blocked title="ご利用時間(3時間)が終了しました" />;
  return <>{children}</>;
}

export function Blocked({ title }: { title: string }) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-white px-6 text-center text-slate-900">
      <p className="text-xl font-black">{title}</p>
      <p className="text-sm text-slate-700">お手数ですが、新しいリンクをお求めください。</p>
    </main>
  );
}
