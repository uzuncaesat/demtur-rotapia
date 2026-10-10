/**
 * Mevcut düz metin fiyat alanlarını AES-256-GCM ile şifreler.
 * Şema migration (Float -> String) sonrası bir kez çalıştırın.
 *
 * Kullanım: PRICE_ENCRYPTION_KEY=... npx tsx scripts/migrate-encrypt-prices.ts
 */
import { PrismaClient } from "@prisma/client";
import { encryptPrice, isLegacyPlainPrice } from "../src/lib/price-crypto";

const prisma = new PrismaClient();

async function encryptField(value: string | null | undefined): Promise<string | null> {
  if (value == null || value === "") return null;
  if (!isLegacyPlainPrice(value)) return value;
  const num = parseFloat(value);
  if (!Number.isFinite(num)) {
    throw new Error(`Geçersiz fiyat değeri: ${value}`);
  }
  return encryptPrice(num);
}

async function main() {
  if (!process.env.PRICE_ENCRYPTION_KEY) {
    throw new Error("PRICE_ENCRYPTION_KEY tanımlı olmalı");
  }

  let updated = 0;

  const routes = await prisma.route.findMany();
  for (const r of routes) {
    const birimFiyat = await encryptField(r.birimFiyat);
    const fabrikaFiyati = await encryptField(r.fabrikaFiyati);
    if (birimFiyat !== r.birimFiyat || fabrikaFiyati !== r.fabrikaFiyati) {
      await prisma.route.update({
        where: { id: r.id },
        data: { birimFiyat: birimFiyat!, fabrikaFiyati },
      });
      updated++;
    }
  }
  console.log(`Route: ${routes.length} kayıt tarandı`);

  const entries = await prisma.timesheetEntry.findMany();
  for (const e of entries) {
    const birimFiyatSnapshot = await encryptField(e.birimFiyatSnapshot);
    const fabrikaFiyatSnapshot = await encryptField(e.fabrikaFiyatSnapshot);
    if (
      birimFiyatSnapshot !== e.birimFiyatSnapshot ||
      fabrikaFiyatSnapshot !== e.fabrikaFiyatSnapshot
    ) {
      await prisma.timesheetEntry.update({
        where: { id: e.id },
        data: { birimFiyatSnapshot: birimFiyatSnapshot!, fabrikaFiyatSnapshot },
      });
      updated++;
    }
  }
  console.log(`TimesheetEntry: ${entries.length} kayıt tarandı`);

  const extraWorks = await prisma.extraWork.findMany();
  for (const ew of extraWorks) {
    const fiyat = await encryptField(ew.fiyat);
    const fabrikaFiyati = await encryptField(ew.fabrikaFiyati);
    if (fiyat !== ew.fiyat || fabrikaFiyati !== ew.fabrikaFiyati) {
      await prisma.extraWork.update({
        where: { id: ew.id },
        data: { fiyat: fiyat!, fabrikaFiyati },
      });
      updated++;
    }
  }
  console.log(`ExtraWork: ${extraWorks.length} kayıt tarandı`);

  const fuelEntries = await prisma.fuelEntry.findMany();
  for (const f of fuelEntries) {
    const birimFiyat = await encryptField(f.birimFiyat);
    if (birimFiyat !== f.birimFiyat) {
      await prisma.fuelEntry.update({
        where: { id: f.id },
        data: { birimFiyat: birimFiyat! },
      });
      updated++;
    }
  }
  console.log(`FuelEntry: ${fuelEntries.length} kayıt tarandı`);

  console.log(`Tamamlandı. ${updated} kayıt şifrelendi.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
