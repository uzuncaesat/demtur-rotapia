#!/usr/bin/env npx tsx
/**
 * Yeni müşteri ortamı hazırlama iskeleti.
 * Neon + Vercel provisioning adımlarını otomatikleştirmek için genişletilebilir.
 *
 * Kullanım:
 *   npx tsx scripts/provision-customer.ts --name "Acme Servis" --slug acme
 */

import { generatePriceEncryptionKey } from "../src/lib/price-crypto";

function parseArgs() {
  const args = process.argv.slice(2);
  const result: Record<string, string> = {};
  for (let i = 0; i < args.length; i++) {
    if (args[i]?.startsWith("--") && args[i + 1]) {
      result[args[i].slice(2)] = args[i + 1];
      i++;
    }
  }
  return result;
}

async function main() {
  const { name, slug } = parseArgs();
  if (!name || !slug) {
    console.error("Kullanım: --name \"Müşteri Adı\" --slug musteri-kisa-ad");
    process.exit(1);
  }

  const priceKey = generatePriceEncryptionKey();
  const nextAuthSecret = generatePriceEncryptionKey();

  console.log("\n=== Müşteri provisioning özeti ===");
  console.log(`Müşteri: ${name}`);
  console.log(`Slug: ${slug}`);
  console.log("\n1. Neon: Yeni PostgreSQL projesi oluştur (ayrı DB)");
  console.log("2. Vercel: Yeni proje deploy et (aynı repo, farklı env)");
  console.log("3. Ortam değişkenleri (Vercel + Neon):");
  console.log(`   DATABASE_URL=<neon pooled>`);
  console.log(`   DIRECT_DATABASE_URL=<neon direct>`);
  console.log(`   NEXTAUTH_SECRET=${nextAuthSecret}`);
  console.log(`   NEXTAUTH_URL=https://${slug}.yourdomain.com`);
  console.log(`   PRICE_ENCRYPTION_KEY=${priceKey}`);
  console.log("4. Deploy sonrası: prisma migrate deploy");
  console.log("5. Mevcut düz metin veri varsa: npx tsx scripts/migrate-encrypt-prices.ts");
  console.log("6. Anahtarı vendor kasasında (1Password vb.) müşteri slug ile sakla");
  console.log("\nNOT: PRICE_ENCRYPTION_KEY yalnızca bu müşteriye özel olmalı.\n");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
