/**
 * DEMO kurulumu için örnek tur verisi (turlar, araç atamaları, rezervasyonlar, ödemeler, giderler).
 * Kişi ve telefonların hepsi hayalidir.
 *
 * demo-seed.ts sonunda otomatik çalışır. Mevcut demoyu sıfırlamadan yalnızca turları yeniden yüklemek için:
 *   npx tsx --env-file=.env.demo.local prisma/demo-tur-seed.ts --onay
 * Demo organizasyonundaki turları silip baştan oluşturur; başka hiçbir veriye dokunmaz.
 */
import { PrismaClient } from "@prisma/client";
import { encryptPrice } from "../src/lib/price-crypto";

const DEMO_ORG_ID = "demo-org";

let tohum = 20261208;
const rand = () => {
  tohum = (tohum * 1664525 + 1013904223) % 4294967296;
  return tohum / 4294967296;
};
const sec = <T,>(l: readonly T[]) => l[Math.floor(rand() * l.length)];
const arasi = (a: number, b: number) => Math.round(a + rand() * (b - a));

const ADLAR = ["Ayşe", "Fatma", "Zeynep", "Elif", "Emine", "Hatice", "Merve", "Selin", "Esra", "Derya", "Mehmet", "Ahmet", "Mustafa", "Ali", "Hasan", "Burak", "Can", "Emre", "Kerem", "Onur", "Gül", "Seda", "Tuba", "Murat", "Serkan"];
const SOYADLAR = ["Yılmaz", "Kaya", "Demir", "Şahin", "Çelik", "Yıldız", "Aydın", "Öztürk", "Arslan", "Doğan", "Kurt", "Koç", "Özdemir", "Polat", "Erdem", "Aksoy", "Tekin", "Güneş", "Bulut", "Karaca"];
const BINIS = ["İzmit Otogar", "Kocaeli Kongre Merkezi", "Gebze Center önü", "Derince Belediye önü", "Körfez Hereke Meydan"];
const YONTEM = ["NAKIT", "HAVALE", "HAVALE", "KART"] as const;

const gun = (d: Date, ekle: number) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + ekle));
/** Bugünden sonraki (ofset haftalık) cumartesi; ofset negatifse geçmiş cumartesi */
function cumartesi(bugun: Date, ofset: number) {
  const fark = (6 - bugun.getUTCDay() + 7) % 7 || 7;
  return gun(bugun, fark + (ofset > 0 ? (ofset - 1) * 7 : ofset * 7));
}
const kisiAdi = () => `${sec(ADLAR)} ${sec(SOYADLAR)}`;
const telefon = () => `05${arasi(30, 55)} ${arasi(100, 999)} ${arasi(10, 99)} ${arasi(10, 99)}`;

type TurTanimi = {
  ad: string;
  baslangic: Date;
  geceli?: boolean;
  sure: string;
  kalkisSaati: string;
  kontenjan: number;
  fiyat: number;
  durum: "TASLAK" | "SATISTA" | "DOLDU" | "TAMAMLANDI";
  satilan: number;
  aracKapasite: number[]; // atanacak araçların istenen kapasitesi (boşsa araç atanmaz)
  program: { baslik: string; metin: string }[];
  dahil: string[];
  haric: string[];
  giderler: { kategori: string; aciklama: string; tutar: number }[];
};

function turlar(bugun: Date): TurTanimi[] {
  return [
    {
      ad: "Sapanca Gölü ve Maşukiye",
      baslangic: cumartesi(bugun, -2),
      sure: "Günübirlik",
      kalkisSaati: "08:00",
      kontenjan: 27,
      fiyat: 1250,
      durum: "TAMAMLANDI",
      satilan: 25,
      aracKapasite: [27],
      program: [
        { baslik: "08:00", metin: "İzmit Otogar'dan hareket" },
        { baslik: "09:30", metin: "Sapanca Gölü kıyısında serpme kahvaltı" },
        { baslik: "12:00", metin: "Maşukiye şelaleleri ve serbest zaman" },
        { baslik: "18:00", metin: "Dönüş" },
      ],
      dahil: ["Ulaşım", "Kahvaltı", "Rehberlik"],
      haric: ["Öğle yemeği", "Kişisel harcamalar"],
      giderler: [
        { kategori: "YAKIT", aciklama: "Mazot", tutar: 2400 },
        { kategori: "OTOYOL", aciklama: "Otoyol geçişleri", tutar: 520 },
        { kategori: "YEMEK", aciklama: "Kahvaltı (25 kişi)", tutar: 8750 },
        { kategori: "REHBER", aciklama: "Rehber yevmiyesi", tutar: 2500 },
      ],
    },
    {
      ad: "Bursa ve Cumalıkızık",
      baslangic: cumartesi(bugun, -1),
      sure: "Günübirlik",
      kalkisSaati: "07:00",
      kontenjan: 31,
      fiyat: 1450,
      durum: "TAMAMLANDI",
      satilan: 29,
      aracKapasite: [31],
      program: [
        { baslik: "07:00", metin: "Hareket" },
        { baslik: "10:00", metin: "Cumalıkızık köyünde kahvaltı ve gezi" },
        { baslik: "13:00", metin: "Ulu Cami, Koza Han, Kapalı Çarşı" },
        { baslik: "15:00", metin: "İskender öğle yemeği" },
        { baslik: "19:30", metin: "Dönüş" },
      ],
      dahil: ["Ulaşım", "Kahvaltı", "Rehberlik"],
      haric: ["Öğle yemeği", "Müze girişleri"],
      giderler: [
        { kategori: "YAKIT", aciklama: "Mazot", tutar: 4100 },
        { kategori: "OTOYOL", aciklama: "Osmangazi köprüsü ve otoyol", tutar: 1850 },
        { kategori: "YEMEK", aciklama: "Köy kahvaltısı (29 kişi)", tutar: 10150 },
        { kategori: "REHBER", aciklama: "Rehber yevmiyesi", tutar: 3000 },
        { kategori: "SOFOR", aciklama: "Şoför yevmiyesi", tutar: 1500 },
      ],
    },
    {
      ad: "Kartepe Kar Turu",
      baslangic: cumartesi(bugun, 1),
      sure: "Günübirlik",
      kalkisSaati: "08:30",
      kontenjan: 27,
      fiyat: 950,
      durum: "DOLDU",
      satilan: 27,
      aracKapasite: [27],
      program: [
        { baslik: "08:30", metin: "Hareket" },
        { baslik: "09:30", metin: "Kartepe kayak merkezi, kızak ve kar keyfi" },
        { baslik: "13:00", metin: "Dağ evinde sıcak çorba molası" },
        { baslik: "17:00", metin: "Dönüş" },
      ],
      dahil: ["Ulaşım", "Rehberlik"],
      haric: ["Teleferik", "Kayak ekipmanı kiralama", "Yemekler"],
      giderler: [{ kategori: "REHBER", aciklama: "Rehber yevmiyesi (ön ödeme)", tutar: 1000 }],
    },
    {
      ad: "Safranbolu ve Amasra",
      baslangic: cumartesi(bugun, 2),
      geceli: true,
      sure: "1 Gece 2 Gün",
      kalkisSaati: "06:30",
      kontenjan: 46,
      fiyat: 3900,
      durum: "SATISTA",
      satilan: 38,
      aracKapasite: [31, 16],
      program: [
        { baslik: "1. gün", metin: "Safranbolu çarşısı, Kaymakamlar Evi, Hıdırlık Tepesi. Konak otelde konaklama." },
        { baslik: "2. gün", metin: "Bartın üzerinden Amasra, tekne turu ve balık. Akşam dönüş." },
      ],
      dahil: ["Ulaşım", "1 gece konak otel (oda kahvaltı)", "Rehberlik"],
      haric: ["Öğle ve akşam yemekleri", "Tekne turu", "Müze girişleri"],
      giderler: [{ kategori: "OTEL", aciklama: "Konak otel kaporası", tutar: 15000 }],
    },
    {
      ad: "Şile ve Ağva",
      baslangic: cumartesi(bugun, 5),
      sure: "Günübirlik",
      kalkisSaati: "08:00",
      kontenjan: 27,
      fiyat: 1350,
      durum: "TASLAK",
      satilan: 0,
      aracKapasite: [],
      program: [
        { baslik: "08:00", metin: "Hareket" },
        { baslik: "10:30", metin: "Şile Feneri ve kalesi" },
        { baslik: "13:00", metin: "Ağva'da Göksu deresi kıyısında serbest zaman" },
        { baslik: "18:30", metin: "Dönüş" },
      ],
      dahil: ["Ulaşım", "Rehberlik"],
      haric: ["Yemekler", "Kano / tekne"],
      giderler: [],
    },
  ];
}

export async function turVerisiYukle(prisma: PrismaClient, organizationId: string) {
  await prisma.tour.deleteMany({ where: { organizationId } });

  const now = new Date();
  const bugun = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
  const admin = await prisma.user.findFirst({ where: { organizationId, role: "ADMIN" }, select: { id: true } });
  const araclar = await prisma.vehicle.findMany({
    where: { organizationId },
    select: { id: true, kisiSayisi: true, ownership: true, driverId: true },
  });

  let turSayisi = 0;
  let rezSayisi = 0;
  for (const t of turlar(bugun)) {
    const bitis = t.geceli ? gun(t.baslangic, 1) : null;
    const tur = await prisma.tour.create({
      data: {
        ad: t.ad,
        baslangic: t.baslangic,
        bitis,
        sure: t.sure,
        kalkisYeri: "İzmit Otogar",
        kalkisSaati: t.kalkisSaati,
        kontenjan: t.kontenjan,
        kisiBasiFiyat: t.fiyat,
        durum: t.durum,
        program: t.program,
        dahil: t.dahil,
        haric: t.haric,
        organizationId,
      },
    });
    turSayisi++;

    // Araç ata: istenen kapasiteye en yakın, henüz kullanılmamış araç (farklı turlar farklı tarihlerde, çakışma yok)
    const kullanilan = new Set<string>();
    const atamalar: string[] = [];
    for (const kapasite of t.aracKapasite) {
      const aday = araclar
        .filter((a) => !kullanilan.has(a.id))
        .sort((a, b) => Math.abs((a.kisiSayisi ?? 0) - kapasite) - Math.abs((b.kisiSayisi ?? 0) - kapasite))[0];
      if (!aday) continue;
      kullanilan.add(aday.id);
      const kira = aday.ownership === "RENTED" ? Math.round(((aday.kisiSayisi ?? 16) >= 27 ? 9000 : 6000) * (t.geceli ? 1.8 : 1)) : null;
      const tv = await prisma.tourVehicle.create({
        data: { tourId: tur.id, vehicleId: aday.id, driverId: aday.driverId, kiraBedeli: kira != null ? encryptPrice(kira) : null },
      });
      atamalar.push(tv.id);
    }

    // Rezervasyonlar
    const gecmis = t.baslangic < bugun;
    let kalan = t.satilan;
    let sira = 0;
    while (kalan > 0) {
      const kisi = Math.min(kalan, sec([1, 2, 2, 2, 3, 4]));
      kalan -= kisi;
      sira++;
      const iletisim = kisiAdi();
      const soyad = iletisim.split(" ")[1];
      const tutar = kisi >= 4 ? Math.round(kisi * t.fiyat * 0.9) : kisi * t.fiyat;
      const eksikIsim = !gecmis && rand() < 0.2;
      const yolcular = [iletisim, ...Array.from({ length: kisi - 1 }, () => `${sec(ADLAR)} ${soyad}`)].slice(0, eksikIsim ? Math.max(1, kisi - 1) : kisi);
      const aracId = atamalar.length > 1 ? atamalar[sira % 3 === 0 ? 1 : 0] : (atamalar[0] ?? null);
      const odemeGunu = gun(t.baslangic, -arasi(2, 20));

      let odemeler: { tip: string; tutar: number; yontem: string; tarih: Date; aciklama?: string }[];
      const zar = rand();
      if (gecmis || zar < 0.5) {
        odemeler = [{ tip: "ODEME", tutar, yontem: sec(YONTEM), tarih: odemeGunu }];
      } else if (zar < 0.8) {
        const kapora = Math.round((tutar * 0.3) / 50) * 50;
        odemeler = [{ tip: "ODEME", tutar: kapora, yontem: sec(YONTEM), tarih: odemeGunu, aciklama: "Kapora" }];
      } else {
        odemeler = [];
      }

      await prisma.tourReservation.create({
        data: {
          tourId: tur.id,
          tourVehicleId: aracId,
          iletisimAd: iletisim,
          telefon: telefon(),
          kisiSayisi: kisi,
          tutar,
          kalkisNoktasi: sec(BINIS),
          passengers: { create: yolcular.map((adSoyad, i) => ({ adSoyad, sira: i })) },
          payments: { create: odemeler.map((o) => ({ ...o, createdById: admin?.id ?? null })) },
        },
      });
      rezSayisi++;
    }

    // Her satıştaki turda bir iptal: geçmişte iade edilmiş, ileride iade bekliyor
    if (t.satilan > 0) {
      const kisi = 2;
      const tutar = kisi * t.fiyat;
      const kapora = Math.round((tutar * 0.3) / 50) * 50;
      const tarih = gun(t.baslangic, -10);
      await prisma.tourReservation.create({
        data: {
          tourId: tur.id,
          iletisimAd: kisiAdi(),
          telefon: telefon(),
          kisiSayisi: kisi,
          tutar,
          durum: "IPTAL",
          notlar: "Rahatsızlık nedeniyle iptal",
          payments: {
            create: [
              { tip: "ODEME", tutar: kapora, yontem: "HAVALE", tarih, aciklama: "Kapora", createdById: admin?.id ?? null },
              ...(gecmis ? [{ tip: "IADE", tutar: kapora, yontem: "HAVALE", tarih: gun(tarih, 3), aciklama: "Kapora iadesi", createdById: admin?.id ?? null }] : []),
            ],
          },
        },
      });
      rezSayisi++;
    }

    if (t.giderler.length) {
      await prisma.tourExpense.createMany({
        data: t.giderler.map((g) => ({ ...g, tarih: gecmis ? t.baslangic : gun(bugun, -1), tourId: tur.id })),
      });
    }
  }
  return { turSayisi, rezSayisi };
}

// Tek başına çalıştırma: yalnızca demo organizasyonunun turlarını yeniden yükler
async function tekBasina() {
  const prisma = new PrismaClient();
  try {
    if (!process.argv.includes("--onay")) {
      throw new Error('Demo turlarını silip yeniden oluşturur. Onaylıyorsanız "--onay" ile çalıştırın.');
    }
    const org = await prisma.organization.findUnique({ where: { id: DEMO_ORG_ID }, select: { id: true } });
    const yabanci = await prisma.user.count({ where: { OR: [{ organizationId: null }, { organizationId: { not: DEMO_ORG_ID } }] } });
    if (!org || yabanci > 0) {
      throw new Error("DURDURULDU: Bu veritabanı demo kurulumu gibi görünmüyor (demo organizasyonu yok ya da demo dışı kullanıcı var).");
    }
    const { turSayisi, rezSayisi } = await turVerisiYukle(prisma, DEMO_ORG_ID);
    console.log(`Demo tur verisi hazır: ${turSayisi} tur, ${rezSayisi} rezervasyon.`);
  } finally {
    await prisma.$disconnect();
  }
}

if (process.argv[1]?.replace(/\\/g, "/").endsWith("prisma/demo-tur-seed.ts")) {
  tekBasina().catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  });
}
