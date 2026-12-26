import { prisma } from "@/lib/prisma";
import { isSigner } from "@/lib/esign";
import { parseFields, partyOf } from "@/lib/esign-fields";
import { stamp } from "@/lib/esign-pdf";

export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const c = await prisma.contract.findUnique({ where: { token } });
  if (!c || (!partyOf(c.fields) && !(await isSigner(c.id)))) return new Response("Not found", { status: 404 });
  const fields = parseFields(c.fields);
  const body = c.signedPdf ?? (fields && c.ownSealPng ? await stamp(c.originalPdf, fields, { ownSeal: c.ownSealPng }) : c.originalPdf);
  return new Response(new Uint8Array(body), { headers: { "Content-Type": "application/pdf", "Cache-Control": "private, no-store", "Content-Disposition": "inline; filename=contract.pdf" } });
}
