import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth, getOrgFilter, getOrgId, handleOrgError } from "@/lib/api-auth";
import { findOrgTimesheet } from "@/lib/org-access";
import { notifySupplier } from "@/lib/notifications";
import { logAudit } from "@/lib/audit";
import { mapTimesheetEntriesForClient } from "@/lib/price-sanitize";

// GET - Tek puantaj detayı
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
        project: true,
        lockedBy: { select: { name: true } },
        vehicle: {
          include: {
            supplier: true,
            driver: true,
          },
        },
        entries: {
          include: {
            route: true,
          },
          orderBy: [{ tarih: "asc" }, { routeId: "asc" }],
        },
      },
    });

    if (!timesheet) {
      return NextResponse.json(
        { error: "Puantaj bulunamadı" },
        { status: 404 }
      );
    }

    return NextResponse.json({
      ...timesheet,
      entries: mapTimesheetEntriesForClient(timesheet.entries, session),
    });
  } catch (error) {
    const orgError = handleOrgError(error);
    if (orgError) return orgError;
    console.error("Timesheet GET error:", error);
    return NextResponse.json(
      { error: "Puantaj alınamadı" },
      { status: 500 }
    );
  }
}

// DELETE - Puantaj sil
export async function DELETE(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { session, error } = await requireAuth();
    if (error) return error;

    const timesheet = await findOrgTimesheet(params.id, getOrgId(session!));
    if (!timesheet) {
      return NextResponse.json(
        { error: "Puantaj bulunamadı" },
        { status: 404 }
      );
    }

    if (timesheet.lockedAt) {
      return NextResponse.json(
        { error: "Puantaj kilitli. Değişiklik için önce kilidi açın." },
        { status: 409 }
      );
    }

    await prisma.timesheet.delete({
      where: { id: params.id },
    });

    await logAudit(session, {
      action: "DELETE",
      entity: "TIMESHEET",
      entityId: timesheet.id,
      summary: `${timesheet.project.ad} / ${timesheet.vehicle.plaka} ${timesheet.ay}.${timesheet.yil} puantajı silindi`,
    });

    return NextResponse.json({ success: true });
  } catch (error: unknown) {
    const orgError = handleOrgError(error);
    if (orgError) return orgError;
    console.error("Timesheet DELETE error:", error);
    if (error && typeof error === "object" && "code" in error && (error as { code: string }).code === "P2025") {
      return NextResponse.json(
        { error: "Puantaj bulunamadı" },
        { status: 404 }
      );
    }
    return NextResponse.json(
      { error: "Puantaj silinemedi" },
      { status: 500 }
    );
  }
}

const monthNames = [
  "Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran",
  "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık",
];

// PATCH - Puantajı kilitle / kilidi aç  { locked: boolean }
// Kilitleme: tedarikçi dışındaki tüm roller. Kilidi açma: yalnızca ADMIN.
export async function PATCH(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { session, error } = await requireAuth();
    if (error) return error;

    const body = await req.json().catch(() => null);
    if (typeof body?.locked !== "boolean") {
      return NextResponse.json({ error: "locked (true/false) zorunludur" }, { status: 400 });
    }

    const timesheet = await prisma.timesheet.findFirst({
      where: { id: params.id, project: { ...getOrgFilter(session!) } },
      select: {
        id: true,
        yil: true,
        ay: true,
        lockedAt: true,
        project: { select: { ad: true } },
        vehicle: { select: { plaka: true, supplierId: true } },
      },
    });
    if (!timesheet) {
      return NextResponse.json({ error: "Puantaj bulunamadı" }, { status: 404 });
    }

    if (!body.locked && session!.user.role !== "ADMIN") {
      return NextResponse.json({ error: "Kilidi yalnızca yönetici (ADMIN) açabilir" }, { status: 403 });
    }

    // Zaten istenen durumdaysa değişiklik yapma
    if (Boolean(timesheet.lockedAt) === body.locked) {
      return NextResponse.json({ id: timesheet.id, lockedAt: timesheet.lockedAt });
    }

    const updated = await prisma.timesheet.update({
      where: { id: timesheet.id },
      data: body.locked
        ? { lockedAt: new Date(), lockedById: session!.user.id }
        : { lockedAt: null, lockedById: null },
      select: { id: true, lockedAt: true, lockedBy: { select: { name: true } } },
    });

    await logAudit(session, {
      action: body.locked ? "LOCK" : "UNLOCK",
      entity: "TIMESHEET",
      entityId: timesheet.id,
      summary: `${timesheet.project.ad} / ${timesheet.vehicle.plaka} ${timesheet.ay}.${timesheet.yil} puantajı ${
        body.locked ? "kilitlendi" : "kilidi açıldı"
      }`,
    });

    if (body.locked && timesheet.vehicle.supplierId) {
      await notifySupplier(
        timesheet.vehicle.supplierId,
        "TIMESHEET_APPROVED",
        "Puantaj kesinleşti",
        `${monthNames[timesheet.ay - 1]} ${timesheet.yil} dönemi ${timesheet.project.ad} / ${timesheet.vehicle.plaka} puantajı kesinleşti.`
      );
    }

    return NextResponse.json(updated);
  } catch (error) {
    const orgError = handleOrgError(error);
    if (orgError) return orgError;
    console.error("Timesheet PATCH error:", error);
    return NextResponse.json({ error: "Puantaj güncellenemedi" }, { status: 500 });
  }
}
