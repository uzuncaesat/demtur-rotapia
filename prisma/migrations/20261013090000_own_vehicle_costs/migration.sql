-- Kendi firmamız tedarikçisi + aylık sabit giderler (kâr analizi). Mevcut veri etkilenmez.
-- AlterTable
ALTER TABLE "Supplier" ADD COLUMN     "kendiFirmamiz" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "FixedCost" (
    "id" TEXT NOT NULL,
    "ad" TEXT NOT NULL,
    "kategori" TEXT NOT NULL,
    "tutar" DOUBLE PRECISION NOT NULL,
    "periyot" TEXT NOT NULL DEFAULT 'AYLIK',
    "baslangicDonem" INTEGER NOT NULL,
    "bitisDonem" INTEGER,
    "notlar" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "organizationId" TEXT NOT NULL,
    "vehicleId" TEXT,

    CONSTRAINT "FixedCost_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "FixedCost_organizationId_baslangicDonem_idx" ON "FixedCost"("organizationId", "baslangicDonem");

-- AddForeignKey
ALTER TABLE "FixedCost" ADD CONSTRAINT "FixedCost_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FixedCost" ADD CONSTRAINT "FixedCost_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id") ON DELETE CASCADE ON UPDATE CASCADE;

