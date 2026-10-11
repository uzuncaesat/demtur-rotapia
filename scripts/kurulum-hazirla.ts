#!/usr/bin/env npx tsx
/**
 * Yeni müşteri kurulumu — 1. adım: gizli değerleri üretir ve yerel bir env dosyasına yazar.
 * Değerler ekrana basılmaz; dosya git'e girmez (.env*.local).
 *
 * Kullanım:
 *   npm run kurulum:hazirla -- --firma "Acme Servis Taşımacılık" --kod acme
 *
 * Ayrıntılı akış: docs/internal/customer-provisioning.md
 */
import { existsSync, writeFileSync } from "fs";
import path from "path";
import { randomBytes } from "crypto";
import { generatePriceEncryptionKey } from "../src/lib/price-crypto";

function parseArgs() {
  const args = process.argv.slice(2);
  const result: Record<string, string> = {};
  for (let i = 0; i < args.length; i++) {
    if (args[i]?.startsWith("--") && args[i + 1] && !args[i + 1].startsWith("--")) {
      result[args[i].slice(2)] = args[i + 1];
      i++;
    }
  }
  return result;
}

function main() {
  const { firma, kod } = parseArgs();
  if (!firma || !kod) {
    throw new Error('Kullanım: npm run kurulum:hazirla -- --firma "Firma Adı" --kod firmakodu');
  }
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(kod)) {
    throw new Error("--kod yalnızca küçük harf, rakam ve tire içermeli (ör. acme, korfez-servis)");
  }

  const fileName = `.env.${kod}.local`;
  const filePath = path.join(process.cwd(), fileName);
  if (existsSync(filePath)) {
    throw new Error(
      `${fileName} zaten var. Bu müşterinin anahtarı üretilmiş olabilir; üzerine yazılmadı. ` +
        "(Anahtar değişirse o kurulumdaki fiyatlar okunamaz.)"
    );
  }

  const content = `# ${firma} — müşteri kurulumu (${new Date().toISOString().slice(0, 10)})
# BU DOSYA GİZLİDİR: git'e girmez, kimseyle paylaşılmaz, sohbet/e-postaya yapıştırılmaz.
# PRICE_ENCRYPTION_KEY kaybolursa bu müşterinin tüm fiyatları okunamaz → şifre kasasına (1Password vb.) da kaydedin.

FIRMA_ADI="${firma.replace(/"/g, "'")}"
FIRMA_KODU="${kod}"

# --- Vercel'e (Settings → Environment Variables, Production) aynen girilecekler ---
PRICE_ENCRYPTION_KEY="${generatePriceEncryptionKey()}"
NEXTAUTH_SECRET="${randomBytes(32).toString("base64")}"
CRON_SECRET="${randomBytes(32).toString("hex")}"

# --- Vercel'den alınıp buraya yazılacaklar ---
# Storage → veritabanı → bağlantı bilgileri → DATABASE_URL
DATABASE_URL=""
# Settings → Domains → kısa adres (https:// ile, sonda / olmadan). Vercel'e de aynı değeri girin.
NEXTAUTH_URL=""
`;

  writeFileSync(filePath, content, { encoding: "utf-8", flag: "wx" });

  console.log(`
✓ ${fileName} oluşturuldu (${firma}). Gizli değerler ekrana yazılmadı.

Sıradaki adımlar:
  1. ${fileName} dosyasını şifre kasasına da kaydedin.
  2. Vercel → Add New → Project → aynı GitHub reposu. Proje adı: rotapia-${kod}
     Environment Variables: dosyadaki PRICE_ENCRYPTION_KEY, NEXTAUTH_SECRET, CRON_SECRET → Deploy
     (Veritabanı henüz yok; bu ilk deploy hata verebilir, normal.)
  3. Proje → Storage → Create Database → Neon
     Bölge: Frankfurt (eu-central-1)  ← KVKK için önemli, ABD seçmeyin
     Projeye bağlayın (Production).
  4. Settings → Domains adresini NEXTAUTH_URL olarak Vercel'e ve ${fileName} dosyasına girin.
     Storage'daki DATABASE_URL'i ${fileName} dosyasına yazın.
  5. Deployments → ⋯ → Redeploy (tablolar oluşur).
  6. npx tsx --env-file=${fileName} scripts/kurulum-tamamla.ts --admin-email <e-posta> --admin-ad "<Ad Soyad>"
`);
}

try {
  main();
} catch (e) {
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
}
