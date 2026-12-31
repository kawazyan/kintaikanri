-- 打刻の回答を管理画面で反映した日時・人・対象シフト
ALTER TABLE "MonthCheckAnswer" ADD COLUMN IF NOT EXISTS "appliedAt" TIMESTAMP(3);
ALTER TABLE "MonthCheckAnswer" ADD COLUMN IF NOT EXISTS "appliedBy" TEXT;
ALTER TABLE "MonthCheckAnswer" ADD COLUMN IF NOT EXISTS "appliedShiftId" TEXT;
