-- Fiyat alanlarını şifreli metin (String) olarak saklamak için tip dönüşümü
-- Mevcut sayısal değerler metne cast edilir; migrate-encrypt-prices.ts ile AES şifreleme uygulanır

ALTER TABLE "Route" ALTER COLUMN "birimFiyat" TYPE TEXT USING "birimFiyat"::TEXT;
ALTER TABLE "Route" ALTER COLUMN "fabrikaFiyati" TYPE TEXT USING "fabrikaFiyati"::TEXT;

ALTER TABLE "TimesheetEntry" ALTER COLUMN "birimFiyatSnapshot" TYPE TEXT USING "birimFiyatSnapshot"::TEXT;
ALTER TABLE "TimesheetEntry" ALTER COLUMN "fabrikaFiyatSnapshot" TYPE TEXT USING "fabrikaFiyatSnapshot"::TEXT;

ALTER TABLE "ExtraWork" ALTER COLUMN "fiyat" TYPE TEXT USING "fiyat"::TEXT;
ALTER TABLE "ExtraWork" ALTER COLUMN "fabrikaFiyati" TYPE TEXT USING "fabrikaFiyati"::TEXT;

ALTER TABLE "FuelEntry" ALTER COLUMN "birimFiyat" TYPE TEXT USING "birimFiyat"::TEXT;
