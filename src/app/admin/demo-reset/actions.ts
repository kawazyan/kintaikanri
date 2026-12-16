"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isDemoMode } from "@/lib/demo";
import { DEMO_SEED_SQL } from "@/lib/demo-seed-sql";
import { DEMO_SCHEMA_SQL } from "@/lib/demo-schema-sql";

export async function resetDemoData() {
  await requireAdmin();
  if (!isDemoMode()) throw new Error("デモ環境ではないため初期化できません。");
  const schema = process.env.DB_SCHEMA;
  await prisma.$transaction(
    async (tx) => {
      if (schema) await tx.$executeRawUnsafe(`SET LOCAL search_path TO "${schema.replace(/"/g, "")}"`);
      // 区画がまだ空なら、先に表を作る(初回だけ)
      const exists = await tx.$queryRawUnsafe<{ t: string | null }[]>(`SELECT to_regclass('"Staff"')::text AS t`);
      if (!exists[0]?.t) await tx.$executeRawUnsafe(DEMO_SCHEMA_SQL);
      for (const sql of DEMO_SEED_SQL) await tx.$executeRawUnsafe(sql);
    },
    { timeout: 120_000, maxWait: 20_000 },
  );
  revalidatePath("/", "layout");
  redirect("/admin?reset=1");
}
