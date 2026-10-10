export const dynamic = "force-dynamic";
export const runtime = "nodejs";

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth, getOrgFilter, handleOrgError } from "@/lib/api-auth";
import { canViewFactoryPrice } from "@/lib/auth";
import { decryptPrice } from "@/lib/price-crypto";
import { calculateTimesheetTotals } from "@/lib/utils";
import { buildWorkbook, xlsxResponse, type ExcelColumn, type ExcelSheet } from "@/lib/excel";

const monthNames = [
  "Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran",
  "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık",
];

interface SummaryRow {
  proje: string;
  plaka: string;
  tedarikci: string;
  sefer: number;
  toplam: number;
  kdv: number;
  tevkifat: number;
  fatura: number;
  fabrikaToplam: number | null;
}

interface ExtraWorkRow {
  tarih: Date;
  proje: string;
  plaka: string;
  tedarikci: string;
  aciklama: string;
  fiyat: number;
  fabrikaFiyati: number | null;
}

// GET - Seçilen ayın tüm puantajlarının özeti + onaylı ek işler (Excel)
export async function GET(req: NextRequest) {
  try {
    const { session, error } = await requireAuth();
    if (error) return error;

    const { searchParams } = new URL(req.url);
    const yil = parseInt(searchParams.get("yil") ?? "", 10);
    const ay = parseInt(searchParams.get("ay") ?? "", 10);
    if (!Number.isInteger(yil) || !Number.isInteger(ay) || ay < 1 || ay > 12) {
      return NextResponse.json({ error: "Geçerli yıl ve ay zorunludur" }, { status: 400 });
    }

    const orgFilter = getOrgFilter(session!);
    const showFactory = canViewFactoryPrice(session!.user.role);

    const [timesheets, extraWorks] = await Promise.all([
      prisma.timesheet.findMany({
        where: { yil, ay, project: { ...orgFilter } },
        include: {
          project: { select: { ad: true } },
          vehicle: { select: { plaka: true, supplier: { select: { firmaAdi: true } } } },
          entries: {
            select: {
              seferSayisi: true,
              birimFiyatSnapshot: true,
              fabrikaFiyatSnapshot: true,
              kdvOraniSnapshot: true,
            },
          },
        },
      }),
      prisma.extraWork.findMany({
        where: {
          status: "APPROVED",
          tarih: { gte: new Date(yil, ay - 1, 1), lt: new Date(yil, ay, 1) },
          project: { ...orgFilter },
        },
        include: {
          project: { select: { ad: true } },
          vehicle: { select: { plaka: true } },
          supplier: { select: { firmaAdi: true } },
        },
        orderBy: { tarih: "asc" },
      }),
    ]);

    const summaryRows: SummaryRow[] = timesheets
      .map((ts) => {
        const entries = ts.entries.map((e) => ({
          seferSayisi: e.seferSayisi,
          birimFiyatSnapshot: decryptPrice(e.birimFiyatSnapshot) ?? 0,
          kdvOraniSnapshot: e.kdvOraniSnapshot,
          fabrika: decryptPrice(e.fabrikaFiyatSnapshot),
        }));
        const totals = calculateTimesheetTotals(entries);
        return {
          proje: ts.project.ad,
          plaka: ts.vehicle.plaka,
          tedarikci: ts.vehicle.supplier?.firmaAdi ?? "Özmal",
          sefer: entries.reduce((s, e) => s + e.seferSayisi, 0),
          toplam: totals.toplam,
          kdv: totals.kdv,
          tevkifat: totals.tevkifat,
          fatura: totals.faturaTutari,
          fabrikaToplam: showFactory
            ? entries.reduce((s, e) => s + e.seferSayisi * (e.fabrika ?? e.birimFiyatSnapshot), 0)
            : null,
        };
      })
      .sort((a, b) => a.proje.localeCompare(b.proje, "tr") || a.plaka.localeCompare(b.plaka, "tr"));

    const summaryColumns: ExcelColumn<SummaryRow>[] = [
      { header: "Proje", value: (r) => r.proje, width: 30 },
      { header: "Araç", value: (r) => r.plaka, width: 14 },
      { header: "Tedarikçi", value: (r) => r.tedarikci, width: 26 },
      { header: "Sefer", value: (r) => r.sefer, type: "number", width: 9 },
      { header: "Toplam (Net)", value: (r) => r.toplam, type: "currency", width: 16 },
      { header: "KDV", value: (r) => r.kdv, type: "currency", width: 14 },
      { header: "Tevkifat", value: (r) => -r.tevkifat, type: "currency", width: 14 },
      { header: "Fatura Tutarı", value: (r) => r.fatura, type: "currency", width: 16 },
    ];
    if (showFactory) {
      summaryColumns.push({ header: "Fabrika Tutarı (Net)", value: (r) => r.fabrikaToplam, type: "currency", width: 20 });
    }

    const sum = (pick: (r: SummaryRow) => number) => summaryRows.reduce((s, r) => s + pick(r), 0);
    const period = `${monthNames[ay - 1]} ${yil}`;

    const ewRows: ExtraWorkRow[] = extraWorks.map((ew) => ({
      tarih: ew.tarih,
      proje: ew.project.ad,
      plaka: ew.vehicle.plaka,
      tedarikci: ew.supplier.firmaAdi,
      aciklama: ew.aciklama,
      fiyat: decryptPrice(ew.fiyat) ?? 0,
      fabrikaFiyati: showFactory ? decryptPrice(ew.fabrikaFiyati) : null,
    }));
    const ewColumns: ExcelColumn<ExtraWorkRow>[] = [
      { header: "Tarih", value: (r) => new Intl.DateTimeFormat("tr-TR").format(r.tarih), width: 12 },
      { header: "Proje", value: (r) => r.proje, width: 30 },
      { header: "Araç", value: (r) => r.plaka, width: 14 },
      { header: "Tedarikçi", value: (r) => r.tedarikci, width: 26 },
      { header: "Açıklama", value: (r) => r.aciklama, width: 40 },
      { header: "Fiyat", value: (r) => r.fiyat, type: "currency", width: 14 },
    ];
    if (showFactory) {
      ewColumns.push({ header: "Fabrika Fiyatı", value: (r) => r.fabrikaFiyati, type: "currency", width: 16 });
    }

    const sheets: ExcelSheet<any>[] = [
      {
        name: "Puantaj Özeti",
        title: `Puantaj Özeti - ${period}`,
        columns: summaryColumns,
        rows: summaryRows,
        footerValueColumn: 8, // "Fatura Tutarı" sütunu
        footer: [
          { label: "Toplam (Net)", value: sum((r) => r.toplam) },
          { label: "KDV", value: sum((r) => r.kdv) },
          { label: "Tevkifat", value: -sum((r) => r.tevkifat) },
          { label: "Fatura Tutarı", value: sum((r) => r.fatura) },
        ],
      },
      {
        name: "Ek İşler",
        title: `Onaylı Ek İşler - ${period}`,
        columns: ewColumns,
        rows: ewRows,
        footerValueColumn: 6, // "Fiyat" sütunu
        footer: [{ label: "Toplam", value: ewRows.reduce((s, r) => s + r.fiyat, 0) }],
      },
    ];

    const buffer = await buildWorkbook(sheets);
    return xlsxResponse(buffer, `Puantaj_Ozeti_${yil}-${String(ay).padStart(2, "0")}.xlsx`);
  } catch (error) {
    const orgError = handleOrgError(error);
    if (orgError) return orgError;
    console.error("Timesheets export error:", error);
    return NextResponse.json({ error: "Excel oluşturulamadı" }, { status: 500 });
  }
}
