import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { routeSchema } from "@/lib/validations";
import { requireAuth, requireFactoryPriceEditAuth, getOrgFilter, getOrgId, handleOrgError } from "@/lib/api-auth";
import { findOrgProject } from "@/lib/org-access";
import { logAudit } from "@/lib/audit";
import { encryptRoutePrices } from "@/lib/price-repository";
import { mapRouteForClient, mapRoutesForClient } from "@/lib/price-sanitize";

// GET - Tüm güzergahları listele (vehicleId verilirse sadece o araca atanmış güzergahlar)
export async function GET(req: NextRequest) {
  try {
    const { session, error } = await requireAuth();
    if (error) return error;

    const { searchParams } = new URL(req.url);
    const projectId = searchParams.get("projectId");
    const vehicleId = searchParams.get("vehicleId");

    const where: Prisma.RouteWhereInput = projectId ? { projectId } : {};

    // Multi-tenant org filter through project
    where.project = { ...getOrgFilter(session!) };

    // vehicleId verilirse sadece o araca atanmış güzergahları filtrele
    if (projectId && vehicleId) {
      where.vehicleRoutes = {
        some: {
          projectVehicle: {
            projectId,
            vehicleId,
          },
        },
      };
    }

    const routes = await prisma.route.findMany({
      where: Object.keys(where).length > 0 ? where : undefined,
      orderBy: { createdAt: "desc" },
      include: {
        project: {
          select: {
            id: true,
            ad: true,
          },
        },
        _count: {
          select: {
            vehicleRoutes: true,
            timesheetEntries: true,
          },
        },
      },
    });

    return NextResponse.json(mapRoutesForClient(routes, session!));
  } catch (error) {
    console.error("Routes GET error:", error);
    return NextResponse.json(
      { error: "Güzergahlar alınamadı" },
      { status: 500 }
    );
  }
}

// POST - Yeni güzergah ekle
export async function POST(req: NextRequest) {
  try {
    const { session, error: authError } = await requireAuth();
    if (authError) return authError;

    const body = await req.json();
    const validatedData = routeSchema.parse(body);

    const project = await findOrgProject(validatedData.projectId, getOrgId(session!));
    if (!project) {
      return NextResponse.json(
        { error: "Proje bulunamadı" },
        { status: 404 }
      );
    }
    if (!project.aktif) {
      return NextResponse.json(
        { error: "Proje pasif. Yeni kayıt için önce projeyi aktife alın." },
        { status: 409 }
      );
    }

    // Fabrika fiyatı sadece ADMIN tarafından set edilebilir
    if (validatedData.fabrikaFiyati != null) {
      const auth = await requireFactoryPriceEditAuth();
      if (auth.error) return auth.error;
    }

    const prices = encryptRoutePrices({
      birimFiyat: validatedData.birimFiyat,
      fabrikaFiyati: validatedData.fabrikaFiyati,
    });

    const route = await prisma.route.create({
      data: {
        ad: validatedData.ad,
        baslangicNoktasi: validatedData.baslangicNoktasi,
        bitisNoktasi: validatedData.bitisNoktasi,
        km: validatedData.km,
        birimFiyat: prices.birimFiyat,
        fabrikaFiyati: prices.fabrikaFiyati,
        kdvOrani: validatedData.kdvOrani,
        projectId: validatedData.projectId,
      },
      include: {
        project: true,
      },
    });

    await logAudit(session, {
      action: "CREATE",
      entity: "ROUTE",
      entityId: route.id,
      summary: `"${route.ad}" güzergahı oluşturuldu (${route.project.ad})`,
    });

    return NextResponse.json(
      mapRouteForClient(route, session),
      { status: 201 }
    );
  } catch (error: unknown) {
    const orgError = handleOrgError(error);
    if (orgError) return orgError;
    console.error("Routes POST error:", error);
    if (error && typeof error === "object" && "errors" in error) {
      return NextResponse.json(
        { error: "Geçersiz veri", details: (error as { errors: unknown }).errors },
        { status: 400 }
      );
    }
    return NextResponse.json(
      { error: "Güzergah oluşturulamadı" },
      { status: 500 }
    );
  }
}
