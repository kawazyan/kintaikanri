import Link from "next/link";
import { redirect } from "next/navigation";
import { getStaffId } from "@/lib/auth";
import { TrainingVideo } from "./video-player";

export default async function TrainingPage() {
  const staffId = await getStaffId();
  if (!staffId) redirect("/");
  return (
    <main className="staff-screen">
      <div className="mx-auto max-w-[430px] px-4 pb-16 pt-[calc(24px_+_env(safe-area-inset-top))]">
        <Link href="/clock" className="text-sm font-bold text-[#ea692d]">
          ← ホームに戻る
        </Link>
        <h1 className="mb-3 mt-3 text-[20px] font-black text-slate-800">新人研修動画</h1>
        <TrainingVideo />
      </div>
    </main>
  );
}
