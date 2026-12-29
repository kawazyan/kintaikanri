ALTER TABLE "Client" ADD COLUMN IF NOT EXISTS "invoiceRegNo" TEXT;
ALTER TABLE "Client" ADD COLUMN IF NOT EXISTS "vendorOnly" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "ReceivedInvoice" ADD COLUMN IF NOT EXISTS "registrationNo" TEXT;
ALTER TABLE "ReceivedInvoice" ADD COLUMN IF NOT EXISTS "clientId" TEXT;
ALTER TABLE "ReceivedInvoice" ADD CONSTRAINT "ReceivedInvoice_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX IF NOT EXISTS "ReceivedInvoice_clientId_idx" ON "ReceivedInvoice"("clientId");
