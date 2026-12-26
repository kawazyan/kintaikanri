"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { hashPassword } from "@/lib/esign";
import { seedSamples } from "@/lib/esign-sample";

export async function createCompany(formData: FormData) {
  await requireAdmin();
  const name = String(formData.get("name") ?? "").trim();
  const loginId = String(formData.get("loginId") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  if (!name || !/^[A-Za-z0-9_-]{4,32}$/.test(loginId) || password.length < 10) redirect("/admin/contract-companies?error=input");
  if (await prisma.contractCompany.findUnique({ where: { loginId } })) redirect("/admin/contract-companies?error=dup");
  const created = await prisma.contractCompany.create({ data: { name, loginId, passwordHash: hashPassword(password) } });
  await seedSamples(created.id, name);
  revalidatePath("/admin/contract-companies");
  redirect("/admin/contract-companies?ok=1");
}
