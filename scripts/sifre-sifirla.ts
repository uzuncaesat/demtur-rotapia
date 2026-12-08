/**
 * Bir kullanıcının şifresini sıfırlar (yeni rastgele şifre üretir, giriş kilidini açar).
 * Verinin geri kalanına dokunmaz.
 *
 * Kullanıcıları listele (e-posta + rol):
 *   npx tsx --env-file=.env.demo.local scripts/sifre-sifirla.ts
 * Şifre sıfırla:
 *   npx tsx --env-file=.env.demo.local scripts/sifre-sifirla.ts --email demo@rotapia.com.tr
 *
 * Yeni şifre yalnızca terminale yazdırılır; girişten sonra Ayarlar'dan değiştirin.
 */
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { randomBytes } from "crypto";

const prisma = new PrismaClient();

function arg(ad: string) {
  const i = process.argv.indexOf(`--${ad}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

async function main() {
  const email = arg("email")?.trim().toLowerCase();

  if (!email) {
    const kullanicilar = await prisma.user.findMany({
      where: { role: { not: "SUPPLIER" } },
      orderBy: [{ role: "asc" }, { email: "asc" }],
      select: { email: true, role: true, lockedUntil: true },
    });
    console.log("Kullanıcılar:");
    for (const k of kullanicilar) console.log(`  ${k.role.padEnd(8)} ${k.email}${k.lockedUntil && k.lockedUntil > new Date() ? "  (kilitli)" : ""}`);
    console.log("\nŞifre sıfırlamak için: --email <adres>");
    return;
  }

  const user = await prisma.user.findUnique({ where: { email }, select: { id: true, role: true } });
  if (!user) {
    console.error(`Kullanıcı bulunamadı: ${email}`);
    process.exitCode = 1;
    return;
  }

  // Şifre politikası: en az 10 karakter, harf ve rakam
  const sifre = `Rota${randomBytes(5).toString("hex")}7`;
  await prisma.user.update({
    where: { id: user.id },
    data: { password: await bcrypt.hash(sifre, 10), failedLoginAttempts: 0, lockedUntil: null },
  });
  console.log(`${email} (${user.role}) şifresi sıfırlandı.`);
  console.log(`Yeni şifre: ${sifre}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
