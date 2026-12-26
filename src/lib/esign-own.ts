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

export type OwnInfo = { name: string; postalCode: string; address: string; phone: string; representative: string };

// 自社情報は、最後に確定した内容を操作の記録から読む(DBの列は増やさない)
export const OWN_INFO_ACTION = "自社情報を確定";
export async function ownInfo(company: { id: string; name: string }): Promise<OwnInfo> {
  const last = await prisma.contractEvent.findFirst({ where: { action: OWN_INFO_ACTION, contract: { companyId: company.id } }, orderBy: { createdAt: "desc" }, select: { detail: true } });
  const saved = last?.detail ? (JSON.parse(last.detail) as Partial<OwnInfo>) : {};
  return { postalCode: "", address: "", phone: "", representative: "", ...saved, name: company.name };
}
