import { prisma } from "@/lib/prisma";
import { decryptPrice } from "@/lib/price-crypto";
import { aylikSabitTutar, calculateMargin, type MarginReport, type Ownership } from "@/lib/margin";

/**
 * Bir organizasyonun aylık kâr/marj raporu için verileri yükler ve hesaplar.
 * Kâr analizi sayfası ve dashboard tarafından ortak kullanılır.
 */
export async function loadMarginReport(organizationId: string, yil: number, ay: number): Promise<MarginReport> {
  const startDate = new Date(yil, ay - 1, 1);
  const endDate = new Date(yil, ay, 1);
  const dateRange = { gte: startDate, lt: endDate };

  const vehicleSelect = {
    id: true,
    plaka: true,
    ownership: true,
    supplier: { select: { firmaAdi: true, kendiFirmamiz: true } },
  } as const;

  const donem = yil * 100 + ay;

  const [timesheets, extraWorks, fuelEntries, expenses, fixedCosts] = await Promise.all([
    prisma.timesheet.findMany({
      where: { yil, ay, project: { organizationId } },
      select: {
        project: { select: { id: true, ad: true } },
        vehicle: { select: vehicleSelect },
        entries: {
          select: {
            seferSayisi: true,
            birimFiyatSnapshot: true,
            fabrikaFiyatSnapshot: true,
            route: { select: { fabrikaFiyati: true } },
          },
        },
      },
    }),
    prisma.extraWork.findMany({
      where: { status: "APPROVED", tarih: dateRange, project: { organizationId } },
      select: {
        fiyat: true,
        fabrikaFiyati: true,
        project: { select: { id: true, ad: true } },
        vehicle: { select: vehicleSelect },
      },
    }),
    prisma.fuelEntry.groupBy({
      by: ["vehicleId"],
      where: { organizationId, tarih: dateRange },
      _sum: { toplamTutar: true },
    }),
    prisma.vehicleExpense.groupBy({
      by: ["vehicleId"],
      where: { organizationId, tarih: dateRange },
      _sum: { tutar: true },
    }),
    // Bu aya düşen sabit giderler
    prisma.fixedCost.findMany({
      where: {
        organizationId,
        baslangicDonem: { lte: donem },
        OR: [{ bitisDonem: null }, { bitisDonem: { gte: donem } }],
      },
      select: { tutar: true, periyot: true, vehicle: { select: vehicleSelect } },
    }),
  ]);

  const vehicleRef = (v: {
    id: string;
    plaka: string;
    ownership: string;
    supplier: { firmaAdi: string; kendiFirmamiz: boolean } | null;
  }) => ({
    vehicleId: v.id,
    plaka: v.plaka,
    ownership: (v.ownership === "OWNED" ? "OWNED" : "RENTED") as Ownership,
    supplierAd: v.supplier?.firmaAdi ?? null,
    kendiAraci: v.ownership === "OWNED" || Boolean(v.supplier?.kendiFirmamiz),
  });

  const trips = timesheets.flatMap((ts) =>
    ts.entries.map((e) => ({
      ...vehicleRef(ts.vehicle),
      projectId: ts.project.id,
      projectAd: ts.project.ad,
      sefer: e.seferSayisi,
      birimFiyat: decryptPrice(e.birimFiyatSnapshot) ?? 0,
      fabrikaFiyati:
        decryptPrice(e.fabrikaFiyatSnapshot) ?? decryptPrice(e.route.fabrikaFiyati),
    }))
  );

  const extraWorkInputs = extraWorks.map((ew) => ({
    ...vehicleRef(ew.vehicle),
    projectId: ew.project.id,
    projectAd: ew.project.ad,
    fiyat: decryptPrice(ew.fiyat) ?? 0,
    fabrikaFiyati: decryptPrice(ew.fabrikaFiyati),
  }));

  // Yakıt/gider girilen araçların bilgileri
  const costVehicleIds = Array.from(
    new Set([...fuelEntries.map((f) => f.vehicleId), ...expenses.map((e) => e.vehicleId)])
  );
  const costVehicles = await prisma.vehicle.findMany({
    where: { id: { in: costVehicleIds }, organizationId },
    select: vehicleSelect,
  });
  const fuelByVehicle = new Map(fuelEntries.map((f) => [f.vehicleId, f._sum.toplamTutar ?? 0]));
  const expenseByVehicle = new Map(expenses.map((e) => [e.vehicleId, e._sum.tutar ?? 0]));

  const vehicleCosts = costVehicles.map((v) => ({
    ...vehicleRef(v),
    yakit: fuelByVehicle.get(v.id) ?? 0,
    masraf: expenseByVehicle.get(v.id) ?? 0,
  }));


  const fixedCostInputs = fixedCosts.map((f) => ({
    aylikTutar: aylikSabitTutar(f.tutar, f.periyot),
    vehicle: f.vehicle ? vehicleRef(f.vehicle) : null,
  }));

  return calculateMargin({ trips, extraWorks: extraWorkInputs, vehicleCosts, fixedCosts: fixedCostInputs });
}

/** Verisi (sefer girişi) olan en son ay; gelecek aylar hariç. Hiç yoksa bu ay. */
export async function findLatestPeriod(organizationId: string): Promise<{ yil: number; ay: number }> {
  const now = new Date();
  const thisYil = now.getFullYear();
  const thisAy = now.getMonth() + 1;
  const latest = await prisma.timesheet.findFirst({
    where: {
      project: { organizationId },
      OR: [{ yil: { lt: thisYil } }, { yil: thisYil, ay: { lte: thisAy } }],
      entries: { some: {} },
    },
    orderBy: [{ yil: "desc" }, { ay: "desc" }],
    select: { yil: true, ay: true },
  });
  return latest ?? { yil: thisYil, ay: thisAy };
}
