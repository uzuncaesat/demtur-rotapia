#!/usr/bin/env npx tsx
/**
 * Yeni müşteri kurulumu — son adım: firmayı ve ilk ADMIN hesabını oluşturur.
 * Vercel'de ilk başarılı deploy (tablolar oluştuktan) sonra, müşterinin env dosyasıyla çalıştırılır:
 *
 *   npx tsx --env-file=.env.acme.local scripts/kurulum-tamamla.ts --admin-email ali@acme.com --admin-ad "Ali Yılmaz"
 *
 * Kontroller: tablolar/migration'lar tamam mı, şifreleme anahtarı çalışıyor mu, veritabanı boş mu
 * (canlı veya başka müşteri veritabanıysa durur). Tekrar çalıştırılabilir: aynı admin zaten varsa
 * yeni hesap açmaz; şifreyi yenilemek için --sifre-yenile ekleyin.
 */
import { readdirSync } from "fs";
import path from "path";
import { randomBytes } from "crypto";
import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";
import { decryptPrice, encryptPrice } from "../src/lib/price-crypto";
import { passwordSchema } from "../src/lib/validations/password";

function parseArgs() {
  const args = process.argv.slice(2);
  const result: Record<string, string | true> = {};
  for (let i = 0; i < args.length; i++) {
    if (!args[i]?.startsWith("--")) continue;
    const next = args[i + 1];
    if (next && !next.startsWith("--")) {
      result[args[i].slice(2)] = next;
      i++;
    } else {
      result[args[i].slice(2)] = true;
    }
  }
  return result;
}

function fail(message: string): never {
  throw new Error(message);
}

function tempPassword() {
  // Politika: ≥10 karakter, harf + rakam. Okurken karışan karakterler (0/O, 1/l/I) yok.
  const chars = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ";
  const bytes = randomBytes(10);
  const letters = Array.from(bytes, (b) => chars[b % chars.length]).join("");
  const pw = `${letters.slice(0, 5)}-${letters.slice(5)}-${randomBytes(2).readUInt16BE() % 90 + 10}`;
  passwordSchema.parse(pw);
  return pw;
}

async function main() {
  const args = parseArgs();
  const adminEmail = typeof args["admin-email"] === "string" ? args["admin-email"].trim().toLowerCase() : "";
  const adminAd = typeof args["admin-ad"] === "string" ? args["admin-ad"].trim() : "";
  const resetPassword = args["sifre-yenile"] === true;

  const firmaAdi = process.env.FIRMA_ADI?.trim();
  const firmaKodu = process.env.FIRMA_KODU?.trim();
  if (!firmaAdi || !firmaKodu) {
    fail("FIRMA_ADI / FIRMA_KODU yok. Komutu müşterinin env dosyasıyla çalıştırın: npx tsx --env-file=.env.<kod>.local ...");
  }
  if (!adminEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(adminEmail) || !adminAd) {
    fail('Kullanım: ... scripts/kurulum-tamamla.ts --admin-email ali@firma.com --admin-ad "Ali Yılmaz"');
  }
  if (!process.env.DATABASE_URL) {
    fail("DATABASE_URL boş. Vercel → Storage'daki bağlantı adresini env dosyasına yazın.");
  }

  // 1) Şifreleme anahtarı
  try {
    if (decryptPrice(encryptPrice(1234.5)) !== 1234.5) fail("ters çözme farklı sonuç verdi");
  } catch (e) {
    fail(`PRICE_ENCRYPTION_KEY çalışmıyor: ${e instanceof Error ? e.message : e}`);
  }
  console.log("✓ Şifreleme anahtarı çalışıyor");

  const prisma = new PrismaClient();
  try {
    // 2) Migration'lar: repodaki her migration veritabanında uygulanmış olmalı
    const local = readdirSync(path.join(process.cwd(), "prisma", "migrations"), { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name);
    let applied: string[];
    try {
      const rows = await prisma.$queryRaw<{ migration_name: string }[]>`
        SELECT migration_name FROM "_prisma_migrations" WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL`;
      applied = rows.map((r) => r.migration_name);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (/Can't reach database|connect|ECONNREFUSED|authentication failed|password/i.test(msg)) {
        fail("Veritabanına bağlanılamadı. DATABASE_URL'i (ve Neon'da şifre yenilendiyse yeni adresi) kontrol edin.");
      }
      fail("Tablolar yok. Vercel'de redeploy yapıp başarılı bittiğini kontrol edin (build migration'ları uygular).");
    }
    const missing = local.filter((m) => !applied.includes(m));
    if (missing.length > 0) {
      fail(`Uygulanmamış migration var (${missing.join(", ")}). Vercel'de son kodla redeploy edin.`);
    }
    console.log(`✓ Veritabanı güncel (${local.length} migration)`);

    // 3) Zaten kurulu mu? (tekrar çalıştırma)
    const existing = await prisma.user.findUnique({ where: { email: adminEmail } });
    if (existing) {
      if (existing.role !== "ADMIN" || !existing.organizationId) {
        fail(`${adminEmail} bu veritabanında var ama firmaya bağlı bir ADMIN değil. Elle kontrol edin.`);
      }
      const org = await prisma.organization.findUnique({ where: { id: existing.organizationId } });
      if (!resetPassword) {
        console.log(`\nZaten kurulu: ${org?.name} — admin ${adminEmail}. Değişiklik yapılmadı.`);
        console.log("Admin şifresini yenilemek için komutu --sifre-yenile ile tekrar çalıştırın.");
        return;
      }
      const pw = tempPassword();
      await prisma.user.update({
        where: { id: existing.id },
        data: { password: await bcrypt.hash(pw, 10), failedLoginAttempts: 0, lockedUntil: null },
      });
      printHandover(org?.name ?? firmaAdi, adminEmail, pw);
      return;
    }

    // 4) Veritabanı boş olmalı (canlı / başka müşteri veritabanına yazmayı engeller)
    const [users, suppliers, vehicles, projects, drivers] = await Promise.all([
      prisma.user.count(),
      prisma.supplier.count(),
      prisma.vehicle.count(),
      prisma.project.count(),
      prisma.driver.count(),
    ]);
    if (users + suppliers + vehicles + projects + drivers > 0) {
      fail(
        `DURDURULDU: Veritabanı boş değil (${users} kullanıcı, ${projects} proje, ${vehicles} araç). ` +
          "Bu, canlı veya başka bir müşterinin veritabanı olabilir. DATABASE_URL'i kontrol edin."
      );
    }
    const orgs = await prisma.organization.findMany();
    if (orgs.length > 1) {
      fail(`Veritabanında ${orgs.length} organizasyon var; tek firmalı yeni kurulum bekleniyordu. Elle kontrol edin.`);
    }

    // 5) Firma: migration'ın açtığı boş "default-org" müşterinin firmasına dönüşür
    const org = orgs[0]
      ? await prisma.organization.update({
          where: { id: orgs[0].id },
          data: { name: firmaAdi, slug: firmaKodu, isActive: true },
        })
      : await prisma.organization.create({ data: { name: firmaAdi, slug: firmaKodu } });
    console.log(`✓ Firma: ${org.name}`);

    // 6) İlk ADMIN
    const pw = tempPassword();
    await prisma.user.create({
      data: {
        email: adminEmail,
        name: adminAd,
        password: await bcrypt.hash(pw, 10),
        role: "ADMIN",
        emailVerified: true,
        organizationId: org.id,
      },
    });
    console.log(`✓ Admin hesabı: ${adminAd} <${adminEmail}>`);

    printHandover(org.name, adminEmail, pw);
  } finally {
    await prisma.$disconnect();
  }
}

function printHandover(firma: string, email: string, pw: string) {
  const url = process.env.NEXTAUTH_URL || "(NEXTAUTH_URL boş — Vercel Domains adresi)";
  console.log(`
=== Teslim bilgileri: ${firma} ===
Adres : ${url}
E-posta: ${email}
Geçici şifre: ${pw}

Bu şifreyi müşteriye güvenli kanaldan iletin (ör. telefonda okuyun; e-posta/WhatsApp'ta düz metin bırakmayın).
Bu bilgiyi bir daha göremezsiniz; kaybolursa --sifre-yenile ile yeni şifre üretin.
Admin; diğer kullanıcıları Kullanıcılar sayfasından kendisi açar.
`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
});
