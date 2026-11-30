-- 送付済み請求書の入金状況(請求管理の一覧のボタン)。未設定(NULL)=未入金。
ALTER TABLE "Invoice" ADD COLUMN IF NOT EXISTS "paymentStatus" TEXT; -- PAID=入金済 / DIFF=相違有(金額手入力) / NULL=未入金
ALTER TABLE "Invoice" ADD COLUMN IF NOT EXISTS "receivedAmount" INTEGER; -- 実際に入金された金額(税込)
ALTER TABLE "Invoice" ADD COLUMN IF NOT EXISTS "paymentUpdatedAt" TIMESTAMP(3);
