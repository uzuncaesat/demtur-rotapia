// Fabrika portalı: fabrika kullanıcısının projeleri ve aylık özet (yalnızca FABRİKA fiyatı).
// Tedarikçi fiyatı, tedarikçi adı ve şoför adı bu katmandan hiç dönmez.
import { prisma } from "@/lib/prisma";
import { decryptPrice } from "@/lib/price-crypto";

export async function getFactoryProjectIds(userId: string): Promise<string[]> {
  const rows = await prisma.factoryAccess.findMany({ where: { userId }, select: { projectId: true } });
  return rows.map((r) => r.projectId);
}

export interface FactoryTripInput {
  plaka: string;
  guzergah: string;
  sefer: number;
  fiyat: number | null; // fabrika fiyatı (sefer başı); null = tanımsız
  kdvOrani: number;
}

export interface FactoryExtraInput {
  tarih: string; // ISO
  plaka: string;
  aciklama: string;
  fiyat: number | null;
}

export interface FactoryMonthSummary {
  rows: { plaka: string; guzergah: string; sefer: number; birimFiyat: number | null; toplam: number; kdv: number }[];
  ekIsler: { tarih: string; plaka: string; aciklama: string; tutar: number | null }[];
  sefer: number;
  puantajToplam: number;
  ekIsToplam: number;
  toplam: number;
  kdv: number;
  araToplam: number;
  tevkifat: number;
  fatura: number;
  eksikFiyat: number;
}

/**
 * Fabrika raporuyla aynı hesap: puantajda KDV sefer satırının oranından; ek işte KDV yok;
 * Tevkifat (5/10) = KDV × 0,5; Fatura = Toplam + KDV − Tevkifat. Fiyatı tanımsız kalem tutara girmez.
 */
export function summarizeFactoryMonth(trips: FactoryTripInput[], extras: FactoryExtraInput[]): FactoryMonthSummary {
  const byKey = new Map<string, FactoryMonthSummary["rows"][number]>();
  let eksikFiyat = 0;
  for (const t of trips) {
    if (t.sefer <= 0) continue;
    const key = `${t.plaka}|${t.guzergah}|${t.fiyat ?? "-"}`;
    const row = byKey.get(key) ?? { plaka: t.plaka, guzergah: t.guzergah, sefer: 0, birimFiyat: t.fiyat, toplam: 0, kdv: 0 };
    row.sefer += t.sefer;
    if (t.fiyat == null) eksikFiyat += t.sefer;
    else {
      const tutar = t.sefer * t.fiyat;
      row.toplam += tutar;
      row.kdv += tutar * (t.kdvOrani / 100);
    }
    byKey.set(key, row);
  }
  const rows = Array.from(byKey.values()).sort(
    (a, b) => a.plaka.localeCompare(b.plaka, "tr") || a.guzergah.localeCompare(b.guzergah, "tr")
  );

  const ekIsler = extras.map((e) => {
    if (e.fiyat == null) eksikFiyat += 1;
    return { tarih: e.tarih, plaka: e.plaka, aciklama: e.aciklama, tutar: e.fiyat };
  });

  const puantajToplam = rows.reduce((s, r) => s + r.toplam, 0);
  const kdv = rows.reduce((s, r) => s + r.kdv, 0);
  const ekIsToplam = ekIsler.reduce((s, e) => s + (e.tutar ?? 0), 0);
  const toplam = puantajToplam + ekIsToplam;
  const araToplam = toplam + kdv;
  const tevkifat = kdv * 0.5;

  return {
    rows,
    ekIsler,
    sefer: rows.reduce((s, r) => s + r.sefer, 0),
    puantajToplam,
    ekIsToplam,
    toplam,
    kdv,
    araToplam,
    tevkifat,
    fatura: araToplam - tevkifat,
    eksikFiyat,
  };
}

/** Bir projenin o ayki fabrika özeti (DB'den) */
export async function loadFactoryMonth(projectId: string, yil: number, ay: number): Promise<FactoryMonthSummary> {
  const [timesheets, extraWorks] = await Promise.all([
    prisma.timesheet.findMany({
      where: { projectId, yil, ay },
      select: {
        vehicle: { select: { plaka: true } },
        entries: {
          select: {
            seferSayisi: true,
            fabrikaFiyatSnapshot: true,
            kdvOraniSnapshot: true,
            route: { select: { ad: true, fabrikaFiyati: true } },
          },
        },
      },
    }),
    prisma.extraWork.findMany({
      where: { projectId, status: "APPROVED", tarih: { gte: new Date(yil, ay - 1, 1), lt: new Date(yil, ay, 1) } },
      orderBy: { tarih: "asc" },
      select: { tarih: true, aciklama: true, fabrikaFiyati: true, vehicle: { select: { plaka: true } } },
    }),
  ]);

  const trips: FactoryTripInput[] = timesheets.flatMap((ts) =>
    ts.entries.map((e) => ({
      plaka: ts.vehicle.plaka,
      guzergah: e.route.ad,
      sefer: e.seferSayisi,
      fiyat: decryptPrice(e.fabrikaFiyatSnapshot) ?? decryptPrice(e.route.fabrikaFiyati),
      kdvOrani: e.kdvOraniSnapshot,
    }))
  );
  const extras: FactoryExtraInput[] = extraWorks.map((ew) => ({
    tarih: ew.tarih.toISOString(),
    plaka: ew.vehicle.plaka,
    aciklama: ew.aciklama,
    fiyat: decryptPrice(ew.fabrikaFiyati),
  }));

  return summarizeFactoryMonth(trips, extras);
}
