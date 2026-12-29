-- 月末の打刻チェックへの本人の回答
CREATE TABLE IF NOT EXISTS "MonthCheckAnswer" (
  "id" TEXT NOT NULL,
  "staffId" TEXT NOT NULL,
  "date" TEXT NOT NULL,
  "issue" TEXT NOT NULL,
  "choice" TEXT NOT NULL,
  "substituteDate" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "MonthCheckAnswer_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "MonthCheckAnswer_staffId_date_issue_key" ON "MonthCheckAnswer"("staffId", "date", "issue");
CREATE INDEX IF NOT EXISTS "MonthCheckAnswer_date_idx" ON "MonthCheckAnswer"("date");
ALTER TABLE "MonthCheckAnswer" ENABLE ROW LEVEL SECURITY;
