import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth, getOrgId, handleOrgError } from "@/lib/api-auth";
import { findOrgTimesheet } from "@/lib/org-access";
import { logAudit, summarizeTripChanges } from "@/lib/audit";
import { encryptTimesheetSnapshots } from "@/lib/price-repository";
import { mapTimesheetEntriesForClient, mapTimesheetEntryForClient } from "@/lib/price-sanitize";

// GET - Puantaj girişlerini getir
export async function GET(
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

    const entries = await prisma.timesheetEntry.findMany({
      where: { timesheetId: params.id },
      include: {
        route: true,
      },
      orderBy: [{ tarih: "asc" }, { routeId: "asc" }],
    });

    return NextResponse.json(mapTimesheetEntriesForClient(entries, session));
  } catch (error) {
    const orgError = handleOrgError(error);
    if (orgError) return orgError;
    console.error("Timesheet entries GET error:", error);
    return NextResponse.json(
      { error: "Girişler alınamadı" },
      { status: 500 }
    );
  }
}

// POST - Puantaj girişi ekle veya güncelle
export async function POST(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { session, error: authError } = await requireAuth();
    if (authError) return authError;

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

    const body = await req.json();
    const { tarih, routeId, seferSayisi } = body;

    if (!tarih || !routeId || seferSayisi === undefined) {
      return NextResponse.json(
        { error: "Tarih, güzergah ve sefer sayısı zorunludur" },
        { status: 400 }
      );
    }

    const route = await prisma.route.findFirst({
      where: { id: routeId, projectId: timesheet.projectId },
    });

    if (!route) {
      return NextResponse.json(
        { error: "Güzergah bulunamadı" },
        { status: 404 }
      );
    }

    const tarihDate = new Date(tarih);
    const snapshots = encryptTimesheetSnapshots(route);
    const tripSelect = { routeId: true, tarih: true, seferSayisi: true } as const;
    const beforeTrips = await prisma.timesheetEntry.findMany({ where: { timesheetId: params.id }, select: tripSelect });

    const entry = await prisma.timesheetEntry.upsert({
      where: {
        timesheetId_tarih_routeId: {
          timesheetId: params.id,
          tarih: tarihDate,
          routeId,
        },
      },
      update: {
        seferSayisi: parseInt(seferSayisi),
      },
      create: {
        timesheetId: params.id,
        tarih: tarihDate,
        routeId,
        seferSayisi: parseInt(seferSayisi),
        ...snapshots,
      },
      include: {
        route: true,
      },
    });

    const afterTrips = await prisma.timesheetEntry.findMany({ where: { timesheetId: params.id }, select: tripSelect });
    const tripChange = summarizeTripChanges(beforeTrips, afterTrips, new Map([[route.id, route.ad]]));
    if (tripChange) {
      await logAudit(session, {
        action: "UPDATE",
        entity: "TIMESHEET",
        entityId: timesheet.id,
        summary: `${timesheet.project.ad} / ${timesheet.vehicle.plaka} ${timesheet.ay}.${timesheet.yil} — ${tripChange.summary}`,
        changes: tripChange.changes,
      });
    }

    return NextResponse.json(mapTimesheetEntryForClient(entry, session));
  } catch (error) {
    const orgError = handleOrgError(error);
    if (orgError) return orgError;
    console.error("Timesheet entry POST error:", error);
    return NextResponse.json(
      { error: "Giriş kaydedilemedi" },
      { status: 500 }
    );
  }
}

// PUT - Toplu puantaj girişi güncelle
export async function PUT(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { session, error: authError } = await requireAuth();
    if (authError) return authError;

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

    const body = await req.json();
    const { entries } = body;

    if (!Array.isArray(entries)) {
      return NextResponse.json(
        { error: "Geçersiz veri formatı" },
        { status: 400 }
      );
    }

    const routeIds = Array.from(new Set(entries.map((e: { routeId: string }) => e.routeId)));
    const routes = await prisma.route.findMany({
      where: { id: { in: routeIds as string[] }, projectId: timesheet.projectId },
    });
    const routeMap = new Map(routes.map((r) => [r.id, r]));
    const beforeTrips = await prisma.timesheetEntry.findMany({
      where: { timesheetId: params.id },
      select: { routeId: true, tarih: true, seferSayisi: true, route: { select: { ad: true } } },
    });

    for (const entry of entries) {
      const { tarih, routeId, seferSayisi } = entry;
      const route = routeMap.get(routeId);

      if (!route) continue;

      const tarihDate = new Date(tarih);
      const snapshots = encryptTimesheetSnapshots(route);

      if (seferSayisi === 0) {
        await prisma.timesheetEntry.deleteMany({
          where: {
            timesheetId: params.id,
            tarih: tarihDate,
            routeId,
          },
        });
      } else {
        await prisma.timesheetEntry.upsert({
          where: {
            timesheetId_tarih_routeId: {
              timesheetId: params.id,
              tarih: tarihDate,
              routeId,
            },
          },
          update: {
            seferSayisi: parseInt(seferSayisi),
          },
          create: {
            timesheetId: params.id,
            tarih: tarihDate,
            routeId,
            seferSayisi: parseInt(seferSayisi),
            ...snapshots,
          },
        });
      }
    }

    const updatedEntries = await prisma.timesheetEntry.findMany({
      where: { timesheetId: params.id },
      include: { route: true },
      orderBy: [{ tarih: "asc" }, { routeId: "asc" }],
    });

    const routeNames = new Map<string, string>();
    for (const e of beforeTrips) routeNames.set(e.routeId, e.route.ad);
    for (const e of updatedEntries) routeNames.set(e.routeId, e.route.ad);
    const tripChange = summarizeTripChanges(beforeTrips, updatedEntries, routeNames);
    if (tripChange) {
      await logAudit(session, {
        action: "UPDATE",
        entity: "TIMESHEET",
        entityId: timesheet.id,
        summary: `${timesheet.project.ad} / ${timesheet.vehicle.plaka} ${timesheet.ay}.${timesheet.yil} — ${tripChange.summary}`,
        changes: tripChange.changes,
      });
    }

    return NextResponse.json(mapTimesheetEntriesForClient(updatedEntries, session));
  } catch (error) {
    const orgError = handleOrgError(error);
    if (orgError) return orgError;
    console.error("Timesheet entries PUT error:", error);
    return NextResponse.json(
      { error: "Girişler güncellenemedi" },
      { status: 500 }
    );
  }
}
