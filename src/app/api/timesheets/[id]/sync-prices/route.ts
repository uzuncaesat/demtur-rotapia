export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth, getOrgId, handleOrgError } from "@/lib/api-auth";
import { findOrgTimesheet } from "@/lib/org-access";
import { decryptPrice } from "@/lib/price-crypto";
import { encryptedPriceChange, logAudit, type AuditChanges } from "@/lib/audit";

// POST - Puantajdaki kayıtlı fiyatları güzergahların güncel fiyatına çek (yalnızca kilitsiz puantaj)
export async function POST(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { session, error } = await requireAuth();
    if (error) return error;

    const timesheet = await findOrgTimesheet(params.id, getOrgId(session!));
    if (!timesheet) {
      return NextResponse.json({ error: "Puantaj bulunamadı" }, { status: 404 });
    }
    if (timesheet.lockedAt) {
      return NextResponse.json(
        { error: "Puantaj kilitli. Kilitli puantajlar kilitlendiği fiyatla sabit kalır." },
        { status: 409 }
      );
    }

    const entries = await prisma.timesheetEntry.findMany({
      where: { timesheetId: timesheet.id },
      select: {
        routeId: true,
        seferSayisi: true,
        birimFiyatSnapshot: true,
        fabrikaFiyatSnapshot: true,
        kdvOraniSnapshot: true,
        route: { select: { ad: true, birimFiyat: true, fabrikaFiyati: true, kdvOrani: true } },
      },
    });

    // Güzergah bazında: kayıtlı fiyatlardan herhangi biri güncelden farklı mı?
    const staleRoutes = new Map<string, (typeof entries)[number]["route"] & { eskiFiyat: number | null; sefer: number }>();
    for (const e of entries) {
      const stale =
        decryptPrice(e.birimFiyatSnapshot) !== decryptPrice(e.route.birimFiyat) ||
        decryptPrice(e.fabrikaFiyatSnapshot) !== decryptPrice(e.route.fabrikaFiyati) ||
        e.kdvOraniSnapshot !== e.route.kdvOrani;
      if (!stale) continue;
      const current = staleRoutes.get(e.routeId);
      staleRoutes.set(e.routeId, {
        ...e.route,
        eskiFiyat: current?.eskiFiyat ?? decryptPrice(e.birimFiyatSnapshot),
        sefer: (current?.sefer ?? 0) + e.seferSayisi,
      });
    }

    if (staleRoutes.size === 0) {
      return NextResponse.json({ updated: 0 });
    }

    let updated = 0;
    const changes: AuditChanges = {};
    for (const [routeId, route] of Array.from(staleRoutes.entries())) {
      const result = await prisma.timesheetEntry.updateMany({
        where: { timesheetId: timesheet.id, routeId },
        data: {
          birimFiyatSnapshot: route.birimFiyat,
          fabrikaFiyatSnapshot: route.fabrikaFiyati,
          kdvOraniSnapshot: route.kdvOrani,
        },
      });
      updated += result.count;
      changes[`birimFiyat|${route.ad} (${route.sefer} sefer)`] = encryptedPriceChange(
        route.eskiFiyat,
        decryptPrice(route.birimFiyat)
      );
    }

    await logAudit(session, {
      action: "UPDATE",
      entity: "TIMESHEET",
      entityId: timesheet.id,
      summary: `${timesheet.project.ad} / ${timesheet.vehicle.plaka} ${timesheet.ay}.${timesheet.yil} — kayıtlı fiyatlar güncel güzergah fiyatına çekildi (${updated} giriş)`,
      changes,
    });

    return NextResponse.json({ updated });
  } catch (error) {
    const orgError = handleOrgError(error);
    if (orgError) return orgError;
    console.error("Timesheet sync-prices error:", error);
    return NextResponse.json({ error: "Fiyatlar güncellenemedi" }, { status: 500 });
  }
}
