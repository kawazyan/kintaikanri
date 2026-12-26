"use server";

import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { setCompanySession } from "@/lib/esign";
import { ownCompany } from "@/lib/esign-own";

// 取引先の枠の「締結済契約書」: 管理者としてそのまま、この取引先との締結済みの契約書を開く
export async function openSignedContracts(clientId: string) {
  await requireAdmin();
  const client = await prisma.client.findUnique({ where: { id: clientId }, select: { name: true, email: true, invoiceEmails: true } });
  if (!client) redirect("/admin/clients");
  const company = await ownCompany();
  const email = client.invoiceEmails?.split(",")[0].trim() || client.email;
  const partner = await prisma.contractPartner.upsert({
    where: { companyId_name: { companyId: company.id, name: client.name } },
    create: { companyId: company.id, name: client.name, email },
    update: {},
    include: { contracts: { where: { status: { in: ["SIGNED", "MANUAL"] } }, select: { id: true } } },
  });
  await setCompanySession(company.id);
  redirect(partner.contracts.length === 1 ? `/contracts/${partner.contracts[0].id}` : `/contracts/partners/${partner.id}?signed=1`);
}
