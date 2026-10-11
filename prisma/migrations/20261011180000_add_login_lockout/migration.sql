-- Giriş kilidi ve doğrulama kodu deneme sayacı. Varsayılanlı yeni kolonlar; mevcut veriye dokunmaz.
-- AlterTable
ALTER TABLE "User" ADD COLUMN     "failedLoginAttempts" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "lockedUntil" TIMESTAMP(3),
ADD COLUMN     "verificationAttempts" INTEGER NOT NULL DEFAULT 0;

