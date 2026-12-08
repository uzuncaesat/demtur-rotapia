// Tur modülü: veritabanı okuma, istemciye uygun hale getirme ve araç adayları.
// Araç kira bedeli şifreli saklanır; yalnızca ADMIN görür (fabrika fiyatı kuralı). ADMIN olmayana
// kira bedeli, toplam gider ve kâr gönderilmez (kârdan kira tutarı geri hesaplanamasın).

import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { Prisma } from "@prisma/client";
import type { Session } from "next-auth";
import { prisma } from "@/lib/prisma";
import { handleOrgError } from "@/lib/api-auth";
import { TUR_ENABLED } from "@/lib/features";
import { decryptPrice } from "@/lib/price-crypto";
import { canViewFactoryPriceFromSession } from "@/lib/price-sanitize";
import {
  adayPuani,
  aracUygunluk,
  gunAnahtari,
  gunuTarihe,
  kalanTutar,
  netOdenen,
  puanKarsilastir,
  rezervasyonDurumu,
  seferliAraclar,
  turGunleri,
  turOzet,
  type Uyari,
} from "@/lib/tur";

export class TourError extends Error {
  constructor(
    message: string,
    public status = 400
  ) {
    super(message);
  }
}

/** Modül kapalıysa (NEXT_PUBLIC_FEATURE_TUR) tüm tur uçları 404 */
export function turKapali() {
  return TUR_ENABLED ? null : NextResponse.json({ error: "Bulunamadı" }, { status: 404 });
}

/** Tur uçlarının ortak hata yanıtı */
export function turHataYaniti(error: unknown, etiket: string, mesaj: string) {
  if (error instanceof TourError) return NextResponse.json({ error: error.message }, { status: error.status });
  const orgError = handleOrgError(error);
  if (orgError) return orgError;
  if (error instanceof ZodError) {
    return NextResponse.json({ error: error.errors[0]?.message ?? "Geçersiz veri", details: error.errors }, { status: 400 });
  }
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
    return NextResponse.json({ error: "Kayıt bulunamadı" }, { status: 404 });
  }
  console.error(`${etiket} error:`, error);
  return NextResponse.json({ error: mesaj }, { status: 500 });
}

/** İstanbul saatine göre bugün ("YYYY-AA-GG") */
export function bugunGun() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Istanbul" }).format(new Date());
}

export function kiraCoz(kiraBedeli: string | null) {
  try {
    return decryptPrice(kiraBedeli);
  } catch (e) {
    console.error("Kira bedeli çözülemedi:", e);
    return null;
  }
}

const turInclude = {
  vehicles: {
    orderBy: { createdAt: "asc" },
    include: {
      vehicle: { select: { id: true, plaka: true, kisiSayisi: true, ownership: true, supplier: { select: { firmaAdi: true } } } },
      driver: { select: { id: true, adSoyad: true, telefon: true } },
    },
  },
  reservations: {
    orderBy: { createdAt: "asc" },
    include: {
      passengers: { orderBy: { sira: "asc" } },
      payments: { orderBy: { tarih: "asc" }, include: { createdBy: { select: { name: true } } } },
    },
  },
  expenses: { orderBy: { tarih: "asc" } },
} satisfies Prisma.TourInclude;

type TurKaydi = Prisma.TourGetPayload<{ include: typeof turInclude }>;

/** Detay sayfası ve PDF için turu yükler (org kontrolüyle) */
export async function turYukle(id: string, organizationId: string) {
  return prisma.tour.findFirst({ where: { id, organizationId }, include: turInclude });
}

export function turuIstemciye(t: TurKaydi, session: Session | null) {
  const admin = canViewFactoryPriceFromSession(session);
  const kiralar = t.vehicles.map((v) => kiraCoz(v.kiraBedeli));
  const ozet = turOzet({
    kontenjan: t.kontenjan,
    reservations: t.reservations,
    expenses: t.expenses,
    aracKiralari: kiralar.filter((k): k is number => k != null),
  });
  const giderToplami = t.expenses.reduce((s, g) => s + g.tutar, 0);

  return {
    id: t.id,
    ad: t.ad,
    baslangic: gunAnahtari(t.baslangic),
    bitis: t.bitis ? gunAnahtari(t.bitis) : null,
    sure: t.sure,
    kalkisYeri: t.kalkisYeri,
    kalkisSaati: t.kalkisSaati,
    kontenjan: t.kontenjan,
    kisiBasiFiyat: t.kisiBasiFiyat,
    durum: t.durum,
    program: Array.isArray(t.program) ? (t.program as { baslik: string; metin: string }[]) : [],
    dahil: t.dahil,
    haric: t.haric,
    notlar: t.notlar,
    kiraGorunur: admin,
    vehicles: t.vehicles.map((v, i) => ({
      id: v.id,
      vehicleId: v.vehicleId,
      plaka: v.vehicle.plaka,
      kisiSayisi: v.vehicle.kisiSayisi,
      ownership: v.vehicle.ownership,
      tedarikci: v.vehicle.supplier?.firmaAdi ?? null,
      driverId: v.driverId,
      sofor: v.driver?.adSoyad ?? null,
      soforTelefon: v.driver?.telefon ?? null,
      kiraBedeli: admin ? kiralar[i] : null,
      yolcuSayisi: t.reservations.filter((r) => r.durum !== "IPTAL" && r.tourVehicleId === v.id).reduce((s, r) => s + r.kisiSayisi, 0),
    })),
    reservations: t.reservations.map((r) => ({
      id: r.id,
      iletisimAd: r.iletisimAd,
      telefon: r.telefon,
      kisiSayisi: r.kisiSayisi,
      tutar: r.tutar,
      kalkisNoktasi: r.kalkisNoktasi,
      notlar: r.notlar,
      durum: r.durum,
      tourVehicleId: r.tourVehicleId,
      createdAt: r.createdAt.toISOString(),
      yolcular: r.passengers.map((p) => p.adSoyad),
      odenen: netOdenen(r.payments),
      kalan: kalanTutar(r),
      odemeDurumu: rezervasyonDurumu(r),
      payments: r.payments.map((p) => ({
        id: p.id,
        tip: p.tip,
        tutar: p.tutar,
        yontem: p.yontem,
        tarih: gunAnahtari(p.tarih),
        aciklama: p.aciklama,
        kaydeden: p.createdBy?.name ?? null,
      })),
    })),
    expenses: t.expenses.map((g) => ({ id: g.id, kategori: g.kategori, aciklama: g.aciklama, tutar: g.tutar, tarih: gunAnahtari(g.tarih) })),
    ozet: admin ? ozet : { ...ozet, aracKirasi: null, gider: giderToplami, kar: null },
  };
}

export type TurDetay = ReturnType<typeof turuIstemciye>;

/** Liste görünümü: her tur için özet (admin olmayana kâr yok) */
export async function turListesi(organizationId: string, session: Session | null, filtre: { gecmis: boolean }) {
  const bugun = gunuTarihe(bugunGun());
  const turlar = await prisma.tour.findMany({
    where: {
      organizationId,
      ...(filtre.gecmis
        ? { AND: [{ baslangic: { lt: bugun } }, { OR: [{ bitis: null }, { bitis: { lt: bugun } }] }] }
        : { OR: [{ baslangic: { gte: bugun } }, { bitis: { gte: bugun } }] }),
    },
    orderBy: { baslangic: filtre.gecmis ? "desc" : "asc" },
    take: 200,
    include: turInclude,
  });
  return turlar.map((t) => {
    const d = turuIstemciye(t, session);
    return {
      id: d.id,
      ad: d.ad,
      baslangic: d.baslangic,
      bitis: d.bitis,
      sure: d.sure,
      kalkisYeri: d.kalkisYeri,
      kalkisSaati: d.kalkisSaati,
      kontenjan: d.kontenjan,
      kisiBasiFiyat: d.kisiBasiFiyat,
      durum: d.durum,
      araclar: d.vehicles.map((v) => ({ plaka: v.plaka, sofor: v.sofor })),
      rezervasyonSayisi: d.reservations.filter((r) => r.durum !== "IPTAL").length,
      ozet: d.ozet,
    };
  });
}

/** Tura atanabilecek araçlar ve her birinin uyarıları (en uygun önce) */
export async function aracAdaylari(turId: string, organizationId: string) {
  const tur = await prisma.tour.findFirst({
    where: { id: turId, organizationId },
    select: { id: true, baslangic: true, bitis: true, vehicles: { select: { vehicleId: true } }, reservations: { select: { kisiSayisi: true, durum: true } } },
  });
  if (!tur) throw new TourError("Tur bulunamadı", 404);

  const gunler = turGunleri(tur);
  const bugun = bugunGun();
  const enErken = [gunler[0], gunAnahtari(new Date(gunuTarihe(bugun).getTime() - 29 * 86_400_000))].sort()[0];
  const enGec = [gunler[gunler.length - 1], bugun].sort()[1];

  const [araclar, seferler, digerAtamalar] = await Promise.all([
    prisma.vehicle.findMany({
      where: { organizationId },
      orderBy: { plaka: "asc" },
      select: {
        id: true,
        plaka: true,
        kisiSayisi: true,
        ownership: true,
        muayeneBitis: true,
        sigortaBitis: true,
        koltukSigortasiBitis: true,
        ruhsatBitis: true,
        calismaRuhsatiBitis: true,
        supplier: { select: { firmaAdi: true } },
        driver: { select: { id: true, adSoyad: true, documents: { select: { title: true, validTo: true } } } },
      },
    }),
    prisma.timesheetEntry.findMany({
      where: {
        seferSayisi: { gt: 0 },
        tarih: { gte: gunuTarihe(enErken), lte: new Date(gunuTarihe(enGec).getTime() + 86_399_999) },
        timesheet: { vehicle: { organizationId } },
      },
      select: { tarih: true, seferSayisi: true, timesheet: { select: { vehicleId: true } } },
    }),
    prisma.tourVehicle.findMany({
      where: { tourId: { not: tur.id }, tour: { organizationId, durum: { not: "IPTAL" } } },
      select: { vehicleId: true, tour: { select: { id: true, ad: true, baslangic: true, bitis: true } } },
    }),
  ]);

  const kayitlar = seferler.map((s) => ({ vehicleId: s.timesheet.vehicleId, tarih: s.tarih.toISOString(), seferSayisi: s.seferSayisi }));
  const servisteGunler = new Map<string, string[]>();
  for (const g of gunler) {
    for (const id of Array.from(seferliAraclar(kayitlar, g, bugun))) servisteGunler.set(id, [...(servisteGunler.get(id) ?? []), g]);
  }
  const yolcu = tur.reservations.filter((r) => r.durum !== "IPTAL").reduce((s, r) => s + r.kisiSayisi, 0);
  const atanmis = new Set(tur.vehicles.map((v) => v.vehicleId));
  // Birden çok araç olacaksa her araca düşen yolcu bilinmez; kapasite kontrolü tek araç varsayımıyla
  const gereken = atanmis.size ? 0 : yolcu;

  return araclar
    .filter((a) => !atanmis.has(a.id))
    .map((a) => {
      const uyarilar: Uyari[] = aracUygunluk({
        tur: { id: tur.id, baslangic: tur.baslangic, bitis: tur.bitis },
        arac: a,
        sofor: a.driver ? { adSoyad: a.driver.adSoyad, belgeler: a.driver.documents } : null,
        digerTurlar: digerAtamalar.filter((d) => d.vehicleId === a.id).map((d) => d.tour),
        servisteGunler: servisteGunler.get(a.id) ?? [],
        yolcuSayisi: gereken,
      });
      return {
        vehicleId: a.id,
        plaka: a.plaka,
        kisiSayisi: a.kisiSayisi,
        ownership: a.ownership,
        tedarikci: a.supplier?.firmaAdi ?? null,
        driverId: a.driver?.id ?? null,
        sofor: a.driver?.adSoyad ?? null,
        uyarilar,
        puan: adayPuani(uyarilar, a.ownership, a.kisiSayisi, yolcu),
      };
    })
    .sort((x, y) => puanKarsilastir(x.puan, y.puan));
}

export type AracAdayi = Awaited<ReturnType<typeof aracAdaylari>>[number];

/** Seçilen şoförün belge uyarıları (aracın kendi şoförü yerine başka biri seçildiğinde) */
export async function soforUyarilari(driverId: string | null, organizationId: string, tur: { id: string; baslangic: Date; bitis: Date | null }) {
  let sofor: { adSoyad: string; belgeler: { title: string; validTo: Date | null }[] } | null = null;
  if (driverId) {
    const d = await prisma.driver.findFirst({
      where: { id: driverId, organizationId },
      select: { adSoyad: true, documents: { select: { title: true, validTo: true } } },
    });
    if (!d) throw new TourError("Şoför bulunamadı", 404);
    sofor = { adSoyad: d.adSoyad, belgeler: d.documents };
  }
  return aracUygunluk({ tur, arac: { id: "", kisiSayisi: 0 }, sofor, digerTurlar: [], servisteGunler: [], yolcuSayisi: 0 });
}

/** Turda tek araç kaldıysa aracı belirsiz rezervasyonları ona bağlar */
export async function tekAracaBagla(turId: string) {
  const araclar = await prisma.tourVehicle.findMany({ where: { tourId: turId }, select: { id: true } });
  if (araclar.length !== 1) return;
  await prisma.tourReservation.updateMany({ where: { tourId: turId, tourVehicleId: null }, data: { tourVehicleId: araclar[0].id } });
}

export type TurListeOgesi = Awaited<ReturnType<typeof turListesi>>[number];

/** Rezervasyonu tur ve organizasyon üzerinden doğrulayarak getirir */
export function rezervasyonBul(rid: string, turId: string, organizationId: string) {
  return prisma.tourReservation.findFirst({
    where: { id: rid, tourId: turId, tour: { organizationId } },
    include: {
      payments: { select: { tip: true, tutar: true } },
      tour: { select: { id: true, ad: true, kontenjan: true, durum: true } },
    },
  });
}

/** Kontenjan kontrolü: iptal olmayan rezervasyonlar + yeni kişi sayısı kontenjanı aşamaz */
export async function kontenjanKontrol(turId: string, kontenjan: number, kisiSayisi: number, haricRezervasyonId?: string) {
  const dolu = await prisma.tourReservation.aggregate({
    where: { tourId: turId, durum: { not: "IPTAL" }, ...(haricRezervasyonId ? { id: { not: haricRezervasyonId } } : {}) },
    _sum: { kisiSayisi: true },
  });
  const bos = kontenjan - (dolu._sum.kisiSayisi ?? 0);
  if (kisiSayisi > bos) {
    throw new TourError(bos > 0 ? `Kontenjan yetmiyor: ${bos} boş koltuk var` : "Tur dolu, boş koltuk yok", 409);
  }
}

/** Rezervasyonun araç seçimi: tura ait olmalı; tek araçlı turda boş bırakılırsa o araç */
export async function rezervasyonAraci(turId: string, tourVehicleId: string | null) {
  const araclar = await prisma.tourVehicle.findMany({ where: { tourId: turId }, select: { id: true } });
  if (tourVehicleId) {
    if (!araclar.some((a) => a.id === tourVehicleId)) throw new TourError("Seçilen araç bu tura atanmamış", 400);
    return tourVehicleId;
  }
  return araclar.length === 1 ? araclar[0].id : null;
}
