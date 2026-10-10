export const dynamic = "force-dynamic";
export const runtime = "nodejs";

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth, getOrgFilter, handleOrgError } from "@/lib/api-auth";
import { decryptPrice } from "@/lib/price-crypto";
import { calculateTimesheetTotals, getDaysInMonth } from "@/lib/utils";
import { buildWorkbook, xlsxResponse, type ExcelColumn } from "@/lib/excel";

const monthNames = [
  "Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran",
  "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık",
];

interface GridRow {
  ad: string;
  birimFiyat: number;
  kdvOrani: number;
  byDay: Map<number, number>;
  sefer: number;
}

// GET - Puantajı Excel olarak indir (kayıttaki snapshot fiyatlarla; PDF raporla tutarlı)
export async function GET(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { session, error } = await requireAuth();
    if (error) return error;

    const timesheet = await prisma.timesheet.findFirst({
      where: { id: params.id, project: { ...getOrgFilter(session!) } },
      include: {
        project: { select: { ad: true } },
        vehicle: { select: { plaka: true, supplier: { select: { firmaAdi: true } } } },
        entries: {
          include: { route: { select: { ad: true } } },
          orderBy: { tarih: "asc" },
        },
      },
    });

    if (!timesheet) {
      return NextResponse.json({ error: "Puantaj bulunamadı" }, { status: 404 });
    }

    // Güzergah + fiyat bazında satırlar (fiyat ay içinde değiştiyse ayrı satır)
    const rows = new Map<string, GridRow>();
    for (const e of timesheet.entries) {
      const birimFiyat = decryptPrice(e.birimFiyatSnapshot) ?? 0;
      const key = `${e.routeId}|${birimFiyat}`;
      let row = rows.get(key);
      if (!row) {
        row = { ad: e.route.ad, birimFiyat, kdvOrani: e.kdvOraniSnapshot, byDay: new Map(), sefer: 0 };
        rows.set(key, row);
      }
      const day = e.tarih.getUTCDate();
      row.byDay.set(day, (row.byDay.get(day) ?? 0) + e.seferSayisi);
      row.sefer += e.seferSayisi;
    }
    const gridRows = Array.from(rows.values()).sort((a, b) => a.ad.localeCompare(b.ad, "tr"));

    const days = Array.from({ length: getDaysInMonth(timesheet.yil, timesheet.ay) }, (_, i) => i + 1);
    const columns: ExcelColumn<GridRow>[] = [
      { header: "Güzergah", value: (r) => r.ad, width: 28 },
      { header: "Birim Fiyat", value: (r) => r.birimFiyat, type: "currency", width: 14 },
      ...days.map<ExcelColumn<GridRow>>((d) => ({
        header: String(d),
        value: (r) => r.byDay.get(d) ?? null,
        type: "number",
        width: 5,
      })),
      { header: "Toplam Sefer", value: (r) => r.sefer, type: "number", width: 13 },
      { header: "Tutar", value: (r) => r.sefer * r.birimFiyat, type: "currency", width: 16 },
    ];

    const totals = calculateTimesheetTotals(
      gridRows.map((r) => ({
        seferSayisi: r.sefer,
        birimFiyatSnapshot: r.birimFiyat,
        kdvOraniSnapshot: r.kdvOrani,
      }))
    );
    const kdvOrani = gridRows[0]?.kdvOrani ?? 20;

    const period = `${monthNames[timesheet.ay - 1]} ${timesheet.yil}`;
    const supplierAd = timesheet.vehicle.supplier?.firmaAdi ?? "Özmal";
    const buffer = await buildWorkbook([
      {
        name: "Puantaj",
        title: `Puantaj - ${period} | ${timesheet.project.ad} | ${timesheet.vehicle.plaka} | ${supplierAd}`,
        columns,
        rows: gridRows,
        footer: [
          { label: "Toplam (Net)", value: totals.toplam },
          { label: `KDV (%${kdvOrani})`, value: totals.kdv },
          { label: "Ara Toplam", value: totals.araToplam },
          { label: "Tevkifat (5/10)", value: -totals.tevkifat },
          { label: "Fatura Tutarı", value: totals.faturaTutari },
        ],
      },
    ]);

    return xlsxResponse(
      buffer,
      `Puantaj_${timesheet.vehicle.plaka}_${timesheet.yil}-${String(timesheet.ay).padStart(2, "0")}.xlsx`
    );
  } catch (error) {
    const orgError = handleOrgError(error);
    if (orgError) return orgError;
    console.error("Timesheet export error:", error);
    return NextResponse.json({ error: "Excel oluşturulamadı" }, { status: 500 });
  }
}
