-- AlterTable: Puantaj kilitleme (ay kapatma). Mevcut puantajlar kilitsiz kalır.
ALTER TABLE "Timesheet" ADD COLUMN "lockedAt" TIMESTAMP(3);
ALTER TABLE "Timesheet" ADD COLUMN "lockedById" TEXT;

-- AddForeignKey
ALTER TABLE "Timesheet" ADD CONSTRAINT "Timesheet_lockedById_fkey" FOREIGN KEY ("lockedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
