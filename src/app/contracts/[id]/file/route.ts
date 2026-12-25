import { prisma } from "@/lib/prisma";
import { requireCompany } from "@/lib/esign";
import { parseFields } from "@/lib/esign-fields";
import { stamp } from "@/lib/esign-pdf";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const company = await requireCompany();
  const { id } = await params;
  const c = await prisma.contract.findFirst({ where: { id, companyId: company.id } });
  if (!c) return new Response("Not found", { status: 404 });
  const fields = parseFields(c.fields);
  const body = c.signedPdf ?? (fields && c.ownSealPng ? await stamp(c.originalPdf, fields, { ownSeal: c.ownSealPng }) : c.originalPdf);
  return new Response(new Uint8Array(body), { headers: { "Content-Type": "application/pdf", "Cache-Control": "private, no-store", "Content-Disposition": "inline; filename=contract.pdf" } });
}
