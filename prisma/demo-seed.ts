/**
 * DEMO kurulumu için gerçekçi ama tamamen uydurma veri.
 * Firma, kişi, plaka ve telefonların hepsi hayalidir.
 *
 * Yalnızca ayrı bir DEMO veritabanında çalışır. Güvenlik kilitleri:
 *  - "--onay" argümanı olmadan çalışmaz.
 *  - Veritabanında demo dışında bir organizasyon veya kullanıcı varsa (ör. canlı DB) durur.
 * Her çalıştırmada demo verisini silip baştan oluşturur (demo sıfırlama).
 *
 * Kullanım (DATABASE_URL ve PRICE_ENCRYPTION_KEY demo kurulumunun değerleri olmalı):
 *   npm run db:demo-seed -- --onay
 * Demo kullanıcı şifresi: DEMO_PASSWORD verilmezse rastgele üretilir ve sonda yazdırılır.
 */
import { PrismaClient, type Vehicle } from "@prisma/client";
import bcrypt from "bcryptjs";
import { randomBytes } from "crypto";
import { encryptPrice } from "../src/lib/price-crypto";
import { turVerisiYukle } from "./demo-tur-seed";

const prisma = new PrismaClient();

const DEMO_ORG_ID = "demo-org";
const DEMO_SLUG = "demo";
// Müşteriye özel demo kurulumu için (ör. Demtur): firma adı, yönetici adı ve e-posta öneki ortam değişkeninden.
// Verilmezse genel demo değerleri kullanılır.
const FIRMA_ADI = process.env.DEMO_FIRMA_ADI?.trim() || "Demo Servis Taşımacılık";
const YONETICI_AD = process.env.DEMO_YONETICI_AD?.trim() || "Demo Yönetici";
const ONEK = process.env.DEMO_EPOSTA_ONEK?.trim();
const ADMIN_EMAIL = ONEK ? `${ONEK}@rotapia.com.tr` : "demo@rotapia.com.tr";
const MANAGER_EMAIL = ONEK ? `${ONEK}-projeci@rotapia.com.tr` : "projeci@rotapia.com.tr";
const FACTORY_EMAIL = ONEK ? `${ONEK}-fabrika@rotapia.com.tr` : "fabrika@rotapia.com.tr";

// Tekrarlanabilir rastgelelik: her sıfırlamada aynı demo
let seed = 20261011;
function rand() {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
}
const pick = <T,>(arr: readonly T[]) => arr[Math.floor(rand() * arr.length)];
const between = (min: number, max: number) => Math.round(min + rand() * (max - min));

const utcDay = (y: number, m: number, d: number) => new Date(Date.UTC(y, m - 1, d));
function addDays(date: Date, days: number) {
  const d = new Date(date);
  d.setUTCDate(d.getUTCDate() + days);
  return d;
}

async function guard() {
  if (!process.argv.includes("--onay")) {
    throw new Error(
      'Bu script veritabanındaki demo verisini silip yeniden oluşturur. Onaylıyorsanız "--onay" ile çalıştırın.'
    );
  }
  // Migration her yeni veritabanına boş bir "default-org" ekler; yalnızca verisi olan organizasyonlar engeller
  const foreignOrgs = await prisma.organization.count({
    where: {
      id: { not: DEMO_ORG_ID },
      OR: [
        { users: { some: {} } },
        { suppliers: { some: {} } },
        { drivers: { some: {} } },
        { vehicles: { some: {} } },
        { projects: { some: {} } },
      ],
    },
  });
  const foreignUsers = await prisma.user.count({
    where: { OR: [{ organizationId: null }, { organizationId: { not: DEMO_ORG_ID } }] },
  });
  if (foreignOrgs > 0 || foreignUsers > 0) {
    throw new Error(
      `DURDURULDU: Bu veritabanında verisi olan demo dışı ${foreignOrgs} organizasyon / ${foreignUsers} kullanıcı var. ` +
        "Canlı veya müşteri veritabanı olabilir. Demo verisi yalnızca boş/ayrı bir demo veritabanına yüklenir."
    );
  }
}

async function resetDemo() {
  const org = { organizationId: DEMO_ORG_ID };
  // Kısıtlı (RESTRICT) ilişkiler yüzünden sıralı silme; kalanı organizasyonla birlikte cascade silinir
  await prisma.timesheetEntry.deleteMany({ where: { timesheet: { project: org } } });
  await prisma.timesheet.deleteMany({ where: { project: org } });
  await prisma.extraWork.deleteMany({ where: { project: org } });
  await prisma.vehicle.updateMany({ where: org, data: { driverId: null } });
  await prisma.organization.deleteMany({ where: { id: DEMO_ORG_ID } });
}

const SUPPLIERS = [
  { firmaAdi: "Körfez Turizm Taşımacılık", vergiNo: "5810000001", vergiDairesi: "Körfez", telefon: "0262 000 10 01" },
  { firmaAdi: "Marmara Personel Servis Ltd.", vergiNo: "6120000002", vergiDairesi: "Gebze", telefon: "0262 000 10 02" },
  { firmaAdi: "Yıldız Servis Hizmetleri", vergiNo: "9480000003", vergiDairesi: "Tepecik", telefon: "0262 000 10 03" },
  { firmaAdi: "Anadolu Ulaşım A.Ş.", vergiNo: "0740000004", vergiDairesi: "İzmit", telefon: "0262 000 10 04" },
  { firmaAdi: "Derince Tur", vergiNo: "2930000005", vergiDairesi: "Derince", telefon: "0262 000 10 05" },
];

const DRIVER_NAMES = [
  "Ahmet Yılmaz", "Mehmet Kaya", "Mustafa Demir", "Hasan Çelik", "Hüseyin Şahin",
  "İbrahim Yıldız", "Ali Öztürk", "Murat Aydın", "Ömer Arslan", "Yusuf Doğan",
  "Kemal Kılıç", "Osman Aslan", "Recep Çetin", "Halil Koç", "Serkan Kurt", "Emre Özdemir",
];

const VEHICLE_MODELS = [
  { marka: "Mercedes", model: "Sprinter", kisi: 16 },
  { marka: "Fiat", model: "Ducato", kisi: 16 },
  { marka: "Volkswagen", model: "Crafter", kisi: 16 },
  { marka: "Ford", model: "Transit", kisi: 14 },
  { marka: "Mercedes", model: "Vito", kisi: 9 },
  { marka: "Temsa", model: "Prestij", kisi: 27 },
  { marka: "Otokar", model: "Navigo", kisi: 31 },
] as const;

// Fabrika projeleri (hayali). fiyat: tedarikçiye ödenen; marj: fabrika fiyatı farkı
const PROJECTS = [
  {
    ad: "Delta Otomotiv – Gebze OSB",
    aciklama: "3 vardiya personel servisi",
    routes: [
      { ad: "Gebze Merkez – Fabrika (08:00)", bas: "Gebze Merkez", bit: "Gebze OSB", km: 18, fiyat: 950, marj: 0.22 },
      { ad: "Darıca – Fabrika (08:00)", bas: "Darıca", bit: "Gebze OSB", km: 24, fiyat: 1100, marj: 0.2 },
      { ad: "Çayırova – Fabrika (16:00)", bas: "Çayırova", bit: "Gebze OSB", km: 15, fiyat: 900, marj: 0.25 },
      { ad: "Tuzla – Fabrika (00:00)", bas: "Tuzla", bit: "Gebze OSB", km: 31, fiyat: 1300, marj: 0.18 },
    ],
  },
  {
    ad: "Nova Kimya – Dilovası",
    aciklama: "Sabah/akşam servis",
    routes: [
      { ad: "İzmit – Dilovası (07:30)", bas: "İzmit", bit: "Dilovası OSB", km: 42, fiyat: 1450, marj: 0.17 },
      { ad: "Körfez – Dilovası (07:30)", bas: "Körfez", bit: "Dilovası OSB", km: 28, fiyat: 1150, marj: 0.2 },
      { ad: "Gebze – Dilovası (15:30)", bas: "Gebze", bit: "Dilovası OSB", km: 14, fiyat: 850, marj: 0.24 },
    ],
  },
  {
    ad: "Atlas Lastik – Kartepe",
    aciklama: "Vardiyalı üretim servisi",
    routes: [
      { ad: "İzmit Merkez – Kartepe (07:00)", bas: "İzmit Merkez", bit: "Kartepe", km: 19, fiyat: 980, marj: 0.21 },
      { ad: "Başiskele – Kartepe (07:00)", bas: "Başiskele", bit: "Kartepe", km: 16, fiyat: 920, marj: 0.23 },
      { ad: "Sapanca – Kartepe (15:00)", bas: "Sapanca", bit: "Kartepe", km: 22, fiyat: 1050, marj: 0.2 },
    ],
  },
  {
    ad: "Mavi Gıda – İzmit",
    aciklama: "Tek vardiya",
    routes: [
      { ad: "Derince – Fabrika (08:30)", bas: "Derince", bit: "İzmit Sanayi", km: 12, fiyat: 780, marj: 0.26 },
      { ad: "Gölcük – Fabrika (08:30)", bas: "Gölcük", bit: "İzmit Sanayi", km: 21, fiyat: 960, marj: 0.22 },
    ],
  },
] as const;

const EXTRA_WORK_TEXTS = [
  "Cumartesi ek mesai servisi",
  "Gece vardiyası ek sefer",
  "Fuar personel transferi",
  "Havalimanı misafir transferi",
  "Bayram öncesi ek sefer",
  "Eğitim günü personel taşıma",
];

async function main() {
  await guard();
  await resetDemo();

  const password = process.env.DEMO_PASSWORD || `Demo${randomBytes(4).toString("hex")}26`;
  const hashed = await bcrypt.hash(password, 10);
  const now = new Date();
  const today = utcDay(now.getFullYear(), now.getMonth() + 1, now.getDate());

  await prisma.organization.create({
    data: { id: DEMO_ORG_ID, name: FIRMA_ADI, slug: DEMO_SLUG },
  });
  const org = { organizationId: DEMO_ORG_ID };

  const admin = await prisma.user.upsert({
    where: { email: ADMIN_EMAIL },
    update: { password: hashed, role: "ADMIN", emailVerified: true, ...org, failedLoginAttempts: 0, lockedUntil: null },
    create: { email: ADMIN_EMAIL, password: hashed, name: YONETICI_AD, role: "ADMIN", emailVerified: true, ...org },
  });
  await prisma.user.upsert({
    where: { email: MANAGER_EMAIL },
    update: { password: hashed, role: "MANAGER", emailVerified: true, ...org, failedLoginAttempts: 0, lockedUntil: null },
    create: { email: MANAGER_EMAIL, password: hashed, name: "Demo Projeci", role: "MANAGER", emailVerified: true, ...org },
  });

  const suppliers = [];
  for (const s of SUPPLIERS) {
    suppliers.push(
      await prisma.supplier.create({
        data: { ...s, email: null, adres: `${s.vergiDairesi} / Kocaeli`, ...org },
      })
    );
  }

  const drivers = [];
  for (let i = 0; i < DRIVER_NAMES.length; i++) {
    const adSoyad = DRIVER_NAMES[i];
    drivers.push(
      await prisma.driver.create({
        data: {
          adSoyad,
          telefon: `0532 000 ${String(20 + i).padStart(2, "0")} ${String(10 + i).padStart(2, "0")}`,
          ehliyetSinifi: i % 5 === 0 ? "D" : "D1",
          ...org,
        },
      })
    );
  }

  // 16 araç: 13 kiralık (tedarikçilere dağıtılmış), 3 özmal. Bazılarının evrakı yakında bitiyor.
  const vehicles: Vehicle[] = [];
  for (let i = 0; i < DRIVER_NAMES.length; i++) {
    const owned = i >= 13;
    const vm = owned ? VEHICLE_MODELS[i === 15 ? 6 : 5] : pick(VEHICLE_MODELS.slice(0, 5));
    const plaka = `41 ${["DMR", "DMS", "DMT", "DMV", "DMY"][i % 5]} ${String(101 + i * 7)}`;
    const soon = (days: number) => addDays(today, days);
    vehicles.push(
      await prisma.vehicle.create({
        data: {
          plaka,
          marka: vm.marka,
          model: vm.model,
          kisiSayisi: vm.kisi,
          ownership: owned ? "OWNED" : "RENTED",
          supplierId: owned ? null : suppliers[i % suppliers.length].id,
          driverId: drivers[i].id,
          muayeneBitis: i === 2 ? soon(9) : i === 7 ? soon(-4) : soon(between(60, 300)),
          sigortaBitis: i === 4 ? soon(18) : soon(between(40, 330)),
          ruhsatBitis: soon(between(200, 700)),
          koltukSigortasiBitis: i === 10 ? soon(25) : soon(between(50, 300)),
          calismaRuhsatiBitis: soon(between(90, 400)),
          ...org,
        },
      })
    );
  }

  // Projeler + güzergahlar + araç atamaları
  type RouteInfo = { id: string; fiyat: number; fabrika: number };
  const assignments: { projectId: string; vehicleId: string; routes: RouteInfo[] }[] = [];
  // Atama sırası: özmal araçlar (13–15) da işte olsun ki kâr analizinde görünsünler; 9–12 boşta
  const assignOrder = [0, 1, 13, 2, 3, 4, 14, 5, 6, 15, 7, 8];
  let vehicleCursor = 0;
  for (const p of PROJECTS) {
    const project = await prisma.project.create({
      data: { ad: p.ad, aciklama: p.aciklama, baslangicTarihi: utcDay(now.getFullYear() - 1, 9, 1), ...org },
    });
    const routes: RouteInfo[] = [];
    for (const r of p.routes) {
      const fabrika = Math.round((r.fiyat * (1 + r.marj)) / 10) * 10;
      const route = await prisma.route.create({
        data: {
          ad: r.ad,
          baslangicNoktasi: r.bas,
          bitisNoktasi: r.bit,
          km: r.km,
          birimFiyat: encryptPrice(r.fiyat),
          fabrikaFiyati: encryptPrice(fabrika),
          kdvOrani: 20,
          projectId: project.id,
        },
      });
      routes.push({ id: route.id, fiyat: r.fiyat, fabrika });
    }
    // Her güzergaha bir araç; her araç tek projede
    for (const route of routes) {
      const vehicle = vehicles[assignOrder[vehicleCursor++ % assignOrder.length]];
      const pv = await prisma.projectVehicle.create({ data: { projectId: project.id, vehicleId: vehicle.id } });
      await prisma.vehicleRoute.create({ data: { projectVehicleId: pv.id, routeId: route.id } });
      assignments.push({ projectId: project.id, vehicleId: vehicle.id, routes: [route] });
    }
  }

  // İşi biten (pasif) bir proje: geçmiş raporlarda görünür, listede gizli
  await prisma.project.create({
    data: {
      ad: "Ege Tekstil – Kandıra (sona erdi)",
      aciklama: "Sözleşme bitti, veriler arşivde",
      aktif: false,
      pasifTarihi: utcDay(now.getFullYear(), Math.max(1, now.getMonth() - 3), 1),
      ...org,
    },
  });

  // Son 3 ay puantaj: Pazartesi–Cumartesi, günde 2 sefer (gidiş/dönüş). Önceki 2 ay kilitli.
  const months: { yil: number; ay: number; locked: boolean }[] = [];
  for (let back = 2; back >= 0; back--) {
    const d = new Date(Date.UTC(now.getFullYear(), now.getMonth() - back, 1));
    months.push({ yil: d.getUTCFullYear(), ay: d.getUTCMonth() + 1, locked: back > 0 });
  }

  // Müşteriye özel (tur modüllü) demoda özmal araçlar cumartesi serviste değil: hafta sonu tura çıkabilsinler
  const cumartesiBos = new Set(ONEK ? vehicles.filter((v) => v.ownership === "OWNED").map((v) => v.id) : []);

  let entryCount = 0;
  for (const m of months) {
    const daysInMonth = new Date(Date.UTC(m.yil, m.ay, 0)).getUTCDate();
    for (const a of assignments) {
      const ts = await prisma.timesheet.create({
        data: {
          yil: m.yil,
          ay: m.ay,
          projectId: a.projectId,
          vehicleId: a.vehicleId,
          ...(m.locked ? { lockedAt: utcDay(m.yil, m.ay, daysInMonth), lockedById: admin.id } : {}),
        },
      });
      const rows = [];
      for (let day = 1; day <= daysInMonth; day++) {
        const tarih = utcDay(m.yil, m.ay, day);
        if (tarih > today) break;
        if (tarih.getUTCDay() === 0) continue; // Pazar yok
        if (tarih.getUTCDay() === 6 && cumartesiBos.has(a.vehicleId)) continue;
        for (const r of a.routes) {
          if (rand() < 0.04) continue; // arada boş gün
          rows.push({
            timesheetId: ts.id,
            routeId: r.id,
            tarih,
            seferSayisi: rand() < 0.06 ? 1 : 2,
            birimFiyatSnapshot: encryptPrice(r.fiyat),
            fabrikaFiyatSnapshot: encryptPrice(r.fabrika),
            kdvOraniSnapshot: 20,
          });
        }
      }
      if (rows.length) await prisma.timesheetEntry.createMany({ data: rows });
      entryCount += rows.length;
    }
  }

  // Ek işler: geçmiş aylar onaylı, bu ay bir kısmı onay bekliyor
  const rentedAssignments = assignments.filter(
    (a) => vehicles.find((v) => v.id === a.vehicleId)?.ownership === "RENTED"
  );
  for (let i = 0; i < 12; i++) {
    const m = months[i % months.length];
    const a = pick(rentedAssignments);
    const vehicle = vehicles.find((v) => v.id === a.vehicleId)!;
    const tarih = utcDay(m.yil, m.ay, Math.min(between(2, 27), m.locked ? 27 : Math.max(1, now.getDate())));
    const fiyat = between(8, 25) * 100;
    // Bu aya düşenler (i = 2, 5, 8, 11) dönüşümlü: yarısı onay bekler
    const approved = m.locked || i % 2 === 0;
    await prisma.extraWork.create({
      data: {
        tarih,
        aciklama: pick(EXTRA_WORK_TEXTS),
        fiyat: encryptPrice(fiyat),
        fabrikaFiyati: encryptPrice(Math.round(fiyat * 1.25)),
        status: approved ? "APPROVED" : "PENDING_APPROVAL",
        ...(approved ? { approvedById: admin.id, approvedAt: tarih } : {}),
        supplierId: vehicle.supplierId!,
        vehicleId: vehicle.id,
        projectId: a.projectId,
      },
    });
  }

  // Hakediş kesintileri (geçen ay): bakım ve avans
  const kesintiAy = months[1];
  const kesintiAraclari = rentedAssignments.slice(0, 2).map((a) => vehicles.find((v) => v.id === a.vehicleId)!);
  await prisma.deduction.createMany({
    data: [
      { yil: kesintiAy.yil, ay: kesintiAy.ay, kategori: "BAKIM", aciklama: "Periyodik bakım – tarafımızca yaptırıldı", tutar: 6500, supplierId: kesintiAraclari[0].supplierId!, vehicleId: kesintiAraclari[0].id, ...org },
      { yil: kesintiAy.yil, ay: kesintiAy.ay, kategori: "AVANS", aciklama: "Ay ortası avans", tutar: 10000, supplierId: kesintiAraclari[1].supplierId!, vehicleId: kesintiAraclari[1].id, ...org },
    ],
  });

  // Özmal araçlar: yakıt ve giderler
  const owned = vehicles.filter((v) => v.ownership === "OWNED");
  for (const v of owned) {
    let km = between(180000, 320000);
    for (const m of months) {
      for (const day of [3, 10, 17, 24]) {
        const tarih = utcDay(m.yil, m.ay, day);
        if (tarih > today) continue;
        const litre = between(70, 140);
        const birim = 46 + rand() * 4;
        km += between(700, 1100);
        await prisma.fuelEntry.create({
          data: {
            tarih,
            yakitTipi: "MOTORIN",
            litre,
            birimFiyat: encryptPrice(Math.round(birim * 100) / 100),
            toplamTutar: Math.round(litre * birim * 100) / 100,
            km,
            istasyon: pick(["OPET", "Shell", "BP", "Petrol Ofisi"]),
            vehicleId: v.id,
            ...org,
          },
        });
      }
    }
    await prisma.vehicleExpense.createMany({
      data: [
        { tarih: utcDay(months[0].yil, months[0].ay, 12), kategori: "BAKIM", altKategori: "Periyodik bakım", tutar: between(14, 22) * 1000, km, saglayici: "Yetkili Servis", vehicleId: v.id, ...org },
        { tarih: utcDay(months[1].yil, months[1].ay, 5), kategori: "LASTIK", altKategori: "Kışlık lastik", tutar: between(30, 45) * 1000, km, saglayici: "Lastik Center", vehicleId: v.id, ...org },
        { tarih: utcDay(months[1].yil, months[1].ay, 20), kategori: "SIGORTA", altKategori: "Trafik sigortası", tutar: between(18, 26) * 1000, vehicleId: v.id, ...org },
      ],
    });
  }

  // Fabrika portalı: ilk projenin fabrika yetkilisi; geçen ayı onaylamış
  const ilkProje = await prisma.project.findFirst({ where: org, orderBy: { createdAt: "asc" }, select: { id: true } });
  if (ilkProje) {
    await prisma.user.upsert({
      where: { email: FACTORY_EMAIL },
      update: { password: hashed, role: "FACTORY", emailVerified: true, ...org, failedLoginAttempts: 0, lockedUntil: null },
      create: { email: FACTORY_EMAIL, password: hashed, name: "Fabrika Yetkilisi", role: "FACTORY", emailVerified: true, ...org },
    });
    const fabrikaUser = await prisma.user.findUniqueOrThrow({ where: { email: FACTORY_EMAIL }, select: { id: true, name: true } });
    await prisma.factoryAccess.create({ data: { userId: fabrikaUser.id, projectId: ilkProje.id } });
    await prisma.factoryApproval.create({
      data: { projectId: ilkProje.id, yil: months[1].yil, ay: months[1].ay, durum: "ONAY", userId: fabrikaUser.id, userName: fabrikaUser.name },
    });
  }

  const turlar = await turVerisiYukle(prisma, DEMO_ORG_ID);

  console.log("Demo verisi hazır:");
  console.log(`  ${SUPPLIERS.length} tedarikçi, ${vehicles.length} araç, ${PROJECTS.length + 1} proje, ${entryCount} puantaj satırı, ${turlar.turSayisi} tur`);
  console.log(`  Giriş: ${ADMIN_EMAIL} (Admin), ${MANAGER_EMAIL} (Projeci), ${FACTORY_EMAIL} (Fabrika portalı)`);
  if (!process.env.DEMO_PASSWORD) console.log(`  Şifre (rastgele üretildi): ${password}`);
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
