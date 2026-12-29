-- 他社からアップロードされた請求書。
CREATE TABLE IF NOT EXISTS "ReceivedInvoice" (
  "id" TEXT NOT NULL,
  "fileName" TEXT NOT NULL,
  "mimeType" TEXT NOT NULL,
  "fileData" BYTEA NOT NULL,
  "fileHash" TEXT NOT NULL,
  "vendorName" TEXT,
  "amount" INTEGER,
  "dueDate" TEXT,
  "payDate" TEXT,
  "paidDate" TEXT,
  "confirmedAt" TIMESTAMP(3),
  "remindedAt" TIMESTAMP(3),
  "urgentSentAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ReceivedInvoice_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "ReceivedInvoice_fileHash_key" ON "ReceivedInvoice"("fileHash");
ALTER TABLE "ReceivedInvoice" ENABLE ROW LEVEL SECURITY;
