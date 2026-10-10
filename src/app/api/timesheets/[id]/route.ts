import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth, getOrgFilter, getOrgId, handleOrgError } from "@/lib/api-auth";
import { findOrgTimesheet } from "@/lib/org-access";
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

    await prisma.timesheet.delete({
      where: { id: params.id },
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
