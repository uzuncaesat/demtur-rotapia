import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import type { Prisma } from "@prisma/client";
import PdfPrinter from "pdfmake";
import { requireAuth, requireFactoryReportAuth, getOrgFilter } from "@/lib/api-auth";
import { getFactoryProjectIds } from "@/lib/factory-portal";
import {
  resolveExtraWorkPrice,
  resolveRouteDisplayPrice,
  resolveTimesheetEntryPrice,
} from "@/lib/price-sanitize";

export const dynamic = "force-dynamic";
import { TDocumentDefinitions, Content, TableCell } from "pdfmake/interfaces";
import path from "path";

type TimesheetWithRelations = Prisma.TimesheetGetPayload<{
  include: {
    project: true;
    vehicle: true;
    entries: { include: { route: true } };
  };
}>;
type ExtraWorkWithRelations = Prisma.ExtraWorkGetPayload<{
  include: { project: true; vehicle: true };
}>;

// Roboto font - supports Turkish characters
const fonts = {
  Roboto: {
    normal: path.join(process.cwd(), "fonts", "Roboto-Regular.ttf"),
    bold: path.join(process.cwd(), "fonts", "Roboto-Bold.ttf"),
    italics: path.join(process.cwd(), "fonts", "Roboto-Italic.ttf"),
    bolditalics: path.join(process.cwd(), "fonts", "Roboto-BoldItalic.ttf"),
  },
};

function formatCurrency(amount: number): string {
  return new Intl.NumberFormat("tr-TR", {
    style: "currency",
    currency: "TRY",
  }).format(amount);
}

function formatDate(date: Date): string {
  return new Intl.DateTimeFormat("tr-TR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(date);
}

export async function GET(req: NextRequest) {
  try {
    // Tedarikçi portalı kendi hakediş raporunu buradan alır (aşağıda kendi supplierId'sine zorlanır).
    // Fabrika portalı yalnızca kendi projelerinin fabrika raporunu alabilir.
    const { session, error: authError } = await requireAuth({ allowSupplier: true, allowFactory: true });
    if (authError) return authError;
    const isFactoryUser = session!.user.role === "FACTORY";

    const { searchParams } = new URL(req.url);
    let supplierId = searchParams.get("supplierId");
    const vehicleIdParam = searchParams.get("vehicleId");
    const yil = searchParams.get("yil");
    const ay = searchParams.get("ay");
    const reportType = searchParams.get("reportType") || "supplier";
    const isFactoryReport = reportType === "factory";
    const isVehicleReport = reportType === "vehicle";

    if (isFactoryUser && !isFactoryReport) {
      return NextResponse.json({ error: "Bu raporu görüntüleme yetkiniz yok" }, { status: 403 });
    }

    // Fabrika / araç raporları — ADMIN (fabrika kullanıcısı aşağıda kendi projeleriyle sınırlanır)
    if ((isFactoryReport || isVehicleReport) && !isFactoryUser) {
      const auth = await requireFactoryReportAuth();
      if (auth.error) return auth.error;
    }

    if (isFactoryReport) {
      if (!yil || !ay) {
        return NextResponse.json(
          { error: "Fabrika raporu için yıl ve ay parametreleri zorunludur" },
          { status: 400 }
        );
      }
      const factoryProjectIdsParam =
        searchParams.get("projectIds") || searchParams.get("projectId");
      if (!factoryProjectIdsParam?.trim()) {
        return NextResponse.json(
          { error: "Fabrika raporu için en az bir proje seçilmelidir" },
          { status: 400 }
        );
      }
    } else if (isVehicleReport) {
      if (!vehicleIdParam || !yil || !ay) {
        return NextResponse.json(
          { error: "Araç raporu için araç, yıl ve ay parametreleri zorunludur" },
          { status: 400 }
        );
      }
      const projectIdsParam = searchParams.get("projectIds");
      if (!projectIdsParam?.trim()) {
        return NextResponse.json(
          { error: "Araç raporu için en az bir proje seçilmelidir" },
          { status: 400 }
        );
      }
    } else {
      // Tedarikçi raporu: tedarikçi portalından gelen istekte session'daki supplierId kullanılır
      if (session!.user.role === "SUPPLIER") {
        if (!session!.user.supplierId) {
          return NextResponse.json(
            { error: "Tedarikçi hesabına bağlı firma bulunamadı" },
            { status: 403 }
          );
        }
        supplierId = session!.user.supplierId;
      }
      if (!supplierId || !yil || !ay) {
        return NextResponse.json(
          { error: "Tedarikçi, yıl ve ay parametreleri zorunludur" },
          { status: 400 }
        );
      }
      // Tedarikçi sadece kendi raporunu görebilir
      if (session!.user.role === "SUPPLIER" && supplierId !== session!.user.supplierId) {
        return NextResponse.json(
          { error: "Bu raporu görüntüleme yetkiniz yok" },
          { status: 403 }
        );
      }
    }

    let timesheets: TimesheetWithRelations[];
    let extraWorks: ExtraWorkWithRelations[];
    let reportEntity: { ad: string; vergiNo?: string | null; vergiDairesi?: string | null };
    /** Araç raporu için seçilen aracın plakası (puantajsız uyarı satırı) */
    let vehicleReportPlaka: string | null = null;
    let factoryProjectIds: string[] = [];

    // Araç raporunda fiyat seçimi: tedarikci (varsayılan) | fabrika | ikisi
    const fiyatTipiParam = searchParams.get("fiyatTipi");
    const vehicleFiyatTipi: "tedarikci" | "fabrika" | "ikisi" =
      fiyatTipiParam === "fabrika" || fiyatTipiParam === "ikisi" ? fiyatTipiParam : "tedarikci";
    const pricingModes: boolean[] = isFactoryReport
      ? [true]
      : isVehicleReport
        ? vehicleFiyatTipi === "ikisi"
          ? [false, true]
          : [vehicleFiyatTipi === "fabrika"]
        : [false];

    const startDate = new Date(parseInt(yil!, 10), parseInt(ay!, 10) - 1, 1);
    const endDate = new Date(parseInt(yil!, 10), parseInt(ay!, 10), 1);

    if (isFactoryReport) {
      let projectIdsRaw = (searchParams.get("projectIds") || searchParams.get("projectId") || "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      if (isFactoryUser) {
        const own = new Set(await getFactoryProjectIds(session!.user.id));
        projectIdsRaw = projectIdsRaw.filter((id) => own.has(id));
      }

      const allowedProjects = await prisma.project.findMany({
        where: {
          id: { in: projectIdsRaw },
          ...getOrgFilter(session!),
        },
        select: { id: true, ad: true },
        orderBy: { ad: "asc" },
      });

      if (allowedProjects.length === 0) {
        return NextResponse.json(
          { error: "Seçilen projeler bulunamadı veya erişim yok" },
          { status: 400 }
        );
      }

      factoryProjectIds = allowedProjects.map((p) => p.id);
      reportEntity = {
        ad:
          allowedProjects.length === 1
            ? allowedProjects[0].ad
            : allowedProjects.map((p) => p.ad).join(", "),
      };

      timesheets = await prisma.timesheet.findMany({
        where: {
          projectId: { in: factoryProjectIds },
          yil: parseInt(yil!, 10),
          ay: parseInt(ay!, 10),
        },
        include: {
          project: true,
          vehicle: true,
          entries: {
            include: { route: true },
            orderBy: { tarih: "asc" },
          },
        },
      });

      extraWorks = await prisma.extraWork.findMany({
        where: {
          projectId: { in: factoryProjectIds },
          status: "APPROVED",
          tarih: {
            gte: startDate,
            lt: endDate,
          },
        },
        include: {
          project: true,
          vehicle: true,
        },
        orderBy: { tarih: "asc" },
      });
    } else if (isVehicleReport && vehicleIdParam) {
      const vehicle = await prisma.vehicle.findFirst({
        where: { id: vehicleIdParam, ...getOrgFilter(session!) },
        include: { supplier: true },
      });
      if (!vehicle) {
        return NextResponse.json(
          { error: "Araç bulunamadı" },
          { status: 404 }
        );
      }
      vehicleReportPlaka = vehicle.plaka;
      const supplierRel = vehicle.supplier;
      reportEntity = supplierRel
        ? {
            ad: vehicle.plaka,
            vergiNo: supplierRel.vergiNo,
            vergiDairesi: supplierRel.vergiDairesi,
          }
        : { ad: vehicle.plaka };

      const projectIdsRaw = searchParams.get("projectIds")!.split(",").map((s) => s.trim()).filter(Boolean);
      const validAssignments = await prisma.projectVehicle.findMany({
        where: {
          vehicleId: vehicle.id,
          projectId: { in: projectIdsRaw },
          project: { ...getOrgFilter(session!) },
        },
        select: { projectId: true },
      });
      const allowedProjectIds = validAssignments.map((a) => a.projectId);
      if (allowedProjectIds.length === 0) {
        return NextResponse.json(
          { error: "Seçilen projeler bu araca atanmamış veya erişim yok" },
          { status: 400 }
        );
      }

      timesheets = await prisma.timesheet.findMany({
        where: {
          vehicleId: vehicle.id,
          projectId: { in: allowedProjectIds },
          yil: parseInt(yil!, 10),
          ay: parseInt(ay!, 10),
        },
        include: {
          project: true,
          vehicle: true,
          entries: {
            include: { route: true },
            orderBy: { tarih: "asc" },
          },
        },
      });

      extraWorks = await prisma.extraWork.findMany({
        where: {
          vehicleId: vehicle.id,
          projectId: { in: allowedProjectIds },
          status: "APPROVED",
          tarih: {
            gte: startDate,
            lt: endDate,
          },
        },
        include: {
          project: true,
          vehicle: true,
        },
        orderBy: { tarih: "asc" },
      });
    } else if (!isFactoryReport && !isVehicleReport && supplierId) {
      // Tedarikçi raporu
      const supplier = await prisma.supplier.findUnique({
        where: { id: supplierId! },
      });
      if (!supplier) {
        return NextResponse.json(
          { error: "Tedarikçi bulunamadı" },
          { status: 404 }
        );
      }
      reportEntity = {
        ad: supplier.firmaAdi,
        vergiNo: supplier.vergiNo,
        vergiDairesi: supplier.vergiDairesi,
      };

      timesheets = await prisma.timesheet.findMany({
        where: {
          vehicle: { supplierId: supplierId! },
          yil: parseInt(yil!),
          ay: parseInt(ay!),
        },
        include: {
          project: true,
          vehicle: true,
          entries: {
            include: { route: true },
            orderBy: { tarih: "asc" },
          },
        },
      });

      extraWorks = await prisma.extraWork.findMany({
        where: {
          supplierId: supplierId!,
          status: "APPROVED",
          tarih: {
            gte: startDate,
            lt: endDate,
          },
        },
        include: {
          project: true,
          vehicle: true,
        },
        orderBy: { tarih: "asc" },
      });
    } else {
      return NextResponse.json(
        { error: "Geçersiz rapor isteği" },
        { status: 400 }
      );
    }

    // Fiyat tipine göre (tedarikçi / fabrika) puantaj + ek iş hesabı.
    // Araç raporunda "ikisi" seçilirse iki bölüm üretilir.
    const computeSection = (useFactoryPricing: boolean) => {
      let puantajTotal = 0;
      let puantajKdv = 0;
      const summaryRows: TableCell[][] = [];

      timesheets.forEach((ts) => {
        const routeTotals = new Map<string, { sefer: number; tutar: number; kdv: number; birimFiyat: number }>();

        ts.entries.forEach((entry) => {
          const existing = routeTotals.get(entry.routeId) || { sefer: 0, tutar: 0, kdv: 0, birimFiyat: 0 };

          const priceToUse = resolveTimesheetEntryPrice(entry, useFactoryPricing);

          const lineTotal = entry.seferSayisi * priceToUse;
          const lineKdv = lineTotal * (entry.kdvOraniSnapshot / 100);

          routeTotals.set(entry.routeId, {
            sefer: existing.sefer + entry.seferSayisi,
            tutar: existing.tutar + lineTotal,
            kdv: existing.kdv + lineKdv,
            birimFiyat: priceToUse,
          });
        });

        routeTotals.forEach((totals, routeId) => {
          const route = ts.entries.find((e) => e.routeId === routeId)?.route;
          if (!route) return;

          const displayPrice = resolveRouteDisplayPrice(route, useFactoryPricing);

          summaryRows.push([
            ts.vehicle.plaka,
            ts.project.ad,
            route.ad,
            route.km?.toString() || "-",
            totals.sefer.toString(),
            formatCurrency(displayPrice),
            formatCurrency(totals.tutar),
            formatCurrency(totals.kdv),
          ]);

          puantajTotal += totals.tutar;
          puantajKdv += totals.kdv;
        });
      });

      // Fabrika: puantajı açılmamış araçları listele
      for (const pv of unsheetedProjectVehicles) {
        summaryRows.push([
          pv.vehicle.plaka,
          pv.project.ad,
          "Puantaj girilmemiş",
          "-",
          "0",
          formatCurrency(0),
          formatCurrency(0),
          formatCurrency(0),
        ]);
      }
      if (isVehicleReport && vehicleReportPlaka && timesheets.length === 0) {
        summaryRows.push([
          vehicleReportPlaka,
          "-",
          "Puantaj girilmemiş",
          "-",
          "0",
          formatCurrency(0),
          formatCurrency(0),
          formatCurrency(0),
        ]);
      }

      // Ek iş (bu modelde ek işte KDV yok)
      let extraWorkTotal = 0;
      const extraWorkRows: TableCell[][] = extraWorks.map((ew) => {
        const priceToUse = resolveExtraWorkPrice(ew, useFactoryPricing);

        extraWorkTotal += priceToUse;
        return [
          formatDate(new Date(ew.tarih)),
          ew.project.ad,
          ew.vehicle.plaka,
          ew.aciklama,
          formatCurrency(priceToUse),
        ];
      });

      const grandTotal = puantajTotal + extraWorkTotal;
      const grandKdv = puantajKdv;
      const grandAraToplam = grandTotal + grandKdv;
      const grandTevkifat = grandKdv * 0.5;
      const grandFatura = grandAraToplam - grandTevkifat;

      return {
        useFactoryPricing,
        etiket: useFactoryPricing ? "Fabrika Fiyatları" : "Tedarikçi Fiyatları",
        summaryRows,
        extraWorkRows,
        puantajTotal,
        extraWorkTotal,
        grandTotal,
        grandKdv,
        grandAraToplam,
        grandTevkifat,
        grandFatura,
      };
    };

    // Fabrika: puantajı açılmamış araçlar (fiyattan bağımsız)
    let unsheetedProjectVehicles: Prisma.ProjectVehicleGetPayload<{ include: { vehicle: true; project: true } }>[] = [];
    if (isFactoryReport && factoryProjectIds.length > 0) {
      const projectVehicles = await prisma.projectVehicle.findMany({
        where: { projectId: { in: factoryProjectIds } },
        include: { vehicle: true, project: true },
      });
      const timesheetKeys = new Set(
        timesheets.map((ts) => `${ts.projectId}-${ts.vehicleId}`)
      );
      unsheetedProjectVehicles = projectVehicles.filter(
        (pv) => !timesheetKeys.has(`${pv.projectId}-${pv.vehicleId}`)
      );
    }

    const sections = pricingModes.map(computeSection);
    const isDualPricing = sections.length > 1;

    // Hakediş kesintileri: yalnızca tedarikçi fiyatlı bölümlerde; faturayı değil ödemeyi azaltır
    const KESINTI_ETIKET: Record<string, string> = {
      BAKIM: "Bakım / onarım",
      CEZA: "Ceza",
      AVANS: "Avans",
      YAKIT: "Yakıt",
      HASAR: "Hasar",
      DIGER: "Diğer",
    };
    const kesintiler = isFactoryReport
      ? []
      : await prisma.deduction.findMany({
          where: {
            yil: parseInt(yil!, 10),
            ay: parseInt(ay!, 10),
            ...(isVehicleReport ? { vehicleId: vehicleIdParam! } : { supplierId: supplierId! }),
          },
          orderBy: { createdAt: "asc" },
          include: { vehicle: { select: { plaka: true } } },
        });
    const kesintiToplam = kesintiler.reduce((sum, k) => sum + k.tutar, 0);
    const kesintiRows: TableCell[][] = kesintiler.map((k) => [
      KESINTI_ETIKET[k.kategori] ?? k.kategori,
      k.vehicle?.plaka ?? "-",
      k.aciklama,
      formatCurrency(k.tutar),
    ]);
    const kesintiUygula = (useFactoryPricing: boolean) => !useFactoryPricing && kesintiler.length > 0;

    // Generate report number
    let reportNo: string;
    if (isFactoryReport && factoryProjectIds.length > 0) {
      const reportCount = await prisma.timesheet.count({
        where: { projectId: { in: factoryProjectIds }, yil: parseInt(yil!, 10) },
      });
      reportNo = `FAB-${yil}-${String(parseInt(ay!, 10)).padStart(2, "0")}-${String(reportCount + 1).padStart(3, "0")}`;
    } else if (isVehicleReport && vehicleIdParam) {
      const reportCount = await prisma.timesheet.count({
        where: { vehicleId: vehicleIdParam, yil: parseInt(yil!, 10) },
      });
      reportNo = `ARAC-${yil}-${String(parseInt(ay!, 10)).padStart(2, "0")}-${String(reportCount + 1).padStart(3, "0")}`;
    } else {
      const reportCount = await prisma.timesheet.count({
        where: {
          vehicle: { supplierId: supplierId! },
          yil: parseInt(yil!, 10),
        },
      });
      reportNo = `TED-${yil}-${String(reportCount + 1).padStart(3, "0")}`;
    }

    const monthNames = [
      "Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran",
      "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"
    ];

    const previewReportTitle = isFactoryReport
      ? "FABRİKA RAPORU"
      : isVehicleReport
        ? "ARAÇ RAPORU"
        : "TEDARİKÇİ RAPORU";

    const headerAccentColor = isFactoryReport
      ? "#d97706"
      : isVehicleReport
        ? "#0369a1"
        : "#333";

    const reportKind = isFactoryReport
      ? "factory"
      : isVehicleReport
        ? "vehicle"
        : "supplier";

    const toPreviewSection = (sec: (typeof sections)[number]) => ({
      etiket: sec.etiket,
      summaryRows: sec.summaryRows.map((row) => ({
        plaka: row[0],
        proje: row[1],
        guzergah: row[2],
        km: row[3],
        sefer: row[4],
        birimFiyat: row[5],
        toplam: row[6],
        kdv: row[7],
      })),
      extraWorkRows: sec.extraWorkRows.map((row) => ({
        tarih: row[0],
        proje: row[1],
        plaka: row[2],
        aciklama: row[3],
        tutar: row[4],
      })),
      puantajTotal: sec.puantajTotal,
      extraWorkTotal: sec.extraWorkTotal,
      grandTotal: sec.grandTotal,
      grandKdv: sec.grandKdv,
      grandAraToplam: sec.grandAraToplam,
      grandTevkifat: sec.grandTevkifat,
      grandFatura: sec.grandFatura,
      kesintiRows: kesintiUygula(sec.useFactoryPricing)
        ? kesintiRows.map((row) => ({ kategori: row[0], plaka: row[1], aciklama: row[2], tutar: row[3] }))
        : [],
      kesintiToplam: kesintiUygula(sec.useFactoryPricing) ? kesintiToplam : 0,
      odenecek: sec.grandFatura - (kesintiUygula(sec.useFactoryPricing) ? kesintiToplam : 0),
    });

    // Önizleme isteği: JSON döndür, PDF oluşturma
    const preview = searchParams.get("preview") === "1";
    if (preview) {
      return NextResponse.json({
        reportNo,
        reportTitle: previewReportTitle,
        reportKind,
        period: `${monthNames[parseInt(ay!, 10) - 1]} ${yil}`,
        supplier: {
          firmaAdi: reportEntity.ad,
          vergiNo: reportEntity.vergiNo ?? null,
          vergiDairesi: reportEntity.vergiDairesi ?? null,
        },
        isProjectReport: isFactoryReport,
        filteredVehiclePlaka: isVehicleReport ? vehicleReportPlaka : null,
        fiyatTipi: isVehicleReport ? vehicleFiyatTipi : null,
        // İlk bölüm üst seviyede de verilir (tek fiyatlı raporlar için)
        ...toPreviewSection(sections[0]),
        sections: sections.map(toPreviewSection),
      });
    }

    const pdfRaporTipiAciklama =
      reportKind === "factory"
        ? "Fabrika Fiyatları"
        : reportKind === "vehicle"
          ? `Araç Bazlı · ${
              vehicleFiyatTipi === "ikisi"
                ? "Tedarikçi ve Fabrika Fiyatları"
                : vehicleFiyatTipi === "fabrika"
                  ? "Fabrika Fiyatları"
                  : "Tedarikçi Birim Fiyatları"
            }`
          : "Tedarikçi Fiyatları";

    const pdfSagBaslik =
      reportKind === "factory"
        ? "PROJE BİLGİLERİ"
        : reportKind === "vehicle"
          ? "ARAÇ BİLGİLERİ"
          : "TEDARİKÇİ BİLGİLERİ";

    const pdfSagAlanEtiketi =
      reportKind === "factory"
        ? "Proje"
        : reportKind === "vehicle"
          ? "Plaka"
          : "Firma";

    // Build PDF content
    const pdfContent: Content[] = [
      // Header
      {
        text: previewReportTitle,
        style: "header",
        alignment: "center",
        color: headerAccentColor,
      },
      {
        text: `${monthNames[parseInt(ay!, 10) - 1]} ${yil}`,
        style: "subheader",
        alignment: "center",
        margin: [0, 0, 0, 20],
      },

      // Report Info
      {
        columns: [
          {
            width: "*",
            stack: [
              { text: "RAPOR BİLGİLERİ", style: "sectionHeader" },
              { text: `Rapor No: ${reportNo}`, margin: [0, 5, 0, 2] as [number, number, number, number] },
              { text: `Rapor Tarihi: ${formatDate(new Date())}`, margin: [0, 2, 0, 2] as [number, number, number, number] },
              { text: `Dönem: ${monthNames[parseInt(ay!, 10) - 1]} ${yil}`, margin: [0, 2, 0, 2] as [number, number, number, number] },
              { text: `Rapor Tipi: ${pdfRaporTipiAciklama}`, margin: [0, 2, 0, 10] as [number, number, number, number], color: headerAccentColor },
            ],
          },
          {
            width: "*",
            stack: [
              { text: pdfSagBaslik, style: "sectionHeader" },
              { text: `${pdfSagAlanEtiketi}: ${reportEntity.ad}`, margin: [0, 5, 0, 2] as [number, number, number, number] },
              ...(reportKind === "factory"
                ? [
                    {
                      text:
                        factoryProjectIds.length > 1
                          ? "Seçilen projelerdeki tüm araçlar (tüm tedarikçiler dahil)"
                          : "Projedeki tüm araçlar (tüm tedarikçiler dahil)",
                      margin: [0, 0, 0, 10] as [number, number, number, number],
                      fontSize: 9,
                      color: "#64748b",
                    },
                  ]
                : reportKind === "vehicle"
                  ? [
                      {
                        text: "Tüm projelerde bu araca işlenmiş puantaj ve ek işler",
                        margin: [0, 0, 0, 4] as [number, number, number, number],
                        fontSize: 9,
                        color: "#64748b",
                      },
                      ...(reportEntity.vergiNo != null || reportEntity.vergiDairesi != null
                        ? [
                            {
                              text: `Vergi No: ${reportEntity.vergiNo || "-"}`,
                              margin: [0, 4, 0, 2] as [number, number, number, number],
                              fontSize: 9,
                            },
                            {
                              text: `Vergi Dairesi: ${reportEntity.vergiDairesi || "-"}`,
                              margin: [0, 2, 0, 10] as [number, number, number, number],
                              fontSize: 9,
                            },
                          ]
                        : [
                            {
                              text: "",
                              margin: [0, 0, 0, 10] as [number, number, number, number],
                            },
                          ]),
                    ]
                  : (reportEntity.vergiNo != null || reportEntity.vergiDairesi != null
                    ? [
                        { text: `Vergi No: ${reportEntity.vergiNo || "-"}`, margin: [0, 2, 0, 2] as [number, number, number, number] },
                        { text: `Vergi Dairesi: ${reportEntity.vergiDairesi || "-"}`, margin: [0, 2, 0, 10] as [number, number, number, number] },
                      ]
                    : [])),
            ],
          },
        ],
      } as Content,
    ];

    sections.forEach((sec, sectionIndex) => {
      if (isDualPricing) {
        pdfContent.push({
          text: sec.etiket.toLocaleUpperCase("tr-TR"),
          style: "header",
          fontSize: 14,
          color: sec.useFactoryPricing ? "#d97706" : "#0369a1",
          margin: [0, sectionIndex === 0 ? 20 : 0, 0, 0],
          ...(sectionIndex > 0 ? { pageBreak: "before" as const } : {}),
        } as Content);
      }
      pdfContent.push({
        text: "PUANTAJ ÖZETİ",
        style: "sectionHeader",
        margin: [0, 20, 0, 10],
      } as Content);

      // Add summary table or "no data" message
      if (sec.summaryRows.length > 0) {
        pdfContent.push({
          table: {
            headerRows: 1,
            widths: ["auto", "*", "*", "auto", "auto", "auto", "auto", "auto"],
            body: [
              [
                { text: "Plaka", style: "tableHeader" },
                { text: "Proje", style: "tableHeader" },
                { text: "Güzergah", style: "tableHeader" },
                { text: "KM", style: "tableHeader" },
                { text: "Sefer", style: "tableHeader" },
                { text: "Birim Fiyat", style: "tableHeader" },
                { text: "Toplam", style: "tableHeader" },
                { text: "KDV", style: "tableHeader" },
              ],
              ...sec.summaryRows,
            ],
          },
          layout: "lightHorizontalLines",
        } as Content);

        // Puantaj subtotal
        pdfContent.push({
          margin: [0, 10, 0, 0],
          table: {
            widths: ["*", "auto"],
            body: [
              [
                { text: "Puantaj Toplam:", alignment: "right", bold: true },
                { text: formatCurrency(sec.puantajTotal), alignment: "right", bold: true },
              ],
            ],
          },
          layout: "noBorders",
        } as Content);
      } else {
        pdfContent.push({
          text: "Bu dönem için puantaj kaydı bulunmamaktadır.",
          italics: true,
          margin: [0, 10, 0, 10],
        } as Content);
      }

      // Extra Work Section
      pdfContent.push({
        text: "EK İŞ / MESAİ",
        style: "sectionHeader",
        margin: [0, 20, 0, 10],
      } as Content);

      if (sec.extraWorkRows.length > 0) {
        pdfContent.push({
          table: {
            headerRows: 1,
            widths: ["auto", "*", "auto", "*", "auto"],
            body: [
              [
                { text: "Tarih", style: "tableHeader" },
                { text: "Proje", style: "tableHeader" },
                { text: "Plaka", style: "tableHeader" },
                { text: "Açıklama", style: "tableHeader" },
                { text: "Tutar", style: "tableHeader" },
              ],
              ...sec.extraWorkRows,
            ],
          },
          layout: "lightHorizontalLines",
        } as Content);

        // Extra work subtotal
        pdfContent.push({
          margin: [0, 10, 0, 0],
          table: {
            widths: ["*", "auto"],
            body: [
              [
                { text: "Ek İş Toplam:", alignment: "right", bold: true },
                { text: formatCurrency(sec.extraWorkTotal), alignment: "right", bold: true },
              ],
            ],
          },
          layout: "noBorders",
        } as Content);
      } else {
        pdfContent.push({
          text: "Bu dönem için ek iş kaydı bulunmamaktadır.",
          italics: true,
          margin: [0, 10, 0, 10],
        } as Content);
      }

      // Grand Totals
      pdfContent.push({
        text: "GENEL HESAPLAMA",
        style: "sectionHeader",
        margin: [0, 30, 0, 10],
      } as Content);

      pdfContent.push({
        margin: [0, 0, 0, 0],
        table: {
          widths: ["*", "auto"],
          body: [
            [
              { text: "Puantaj Toplam", alignment: "right" },
              { text: formatCurrency(sec.puantajTotal), alignment: "right" },
            ],
            [
              { text: "Ek İş Toplam", alignment: "right" },
              { text: formatCurrency(sec.extraWorkTotal), alignment: "right" },
            ],
            [
              { text: "Toplam (Net)", alignment: "right", bold: true },
              { text: formatCurrency(sec.grandTotal), alignment: "right", bold: true },
            ],
            [
              { text: "KDV (%20)", alignment: "right" },
              { text: formatCurrency(sec.grandKdv), alignment: "right" },
            ],
            [
              { text: "Ara Toplam", alignment: "right" },
              { text: formatCurrency(sec.grandAraToplam), alignment: "right" },
            ],
            [
              { text: "Tevkifat (5/10)", alignment: "right" },
              { text: `-${formatCurrency(sec.grandTevkifat)}`, alignment: "right", color: "red" },
            ],
            [
              { text: "FATURA TUTARI", alignment: "right", bold: true, fontSize: 12 },
              { text: formatCurrency(sec.grandFatura), alignment: "right", bold: true, fontSize: 14 },
            ],
          ],
        },
        layout: "noBorders",
      } as Content);

      if (kesintiUygula(sec.useFactoryPricing)) {
        pdfContent.push({
          text: "HAKEDİŞ KESİNTİLERİ",
          style: "sectionHeader",
          margin: [0, 24, 0, 10],
        } as Content);
        pdfContent.push({
          table: {
            headerRows: 1,
            widths: ["auto", "auto", "*", "auto"],
            body: [
              [
                { text: "Kesinti", style: "tableHeader" },
                { text: "Plaka", style: "tableHeader" },
                { text: "Açıklama", style: "tableHeader" },
                { text: "Tutar", style: "tableHeader" },
              ],
              ...kesintiRows,
            ],
          },
          layout: "lightHorizontalLines",
        } as Content);
        pdfContent.push({
          margin: [0, 10, 0, 0],
          table: {
            widths: ["*", "auto"],
            body: [
              [
                { text: "Fatura Tutarı", alignment: "right" },
                { text: formatCurrency(sec.grandFatura), alignment: "right" },
              ],
              [
                { text: "Kesintiler", alignment: "right" },
                { text: `-${formatCurrency(kesintiToplam)}`, alignment: "right", color: "red" },
              ],
              [
                { text: "ÖDENECEK NET TUTAR", alignment: "right", bold: true, fontSize: 12 },
                { text: formatCurrency(sec.grandFatura - kesintiToplam), alignment: "right", bold: true, fontSize: 14 },
              ],
            ],
          },
          layout: "noBorders",
        } as Content);
        pdfContent.push({
          text: "Kesintiler faturayı değiştirmez; ödemeden düşülür.",
          fontSize: 8,
          color: "#64748b",
          alignment: "right",
          margin: [0, 4, 0, 0],
        } as Content);
      }
    });

    // İki fiyatlı araç raporu: karşılaştırma
    if (isDualPricing) {
      const [ted, fab] = sections;
      pdfContent.push({
        text: "KARŞILAŞTIRMA",
        style: "sectionHeader",
        margin: [0, 30, 0, 10],
      } as Content);
      pdfContent.push({
        table: {
          headerRows: 1,
          widths: ["*", "auto", "auto", "auto"],
          body: [
            [
              { text: "", style: "tableHeader" },
              { text: "Tedarikçi", style: "tableHeader", alignment: "right" },
              { text: "Fabrika", style: "tableHeader", alignment: "right" },
              { text: "Fark", style: "tableHeader", alignment: "right" },
            ],
            ...([
              ["Toplam (Net)", ted.grandTotal, fab.grandTotal],
              ["Fatura Tutarı", ted.grandFatura, fab.grandFatura],
            ] as const).map(([label, t, f]) => [
              { text: label, bold: true },
              { text: formatCurrency(t), alignment: "right" },
              { text: formatCurrency(f), alignment: "right" },
              { text: formatCurrency(f - t), alignment: "right", bold: true, color: f - t < 0 ? "red" : "#15803d" },
            ]),
          ],
        },
        layout: "lightHorizontalLines",
      } as Content);
    }

    // Build PDF document
    const docDefinition: TDocumentDefinitions = {
      content: pdfContent,
      styles: {
        header: {
          fontSize: 18,
          bold: true,
        },
        subheader: {
          fontSize: 14,
          color: "#666",
        },
        sectionHeader: {
          fontSize: 12,
          bold: true,
          color: "#333",
        },
        tableHeader: {
          bold: true,
          fontSize: 10,
          fillColor: "#f3f4f6",
        },
      },
      defaultStyle: {
        font: "Roboto",
        fontSize: 9,
      },
      pageSize: "A4",
      pageOrientation: "landscape",
      pageMargins: [40, 40, 40, 40],
    };

    // Create PDF
    const printer = new PdfPrinter(fonts);
    const pdfDoc = printer.createPdfKitDocument(docDefinition);

    // Collect PDF chunks
    const chunks: Buffer[] = [];
    return new Promise<NextResponse>((resolve, reject) => {
      pdfDoc.on("data", (chunk: Buffer) => chunks.push(chunk));
      pdfDoc.on("end", () => {
        const pdfBuffer = Buffer.concat(chunks);
        resolve(
          new NextResponse(pdfBuffer, {
            headers: {
              "Content-Type": "application/pdf",
              "Content-Disposition": `attachment; filename="${reportNo}.pdf"`,
            },
          })
        );
      });
      pdfDoc.on("error", reject);
      pdfDoc.end();
    });
  } catch (error) {
    console.error("Supplier report error:", error);
    return NextResponse.json(
      { error: "Rapor oluşturulamadı" },
      { status: 500 }
    );
  }
}
