export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth, getOrgFilter, handleOrgError } from "@/lib/api-auth";
import { notifySupplier } from "@/lib/notifications";
import { logAudit } from "@/lib/audit";

const monthNames = [
  "Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran",
  "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık",
];

// POST - Ayı kapat: seçilen dönemdeki tüm kilitsiz puantajları kilitle  { yil, ay }
export async function POST(req: NextRequest) {
  try {
    const { session, error } = await requireAuth();
    if (error) return error;

    const body = await req.json().catch(() => null);
    const yil = Number(body?.yil);
    const ay = Number(body?.ay);
    if (!Number.isInteger(yil) || !Number.isInteger(ay) || ay < 1 || ay > 12) {
      return NextResponse.json({ error: "Geçerli yıl ve ay zorunludur" }, { status: 400 });
    }

    const toLock = await prisma.timesheet.findMany({
      where: { yil, ay, lockedAt: null, project: { ...getOrgFilter(session!) } },
      select: {
        id: true,
        project: { select: { ad: true } },
        vehicle: { select: { plaka: true, supplierId: true } },
      },
    });

    if (toLock.length === 0) {
      return NextResponse.json({ locked: 0 });
    }

    await prisma.timesheet.updateMany({
      where: { id: { in: toLock.map((t) => t.id) } },
      data: { lockedAt: new Date(), lockedById: session!.user.id },
    });

    for (const t of toLock) {
      await logAudit(session, {
        action: "LOCK",
        entity: "TIMESHEET",
        entityId: t.id,
        summary: `${t.project.ad} / ${t.vehicle.plaka} ${ay}.${yil} puantajı kilitlendi (dönem kapatma)`,
      });
    }

    const supplierIds = Array.from(
      new Set(toLock.map((t) => t.vehicle.supplierId).filter((id): id is string => Boolean(id)))
    );
    for (const supplierId of supplierIds) {
      await notifySupplier(
        supplierId,
        "TIMESHEET_APPROVED",
        "Puantaj kesinleşti",
        `${monthNames[ay - 1]} ${yil} dönemi puantajlarınız kesinleşti.`
      );
    }

    return NextResponse.json({ locked: toLock.length });
  } catch (error) {
    const orgError = handleOrgError(error);
    if (orgError) return orgError;
    console.error("Timesheets lock error:", error);
    return NextResponse.json({ error: "Dönem kapatılamadı" }, { status: 500 });
  }
}
