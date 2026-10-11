-- Proje aktif/pasif. Mevcut projeler aktif kalır; veri silinmez.
-- AlterTable
ALTER TABLE "Project" ADD COLUMN     "aktif" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "pasifTarihi" TIMESTAMP(3);

