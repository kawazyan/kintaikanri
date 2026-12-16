"use server";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { PRESET_TRANSPORT_TYPES } from "@/lib/expense-constants";

export type PresetFormState = { error: string | null; ok?: string | null };

// 経費の品目(よく使う区間と金額)を登録する。スタッフの経費申請のプルダウンに出る
export async function addPreset(_prev: PresetFormState, formData: FormData): Promise<PresetFormState> {
  await requireAdmin();
  const label = String(formData.get("label") || "").trim().slice(0, 40);
  const transportType = String(formData.get("transportType") || "");
  const oneWayAmount = Number(formData.get("oneWayAmount"));
  const staffId = String(formData.get("staffId") || "") || null;
  if (!label) return { error: "区間・品目の名前を入力してください。" };
  if (!PRESET_TRANSPORT_TYPES.some((t) => t.value === transportType)) return { error: "交通手段を選んでください。" };
  if (!Number.isInteger(oneWayAmount) || oneWayAmount <= 0) return { error: "片道の金額（税込）を入力してください。" };
  if (staffId && !(await prisma.staff.findUnique({ where: { id: staffId }, select: { id: true } }))) return { error: "スタッフが見つかりません。" };
  const last = await prisma.expensePreset.findFirst({ orderBy: { sortOrder: "desc" }, select: { sortOrder: true } });
  await prisma.expensePreset.create({ data: { label, transportType, oneWayAmount, staffId, sortOrder: (last?.sortOrder ?? 0) + 1 } });
  revalidatePath("/admin/expense-presets");
  return { error: null, ok: `「${label}」を登録しました。` };
}

export async function deletePreset(id: string) {
  await requireAdmin();
  await prisma.expensePreset.deleteMany({ where: { id } });
  revalidatePath("/admin/expense-presets");
}
