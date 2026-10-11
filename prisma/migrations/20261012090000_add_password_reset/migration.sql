-- "Şifremi unuttum" kodu için alanlar. Mevcut veri etkilenmez.
ALTER TABLE "User" ADD COLUMN "resetCodeHash" TEXT,
ADD COLUMN "resetCodeExpires" TIMESTAMP(3),
ADD COLUMN "resetCodeAttempts" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "resetRequestedAt" TIMESTAMP(3),
ADD COLUMN "resetRequestCount" INTEGER NOT NULL DEFAULT 0;
