-- CreateTable
CREATE TABLE "Tour" (
    "id" TEXT NOT NULL,
    "ad" TEXT NOT NULL,
    "baslangic" TIMESTAMP(3) NOT NULL,
    "bitis" TIMESTAMP(3),
    "sure" TEXT NOT NULL,
    "kalkisYeri" TEXT,
    "kalkisSaati" TEXT,
    "kontenjan" INTEGER NOT NULL,
    "kisiBasiFiyat" DOUBLE PRECISION NOT NULL,
    "durum" TEXT NOT NULL DEFAULT 'TASLAK',
    "program" JSONB NOT NULL DEFAULT '[]',
    "dahil" TEXT[],
    "haric" TEXT[],
    "notlar" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "organizationId" TEXT NOT NULL,

    CONSTRAINT "Tour_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TourVehicle" (
    "id" TEXT NOT NULL,
    "kiraBedeli" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "tourId" TEXT NOT NULL,
    "vehicleId" TEXT NOT NULL,
    "driverId" TEXT,

    CONSTRAINT "TourVehicle_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TourReservation" (
    "id" TEXT NOT NULL,
    "iletisimAd" TEXT NOT NULL,
    "telefon" TEXT,
    "kisiSayisi" INTEGER NOT NULL,
    "tutar" DOUBLE PRECISION NOT NULL,
    "kalkisNoktasi" TEXT,
    "notlar" TEXT,
    "durum" TEXT NOT NULL DEFAULT 'AKTIF',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "tourId" TEXT NOT NULL,
    "tourVehicleId" TEXT,

    CONSTRAINT "TourReservation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TourPassenger" (
    "id" TEXT NOT NULL,
    "adSoyad" TEXT NOT NULL,
    "sira" INTEGER NOT NULL DEFAULT 0,
    "reservationId" TEXT NOT NULL,

    CONSTRAINT "TourPassenger_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TourPayment" (
    "id" TEXT NOT NULL,
    "tip" TEXT NOT NULL,
    "tutar" DOUBLE PRECISION NOT NULL,
    "yontem" TEXT NOT NULL,
    "tarih" TIMESTAMP(3) NOT NULL,
    "aciklama" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reservationId" TEXT NOT NULL,
    "createdById" TEXT,

    CONSTRAINT "TourPayment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TourExpense" (
    "id" TEXT NOT NULL,
    "kategori" TEXT NOT NULL,
    "aciklama" TEXT NOT NULL,
    "tutar" DOUBLE PRECISION NOT NULL,
    "tarih" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "tourId" TEXT NOT NULL,

    CONSTRAINT "TourExpense_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Tour_organizationId_baslangic_idx" ON "Tour"("organizationId", "baslangic");

-- CreateIndex
CREATE UNIQUE INDEX "TourVehicle_tourId_vehicleId_key" ON "TourVehicle"("tourId", "vehicleId");

-- CreateIndex
CREATE INDEX "TourReservation_tourId_idx" ON "TourReservation"("tourId");

-- AddForeignKey
ALTER TABLE "Tour" ADD CONSTRAINT "Tour_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TourVehicle" ADD CONSTRAINT "TourVehicle_tourId_fkey" FOREIGN KEY ("tourId") REFERENCES "Tour"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TourVehicle" ADD CONSTRAINT "TourVehicle_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TourVehicle" ADD CONSTRAINT "TourVehicle_driverId_fkey" FOREIGN KEY ("driverId") REFERENCES "Driver"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TourReservation" ADD CONSTRAINT "TourReservation_tourId_fkey" FOREIGN KEY ("tourId") REFERENCES "Tour"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TourReservation" ADD CONSTRAINT "TourReservation_tourVehicleId_fkey" FOREIGN KEY ("tourVehicleId") REFERENCES "TourVehicle"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TourPassenger" ADD CONSTRAINT "TourPassenger_reservationId_fkey" FOREIGN KEY ("reservationId") REFERENCES "TourReservation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TourPayment" ADD CONSTRAINT "TourPayment_reservationId_fkey" FOREIGN KEY ("reservationId") REFERENCES "TourReservation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TourPayment" ADD CONSTRAINT "TourPayment_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TourExpense" ADD CONSTRAINT "TourExpense_tourId_fkey" FOREIGN KEY ("tourId") REFERENCES "Tour"("id") ON DELETE CASCADE ON UPDATE CASCADE;

