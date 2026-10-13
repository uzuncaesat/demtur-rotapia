export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { requireFactoryReportAuth, getOrgId, handleOrgError } from "@/lib/api-auth";
import { type MarginProjectRow, type MarginVehicleRow } from "@/lib/margin";
import { findLatestPeriod, loadMarginReport } from "@/lib/margin-data";
import { buildWorkbook, xlsxResponse } from "@/lib/excel";

// GET - Aylık kâr/marj raporu (sadece ADMIN — fabrika fiyatı içerir)
export async function GET(req: NextRequest) {
  try {
    const { session, error } = await requireFactoryReportAuth();
    if (error) return error;

    const { searchParams } = new URL(req.url);
    const organizationId = getOrgId(session!);
    let yil = parseInt(searchParams.get("yil") ?? "", 10);
    let ay = parseInt(searchParams.get("ay") ?? "", 10);
    // Dönem verilmezse verisi olan en son ay
    if (!searchParams.has("yil") && !searchParams.has("ay")) {
      ({ yil, ay } = await findLatestPeriod(organizationId));
    } else if (!Number.isInteger(yil) || !Number.isInteger(ay) || ay < 1 || ay > 12) {
      return NextResponse.json({ error: "Geçerli yıl ve ay zorunludur" }, { status: 400 });
    }

    const report = await loadMarginReport(organizationId, yil, ay);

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
            { header: "Tedarikçi", value: (r: MarginVehicleRow) => (r.ownership === "OWNED" ? "Özmal" : (r.supplierAd ?? "-") + (r.kendiAraci ? " (kendi aracı)" : "")), width: 30 },
            { header: "Sefer", value: (r: MarginVehicleRow) => r.sefer, type: "number", width: 9 },
            { header: "Gelir", value: (r: MarginVehicleRow) => r.gelir, type: "currency", width: 16 },
            { header: "Tedarikçi Gideri", value: (r: MarginVehicleRow) => r.tedarikciGideri, type: "currency", width: 18 },
            { header: "Yakıt", value: (r: MarginVehicleRow) => r.yakit, type: "currency", width: 14 },
            { header: "Masraf", value: (r: MarginVehicleRow) => r.masraf, type: "currency", width: 14 },
            { header: "Sabit Gider", value: (r: MarginVehicleRow) => r.sabit, type: "currency", width: 14 },
            { header: "Kâr", value: (r: MarginVehicleRow) => r.kar, type: "currency", width: 16 },
            { header: "Marj", value: (r: MarginVehicleRow) => r.marj, type: "percent", width: 9 },
            { header: "Taşeron Fiyatıyla", value: (r: MarginVehicleRow) => (r.kendiAraci ? r.icFiyat : null), type: "currency", width: 18 },
            { header: "Taşerona Göre Fark", value: (r: MarginVehicleRow) => r.taseronFarki, type: "currency", width: 18 },
          ],
          rows: report.vehicles,
          footerValueColumn: 9, // "Kâr" sütunu
          footer: [
            { label: "Toplam Gelir", value: report.totals.gelir },
            { label: "Tedarikçi Gideri", value: report.totals.tedarikciGideri },
            { label: "Yakıt + Masraf", value: report.totals.yakit + report.totals.masraf },
            { label: "Sabit Gider", value: report.totals.sabit },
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
