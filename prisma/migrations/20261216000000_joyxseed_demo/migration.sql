-- JOYXSEED向けデモ: 経費精算の詳細・行った現場・起床報告・アプリ内通知・打刻の住所
-- AlterTable
ALTER TABLE "ClockRecord" ADD COLUMN     "address" TEXT;

-- AlterTable
ALTER TABLE "Expense" ADD COLUMN     "deadlineAt" TIMESTAMP(3),
ADD COLUMN     "distanceKm" DOUBLE PRECISION,
ADD COLUMN     "editCount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "lastEditedAt" TIMESTAMP(3),
ADD COLUMN     "oneWayAmount" INTEGER,
ADD COLUMN     "receiptImage" TEXT,
ADD COLUMN     "shiftId" TEXT,
ADD COLUMN     "siteAddress" TEXT,
ADD COLUMN     "siteName" TEXT,
ADD COLUMN     "storeName" TEXT,
ADD COLUMN     "transportType" TEXT,
ADD COLUMN     "tripType" TEXT;

-- AlterTable
ALTER TABLE "Staff" ADD COLUMN     "homeAddress" TEXT;

-- CreateTable
CREATE TABLE "StaffSite" (
    "id" TEXT NOT NULL,
    "staffId" TEXT NOT NULL,
    "siteName" TEXT NOT NULL,
    "siteAddress" TEXT,
    "oneWayKm" DOUBLE PRECISION,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StaffSite_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WakeUpReport" (
    "id" TEXT NOT NULL,
    "staffId" TEXT NOT NULL,
    "dateKey" TEXT NOT NULL,
    "shiftId" TEXT,
    "reportedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WakeUpReport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AppNotice" (
    "id" TEXT NOT NULL,
    "audience" TEXT NOT NULL,
    "staffId" TEXT,
    "kind" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "dedupeKey" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "readAt" TIMESTAMP(3),

    CONSTRAINT "AppNotice_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "StaffSite_staffId_siteName_key" ON "StaffSite"("staffId", "siteName");

-- CreateIndex
CREATE UNIQUE INDEX "WakeUpReport_staffId_dateKey_key" ON "WakeUpReport"("staffId", "dateKey");

-- CreateIndex
CREATE UNIQUE INDEX "AppNotice_dedupeKey_key" ON "AppNotice"("dedupeKey");

-- CreateIndex
CREATE INDEX "AppNotice_audience_createdAt_idx" ON "AppNotice"("audience", "createdAt");

-- CreateIndex
CREATE INDEX "AppNotice_staffId_createdAt_idx" ON "AppNotice"("staffId", "createdAt");

-- CreateIndex
CREATE INDEX "Expense_shiftId_idx" ON "Expense"("shiftId");


