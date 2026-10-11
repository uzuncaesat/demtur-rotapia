import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { timesheetSchema } from "@/lib/validations";
import { requireAuth, getOrgFilter, getOrgId, handleOrgError } from "@/lib/api-auth";
import { findOrgProject, findOrgVehicle } from "@/lib/org-access";
import { logAudit } from "@/lib/audit";
import {
  decryptTimesheetEntryPrices,
  mapTimesheetEntriesForClient,
  sanitizeTimesheetEntryForClient,
} from "@/lib/price-sanitize";

// GET - Tüm puantajları listele
export async function GET(req: NextRequest) {
  try {
    const { session, error } = await requireAuth();
    if (error) return error;

    const { searchParams } = new URL(req.url);
    const projectId = searchParams.get("projectId");
    const vehicleId = searchParams.get("vehicleId");
    const yil = searchParams.get("yil");
    const ay = searchParams.get("ay");

    const where: Record<string, unknown> = {};
    if (projectId) where.projectId = projectId;
    if (vehicleId) where.vehicleId = vehicleId;
    if (yil) where.yil = parseInt(yil);
    if (ay) where.ay = parseInt(ay);

    // Multi-tenant org filter through project
    where.project = { ...getOrgFilter(session!) };

    const timesheets = await prisma.timesheet.findMany({
      where,
      orderBy: [{ yil: "desc" }, { ay: "desc" }],
      include: {
        project: {
          select: { id: true, ad: true },
        },
        vehicle: {
          select: {
            id: true,
            plaka: true,
            supplier: { select: { id: true, firmaAdi: true } },
          },
        },
        entries: {
          include: {
            route: { select: { id: true, ad: true } },
          },
        },
      },
    });

    return NextResponse.json(
      timesheets.map((ts) => ({
        ...ts,
        entries: ts.entries.map((e) =>
          sanitizeTimesheetEntryForClient(decryptTimesheetEntryPrices(e), session)
        ),
      }))
    );
  } catch (error) {
    console.error("Timesheets GET error:", error);
    return NextResponse.json(
      { error: "Puantajlar alınamadı" },
      { status: 500 }
    );
  }
}

// POST - Yeni puantaj oluştur veya mevcut olanı getir
export async function POST(req: NextRequest) {
  try {
    const { session, error } = await requireAuth();
    if (error) return error;

    const body = await req.json();
    const validatedData = timesheetSchema.parse(body);

    const orgId = getOrgId(session!);
    const [project, vehicle] = await Promise.all([
      findOrgProject(validatedData.projectId, orgId),
      findOrgVehicle(validatedData.vehicleId, orgId),
    ]);
    if (!project || !vehicle) {
      return NextResponse.json(
        { error: "Proje veya araç bulunamadı" },
        { status: 404 }
      );
    }
    if (!project.aktif) {
      return NextResponse.json(
        { error: "Proje pasif. Yeni kayıt için önce projeyi aktife alın." },
        { status: 409 }
      );
    }

    // Check if timesheet already exists
    let timesheet = await prisma.timesheet.findUnique({
      where: {
        projectId_vehicleId_yil_ay: {
          projectId: validatedData.projectId,
          vehicleId: validatedData.vehicleId,
          yil: validatedData.yil,
          ay: validatedData.ay,
        },
      },
      include: {
        project: true,
        vehicle: {
          include: { supplier: true },
        },
        entries: {
          include: { route: true },
        },
      },
    });

    if (!timesheet) {
      // Create new timesheet
      timesheet = await prisma.timesheet.create({
        data: {
          projectId: validatedData.projectId,
          vehicleId: validatedData.vehicleId,
          yil: validatedData.yil,
          ay: validatedData.ay,
        },
        include: {
          project: true,
          vehicle: {
            include: { supplier: true },
          },
          entries: {
            include: { route: true },
          },
        },
      });

      await logAudit(session, {
        action: "CREATE",
        entity: "TIMESHEET",
        entityId: timesheet.id,
        summary: `${timesheet.project.ad} / ${timesheet.vehicle.plaka} ${timesheet.ay}.${timesheet.yil} puantajı açıldı`,
      });
    }

    return NextResponse.json(
      { ...timesheet, entries: mapTimesheetEntriesForClient(timesheet.entries, session) },
      { status: 201 }
    );
  } catch (error: unknown) {
    const orgError = handleOrgError(error);
    if (orgError) return orgError;
    console.error("Timesheets POST error:", error);
    if (error && typeof error === "object" && "errors" in error) {
      return NextResponse.json(
        { error: "Geçersiz veri", details: (error as { errors: unknown }).errors },
        { status: 400 }
      );
    }
    return NextResponse.json(
      { error: "Puantaj oluşturulamadı" },
      { status: 500 }
    );
  }
}
