export function EsignShell({ sub, title, children }: { sub: string; title: string; children: React.ReactNode }) {
  return (
    <div className="min-h-dvh bg-slate-100 pb-16 text-slate-900">
      <header className="flex items-center gap-3 bg-[#0f1d36] px-4 py-3 text-white">
        <span className="text-2xl font-black italic">JX</span>
        <span className="font-extrabold tracking-wider">JOYXSEED SYSTEM<span className="block text-xs font-normal tracking-normal text-slate-300">{sub}</span></span>
      </header>
      <main className="mx-auto max-w-2xl space-y-3 px-4 py-5">
        <h1 className="border-l-4 border-[#1d3f6e] pl-3 text-xl font-black">{title}</h1>
        {children}
      </main>
    </div>
  );
}
export const card = "rounded-2xl border border-slate-200 bg-white p-4";
export const input = "w-full rounded-xl border border-slate-300 bg-white px-3 py-3 text-base text-slate-900";
export const primary = "block w-full rounded-xl bg-[#14294a] px-4 py-3 text-center font-black text-white disabled:opacity-40";
export const secondary = "block w-full rounded-xl border-2 border-[#14294a] bg-white px-4 py-3 text-center font-black text-[#14294a]";
export const badge = (status: string) =>
  `whitespace-nowrap rounded-full px-3 py-1 text-xs font-black ${status === "SIGNED" ? "bg-emerald-100 text-emerald-800" : status === "SENT" ? "bg-amber-100 text-amber-800" : "bg-slate-200 text-slate-700"}`;
export const jstDate = (d: Date) => new Intl.DateTimeFormat("ja-JP", { timeZone: "Asia/Tokyo", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
export const jstTime = (d: Date) => new Intl.DateTimeFormat("ja-JP", { timeZone: "Asia/Tokyo", dateStyle: "medium", timeStyle: "medium" }).format(d);
