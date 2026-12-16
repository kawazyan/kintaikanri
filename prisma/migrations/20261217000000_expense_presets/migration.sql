-- AlterTable
ALTER TABLE "Expense" ADD COLUMN "itemLabel" TEXT;

-- CreateTable
CREATE TABLE "ExpensePreset" (
    "id" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "transportType" TEXT NOT NULL,
    "oneWayAmount" INTEGER NOT NULL,
    "staffId" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ExpensePreset_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ExpensePreset_staffId_idx" ON "ExpensePreset"("staffId");
