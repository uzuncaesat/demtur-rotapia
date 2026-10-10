export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireFactoryReportAuth, getOrgId, handleOrgError } from "@/lib/api-auth";
import { decryptPrice } from "@/lib/price-crypto";
import { calculateMargin, type MarginProjectRow, type MarginVehicleRow, type Ownership } from "@/lib/margin";
import { buildWorkbook, xlsxResponse } from "@/lib/excel";

// GET - Aylık kâr/marj raporu (sadece ADMIN — fabrika fiyatı içerir)
export async function GET(req: NextRequest) {
  try {
    const { session, error } = await requireFactoryReportAuth();
    if (error) return error;

    const { searchParams } = new URL(req.url);
    const yil = parseInt(searchParams.get("yil") ?? "", 10);
    const ay = parseInt(searchParams.get("ay") ?? "", 10);
    if (!Number.isInteger(yil) || !Number.isInteger(ay) || ay < 1 || ay > 12) {
      return NextResponse.json({ error: "Geçerli yıl ve ay zorunludur" }, { status: 400 });
    }

    const organizationId = getOrgId(session!);
    const startDate = new Date(yil, ay - 1, 1);
    const endDate = new Date(yil, ay, 1);
    const dateRange = { gte: startDate, lt: endDate };

    const vehicleSelect = {
      id: true,
      plaka: true,
      ownership: true,
      supplier: { select: { firmaAdi: true } },
    } as const;

    const [timesheets, extraWorks, fuelEntries, expenses] = await Promise.all([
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
    ]);

    const vehicleRef = (v: {
      id: string;
      plaka: string;
      ownership: string;
      supplier: { firmaAdi: string } | null;
    }) => ({
      vehicleId: v.id,
      plaka: v.plaka,
      ownership: (v.ownership === "OWNED" ? "OWNED" : "RENTED") as Ownership,
      supplierAd: v.supplier?.firmaAdi ?? null,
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

    const report = calculateMargin({ trips, extraWorks: extraWorkInputs, vehicleCosts });

    if (searchParams.get("format") === "xlsx") {
      const period = `${String(ay).padStart(2, "0")}.${yil}`;
      const buffer = await buildWorkbook([
        {
          name: "Proje Bazlı",
          title: `Kâr Analizi (Proje) - ${period} - KDV hariç`,
          columns: [
            { header: "Proje", value: (r: MarginProjectRow) => r.projectAd, width: 32 },
            { header: "Sefer", value: (r: MarginProjectRow) => r.sefer, type: "number", width: 9 },
            { header: "Gelir", value: (r: MarginProjectRow) => r.gelir, type: "currency", width: 16 },
            { header: "Tedarikçi Gideri", value: (r: MarginProjectRow) => r.tedarikciGideri, type: "currency", width: 18 },
            { header: "Kâr", value: (r: MarginProjectRow) => r.kar, type: "currency", width: 16 },
            { header: "Marj", value: (r: MarginProjectRow) => r.marj, type: "percent", width: 9 },
            { header: "Eksik Fabrika Fiyatı", value: (r: MarginProjectRow) => r.eksikFabrikaFiyati || null, type: "number", width: 20 },
          ],
          rows: report.projects,
        },
        {
          name: "Araç Bazlı",
          title: `Kâr Analizi (Araç) - ${period} - KDV hariç; yakıt/masraf girildiği gibi`,
          columns: [
            { header: "Araç", value: (r: MarginVehicleRow) => r.plaka, width: 14 },
            { header: "Tedarikçi", value: (r: MarginVehicleRow) => (r.ownership === "OWNED" ? "Özmal" : r.supplierAd ?? "-"), width: 26 },
            { header: "Sefer", value: (r: MarginVehicleRow) => r.sefer, type: "number", width: 9 },
            { header: "Gelir", value: (r: MarginVehicleRow) => r.gelir, type: "currency", width: 16 },
            { header: "Tedarikçi Gideri", value: (r: MarginVehicleRow) => r.tedarikciGideri, type: "currency", width: 18 },
            { header: "Yakıt", value: (r: MarginVehicleRow) => r.yakit, type: "currency", width: 14 },
            { header: "Masraf", value: (r: MarginVehicleRow) => r.masraf, type: "currency", width: 14 },
            { header: "Kâr", value: (r: MarginVehicleRow) => r.kar, type: "currency", width: 16 },
            { header: "Marj", value: (r: MarginVehicleRow) => r.marj, type: "percent", width: 9 },
          ],
          rows: report.vehicles,
          footerValueColumn: 8, // "Kâr" sütunu
          footer: [
            { label: "Toplam Gelir", value: report.totals.gelir },
            { label: "Tedarikçi Gideri", value: report.totals.tedarikciGideri },
            { label: "Yakıt + Masraf", value: report.totals.yakit + report.totals.masraf },
            { label: "Net Kâr", value: report.totals.kar },
          ],
        },
      ]);
      return xlsxResponse(buffer, `Kar_Analizi_${yil}-${String(ay).padStart(2, "0")}.xlsx`);
    }

    return NextResponse.json({ yil, ay, ...report });
  } catch (error) {
    const orgError = handleOrgError(error);
    if (orgError) return orgError;
    console.error("Margin report GET error:", error);
    return NextResponse.json({ error: "Kâr raporu oluşturulamadı" }, { status: 500 });
  }
}
