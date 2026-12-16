import { redirect } from "next/navigation";
import { getStaffId } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { EstimateSimulator } from "./simulator";

export const metadata = { title: "訓練用 お支払い目安額" };

/**
 * 訓練用「お支払い目安額」シミュレーター。ログイン中のスタッフだけが開ける。
 * 画面の入力はブラウザ内だけで計算し、DBへは何も保存しない。
 */
export default async function TrainingEstimatePage() {
  const staffId = await getStaffId();
  if (!staffId) redirect("/");
  const staff = await prisma.staff.findUnique({ where: { id: staffId }, select: { status: true } });
  if (!staff || staff.status !== "ACTIVE") redirect("/");
  return <EstimateSimulator />;
}
