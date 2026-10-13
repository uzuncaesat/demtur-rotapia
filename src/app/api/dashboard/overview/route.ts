export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth, getOrgId, handleOrgError } from "@/lib/api-auth";
import { canViewFactoryPrice } from "@/lib/auth";
import { decryptPrice } from "@/lib/price-crypto";
import { calculateTimesheetTotals } from "@/lib/utils";
import { findLatestPeriod, loadMarginReport } from "@/lib/margin-data";
import { getVehicleDocStatus } from "@/lib/vehicle-docs";

const DAY = 24 * 60 * 60 * 1000;
const RANGES = new Set([7, 30, 90]);
const VEHICLE_DATE_FIELDS = [
  "ruhsatBitis",
  "sigortaBitis",
  "muayeneBitis",
  "koltukSigortasiBitis",
  "calismaRuhsatiBitis",
] as const;

// Puantaj tarihleri UTC gece yarısı olarak saklanır
function utcDay(date: Date) {
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
}

// GET - Ana sayfa (dashboard) verileri.
//   ?days=7|30|90  sefer trendi aralığı (seçilen ayın sonunda / bugün biter)
//   ?yil=&ay=      dönem; verilmezse verisi olan en son ay (bu ay dahil)
export async function GET(req: NextRequest) {
  try {
    const { session, error } = await requireAuth();
    if (error) return error;

    const organizationId = getOrgId(session!);
    const isAdmin = canViewFactoryPrice(session!.user.role);
    const searchParams = new URL(req.url).searchParams;
    const daysParam = Number(searchParams.get("days"));
    const days = RANGES.has(daysParam) ? daysParam : 30;

    const now = new Date();
    const thisYil = now.getFullYear();
    const thisAy = now.getMonth() + 1;

    // Dönem: parametre ya da verisi olan en son ay (gelecek aylar hariç)
    let yil = Number(searchParams.get("yil"));
    let ay = Number(searchParams.get("ay"));
    if (!Number.isInteger(yil) || !Number.isInteger(ay) || ay < 1 || ay > 12) {
      ({ yil, ay } = await findLatestPeriod(organizationId));
    }

    // Trend penceresi seçilen ayın son gününde (ya da bugün) biter
    const monthEnd = Date.UTC(yil, ay, 0);
    const today = Math.min(utcDay(now), monthEnd);
    const currentStart = new Date(today - (days - 1) * DAY);
    const previousStart = new Date(today - (2 * days - 1) * DAY);

    const prev = ay === 1 ? { yil: yil - 1, ay: 12 } : { yil, ay: ay - 1 };
    const in30 = new Date(now.getTime() + 30 * DAY);
    const in7 = new Date(now.getTime() + 7 * DAY);

    // İçinde bulunulan ay henüz bitmediyse önceki ayın yalnızca aynı günlerine kadar kıyasla
    // (ör. 1–11 Ekim ↔ 1–11 Eylül); aksi halde ay başında sefer sayısı hep düşmüş görünür.
    const isCurrentMonth = yil === thisYil && ay === thisAy;
    const prevMonthDays = new Date(Date.UTC(prev.yil, prev.ay, 0)).getUTCDate();
    const compareUntilDay = isCurrentMonth ? Math.min(now.getDate(), prevMonthDays) : null;

    const [trendEntries, monthTimesheets, lastMonthTrips, vehicleCounts, expiringDocs, vehiclesWithDates] =
      await Promise.all([
        prisma.timesheetEntry.findMany({
          where: {
            tarih: { gte: previousStart, lte: new Date(today) },
            timesheet: { project: { organizationId } },
          },
          select: { tarih: true, seferSayisi: true },
        }),
        prisma.timesheet.findMany({
          where: { yil, ay, project: { organizationId } },
          select: {
            id: true,
            lockedAt: true,
            project: { select: { id: true, ad: true } },
            vehicle: {
              select: { plaka: true, ownership: true, supplier: { select: { firmaAdi: true } } },
            },
            entries: { select: { seferSayisi: true, birimFiyatSnapshot: true, kdvOraniSnapshot: true } },
          },
        }),
        prisma.timesheetEntry.aggregate({
          where: {
            timesheet: { yil: prev.yil, ay: prev.ay, project: { organizationId } },
            ...(compareUntilDay ? { tarih: { lte: new Date(Date.UTC(prev.yil, prev.ay - 1, compareUntilDay)) } } : {}),
          },
          _sum: { seferSayisi: true },
        }),
        prisma.vehicle.groupBy({
          by: ["ownership"],
          where: { organizationId },
          _count: { _all: true },
        }),
        prisma.document.findMany({
          where: {
            validTo: { gte: now, lte: in30 },
            OR: [{ vehicle: { organizationId } }, { driver: { organizationId } }],
          },
          select: { validTo: true },
        }),
        prisma.vehicle.findMany({
          where: {
            organizationId,
            // Süresi geçmişler de (geçmiş tarihli alanlar) dahil
            OR: VEHICLE_DATE_FIELDS.map((f) => ({ [f]: { lte: in30 } })),
          },
          select: Object.fromEntries(VEHICLE_DATE_FIELDS.map((f) => [f, true])) as Record<
            (typeof VEHICLE_DATE_FIELDS)[number],
            true
          >,
        }),
      ]);

    // Sefer trendi: bu dönem ve önceki dönem, gün gün hizalı
    const current = new Array<number>(days).fill(0);
    const previous = new Array<number>(days).fill(0);
    for (const e of trendEntries) {
      const offset = Math.round((utcDay(e.tarih) - currentStart.getTime()) / DAY);
      if (offset >= 0 && offset < days) current[offset] += e.seferSayisi;
      else if (offset < 0 && offset >= -days) previous[offset + days] += e.seferSayisi;
    }
    const trend = current.map((value, i) => ({
      date: new Date(currentStart.getTime() + i * DAY).toISOString().slice(0, 10),
      current: value,
      previous: previous[i],
    }));
    const currentTotal = current.reduce((a, b) => a + b, 0);
    const previousTotal = previous.reduce((a, b) => a + b, 0);

    // Bu ayın puantajları
    const timesheets = monthTimesheets
      .map((ts) => {
        const entries = ts.entries.map((e) => ({
          seferSayisi: e.seferSayisi,
          birimFiyatSnapshot: decryptPrice(e.birimFiyatSnapshot) ?? 0,
          kdvOraniSnapshot: e.kdvOraniSnapshot,
        }));
        const totals = calculateTimesheetTotals(entries);
        return {
          id: ts.id,
          projectId: ts.project.id,
          proje: ts.project.ad,
          plaka: ts.vehicle.plaka,
          tedarikci: ts.vehicle.ownership === "OWNED" ? "Özmal" : ts.vehicle.supplier?.firmaAdi ?? "—",
          sefer: entries.reduce((s, e) => s + e.seferSayisi, 0),
          tutar: totals.toplam,
          kilitli: Boolean(ts.lockedAt),
        };
      })
      .sort((a, b) => b.sefer - a.sefer);

    const tripsThisMonth = timesheets.reduce((s, t) => s + t.sefer, 0);
    const tripsLastMonth = lastMonthTrips._sum.seferSayisi ?? 0;

    // Proje dağılımı (bu ay sefer payı)
    const byProject = new Map<string, { ad: string; sefer: number }>();
    for (const t of timesheets) {
      const row = byProject.get(t.projectId) ?? { ad: t.proje, sefer: 0 };
      row.sefer += t.sefer;
      byProject.set(t.projectId, row);
    }
    const projectShare = Array.from(byProject.values())
      .filter((p) => p.sefer > 0)
      .sort((a, b) => b.sefer - a.sefer)
      .slice(0, 5)
      .map((p) => ({ ...p, oran: tripsThisMonth > 0 ? (p.sefer / tripsThisMonth) * 100 : 0 }));

    // Yaklaşan evrak (30 gün; 7 gün içindekiler ayrıca)
    const expiryDates: Date[] = [
      ...expiringDocs.map((d) => d.validTo!),
      ...vehiclesWithDates.flatMap((v) =>
        VEHICLE_DATE_FIELDS.map((f) => v[f]).filter((d): d is Date => Boolean(d && d >= now && d <= in30))
      ),
    ];

    const expiredDocs = vehiclesWithDates.reduce(
      (sum, v) => sum + getVehicleDocStatus(v, now).expiredCount,
      0
    );

    const vehiclesTotal = vehicleCounts.reduce((s, v) => s + v._count._all, 0);
    const ownedVehicles = vehicleCounts.find((v) => v.ownership === "OWNED")?._count._all ?? 0;

    const finance = isAdmin
      ? await (async () => {
          const margin = await loadMarginReport(organizationId, yil, ay);
          const activity = await prisma.auditLog.findMany({
            where: { organizationId },
            orderBy: { createdAt: "desc" },
            take: 6,
            select: { id: true, action: true, entity: true, summary: true, userName: true, createdAt: true },
          });
          return {
            gelir: margin.totals.gelir,
            tedarikciGideri: margin.totals.tedarikciGideri,
            ozmalGider: margin.totals.yakit + margin.totals.masraf + margin.totals.sabit,
            kar: margin.totals.kar,
            marj: margin.totals.marj,
            eksikFabrikaFiyati: margin.totals.eksikFabrikaFiyati,
            activity,
          };
        })()
      : null;

    return NextResponse.json({
      period: { yil, ay },
      stats: {
        tripsThisMonth,
        tripsLastMonth,
        compareUntilDay,
        activeVehicles: new Set(timesheets.filter((t) => t.sefer > 0).map((t) => t.plaka)).size,
        vehiclesTotal,
        ownedVehicles,
        openTimesheets: timesheets.filter((t) => !t.kilitli).length,
        lockedTimesheets: timesheets.filter((t) => t.kilitli).length,
        expiring30: expiryDates.length,
        expiring7: expiryDates.filter((d) => d <= in7).length,
        expiredDocs,
      },
      trend: { days, points: trend, currentTotal, previousTotal },
      projectShare,
      timesheets: timesheets.slice(0, 8),
      finance,
    });
  } catch (error) {
    const orgError = handleOrgError(error);
    if (orgError) return orgError;
    console.error("Dashboard overview error:", error);
    return NextResponse.json({ error: "Gösterge paneli verileri alınamadı" }, { status: 500 });
  }
}
