-- 他社から給料が直接出る人の最低保証と前借り(管理画面のみ)。
CREATE TABLE IF NOT EXISTS "StaffGuarantee" (
  "id" TEXT NOT NULL,
  "staffId" TEXT NOT NULL,
  "floorAmount" INTEGER NOT NULL,
  "deductFromMonth" TEXT NOT NULL,
  "thirdPartyName" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "StaffGuarantee_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "StaffGuarantee_staffId_key" ON "StaffGuarantee"("staffId");
CREATE TABLE IF NOT EXISTS "StaffAdvance" (
  "id" TEXT NOT NULL,
  "staffId" TEXT NOT NULL,
  "yearMonth" TEXT NOT NULL,
  "amount" INTEGER NOT NULL,
  "note" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "StaffAdvance_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "StaffAdvance_staffId_idx" ON "StaffAdvance"("staffId");
CREATE TABLE IF NOT EXISTS "StaffGuaranteeMonth" (
  "id" TEXT NOT NULL,
  "staffId" TEXT NOT NULL,
  "workMonth" TEXT NOT NULL,
  "netAmount" INTEGER NOT NULL,
  "note" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "StaffGuaranteeMonth_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "StaffGuaranteeMonth_staffId_workMonth_key" ON "StaffGuaranteeMonth"("staffId", "workMonth");
ALTER TABLE "StaffGuarantee" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "StaffAdvance" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "StaffGuaranteeMonth" ENABLE ROW LEVEL SECURITY;
