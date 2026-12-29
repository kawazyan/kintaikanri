// デモ専用: 「取引先」の表はアプリ用のDBユーザーが持ち主なので、後から足した列は起動時にアプリ自身が追加する(何度実行しても同じ)。
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || !process.env.DB_SCHEMA) return;
  try {
    const { prisma } = await import("@/lib/prisma");
    const table = `"${process.env.DB_SCHEMA.replace(/"/g, "")}"."Client"`;
    await prisma.$executeRawUnsafe(`ALTER TABLE ${table} ADD COLUMN IF NOT EXISTS "invoiceRegNo" TEXT, ADD COLUMN IF NOT EXISTS "vendorOnly" BOOLEAN NOT NULL DEFAULT false`);
  } catch (e) {
    console.error("demo schema update failed", e);
  }
}
