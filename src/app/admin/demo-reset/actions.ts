"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isDemoMode } from "@/lib/demo";
import { DEMO_SEED_SQL } from "@/lib/demo-seed-sql";
import { DEMO_SCHEMA_SQL } from "@/lib/demo-schema-sql";
import { demoReceivedInvoices, RECEIVED_INVOICE_SCHEMA_SQL } from "@/lib/demo-received-invoices";
import { ESIGN_SCHEMA_SQL } from "@/lib/esign-schema-sql";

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
      // 電子契約の表(後から追加したので、無ければ作る)と、お試しの契約データの消去
      const esign = await tx.$queryRawUnsafe<{ t: string | null }[]>(`SELECT to_regclass('"ContractCompany"')::text AS t`);
      if (!esign[0]?.t) await tx.$executeRawUnsafe(ESIGN_SCHEMA_SQL);
      await tx.$executeRawUnsafe(`TRUNCATE "ContractEvent", "Contract", "ContractPartner", "ContractCompany"`);
      // 受取請求書の表(無ければ作る)と見本データ
      const received = await tx.$queryRawUnsafe<{ t: string | null }[]>(`SELECT to_regclass('"ReceivedInvoice"')::text AS t`);
      if (!received[0]?.t) for (const sql of RECEIVED_INVOICE_SCHEMA_SQL) await tx.$executeRawUnsafe(sql);
      await tx.receivedInvoice.deleteMany();
      await tx.receivedInvoice.createMany({ data: demoReceivedInvoices(new Date()) });
    },
    { timeout: 120_000, maxWait: 20_000 },
  );
  revalidatePath("/", "layout");
  redirect("/admin?reset=1");
}
