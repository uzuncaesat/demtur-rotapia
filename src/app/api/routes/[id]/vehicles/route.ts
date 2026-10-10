import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth, getOrgId, handleOrgError } from "@/lib/api-auth";
import { findOrgProjectVehicle, findOrgRoute } from "@/lib/org-access";
import { mapRouteForClient } from "@/lib/price-sanitize";

// POST - Güzergaha araç ata
export async function POST(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { session, error: authError } = await requireAuth();
    if (authError) return authError;

    const body = await req.json();
    const { projectVehicleId } = body;

    if (!projectVehicleId) {
      return NextResponse.json(
        { error: "ProjectVehicle ID zorunludur" },
        { status: 400 }
      );
    }

    const orgId = getOrgId(session!);
    const [route, projectVehicle] = await Promise.all([
      findOrgRoute(params.id, orgId),
      findOrgProjectVehicle(projectVehicleId, orgId),
    ]);
    if (!route || !projectVehicle || projectVehicle.projectId !== route.projectId) {
      return NextResponse.json(
        { error: "Güzergah veya araç bulunamadı" },
        { status: 404 }
      );
    }

    // Check if already assigned
    const existing = await prisma.vehicleRoute.findUnique({
      where: {
        projectVehicleId_routeId: {
          projectVehicleId,
          routeId: params.id,
        },
      },
    });

    if (existing) {
      return NextResponse.json(
        { error: "Bu araç zaten güzergaha atanmış" },
        { status: 400 }
      );
    }

    const vehicleRoute = await prisma.vehicleRoute.create({
      data: {
        projectVehicleId,
        routeId: params.id,
      },
      include: {
        projectVehicle: {
          include: {
            vehicle: true,
          },
        },
        route: true,
      },
    });

    return NextResponse.json(
      { ...vehicleRoute, route: mapRouteForClient(vehicleRoute.route, session) },
      { status: 201 }
    );
  } catch (error) {
    const orgError = handleOrgError(error);
    if (orgError) return orgError;
    console.error("Vehicle route POST error:", error);
    return NextResponse.json(
      { error: "Araç güzergaha atanamadı" },
      { status: 500 }
    );
  }
}

// DELETE - Güzergahtan araç kaldır
export async function DELETE(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { session, error: authError } = await requireAuth();
    if (authError) return authError;

    if (!(await findOrgRoute(params.id, getOrgId(session!)))) {
      return NextResponse.json(
        { error: "Güzergah bulunamadı" },
        { status: 404 }
      );
    }

    // Arayüz projectVehicleId gönderiyor; vehicleRouteId de desteklenir
    const { searchParams } = new URL(req.url);
    const vehicleRouteId = searchParams.get("vehicleRouteId");
    const projectVehicleId = searchParams.get("projectVehicleId");

    if (!vehicleRouteId && !projectVehicleId) {
      return NextResponse.json(
        { error: "VehicleRoute veya ProjectVehicle ID zorunludur" },
        { status: 400 }
      );
    }

    const { count } = await prisma.vehicleRoute.deleteMany({
      where: vehicleRouteId
        ? { id: vehicleRouteId, routeId: params.id }
        : { projectVehicleId: projectVehicleId!, routeId: params.id },
    });
    if (count === 0) {
      return NextResponse.json(
        { error: "Atama bulunamadı" },
        { status: 404 }
      );
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    const orgError = handleOrgError(error);
    if (orgError) return orgError;
    console.error("Vehicle route DELETE error:", error);
    return NextResponse.json(
      { error: "Araç güzergahtan kaldırılamadı" },
      { status: 500 }
    );
  }
}
