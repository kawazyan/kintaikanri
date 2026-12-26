import { prisma } from "@/lib/prisma";
import { hashPassword, newToken } from "@/lib/esign";
import { seedSamples } from "@/lib/esign-sample";

// 自社(この勤怠システムを使う会社)の電子契約。ほかの法人の契約は混ざらない。
export const OWN = { loginId: "joyxseed-own", name: "株式会社JOYXSEED（自社・デモ）" };

// パスワードはだれにも分からない値(法人ログインでは入れない。管理画面からだけ開く)
export async function ownCompany() {
  const company = await prisma.contractCompany.upsert({ where: { loginId: OWN.loginId }, create: { ...OWN, passwordHash: hashPassword(newToken()) }, update: {} });
  await seedSamples(company.id, company.name);
  return company;
}
