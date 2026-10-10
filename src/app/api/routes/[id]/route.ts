import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { routeSchema } from "@/lib/validations";
import { requireAuth, requireFactoryPriceEditAuth, getOrgFilter, getOrgId, handleOrgError } from "@/lib/api-auth";
import { findOrgRoute } from "@/lib/org-access";
import { encryptRoutePrices } from "@/lib/price-repository";
import { canEditFactoryPrice } from "@/lib/auth";
import { mapRouteForClient } from "@/lib/price-sanitize";

// GET - Tek güzergah detayı
export async function GET(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { session, error } = await requireAuth();
    if (error) return error;

    const route = await prisma.route.findFirst({
      where: { id: params.id, project: { ...getOrgFilter(session!) } },
      include: {
        project: true,
        vehicleRoutes: {
          include: {
            projectVehicle: {
              include: {
                vehicle: {
                  include: {
                    supplier: true,
                    driver: true,
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!route) {
      return NextResponse.json(
        { error: "Güzergah bulunamadı" },
        { status: 404 }
      );
    }

    return NextResponse.json(mapRouteForClient(route, session));
  } catch (error) {
    const orgError = handleOrgError(error);
    if (orgError) return orgError;
    console.error("Route GET error:", error);
    return NextResponse.json(
      { error: "Güzergah alınamadı" },
      { status: 500 }
    );
  }
}

// PUT - Güzergah güncelle
export async function PUT(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { session, error: authError } = await requireAuth();
    if (authError) return authError;

    const existing = await findOrgRoute(params.id, getOrgId(session!));
    if (!existing) {
      return NextResponse.json(
        { error: "Güzergah bulunamadı" },
        { status: 404 }
      );
    }

    const body = await req.json();
    const validatedData = routeSchema.parse(body);

    if (validatedData.fabrikaFiyati != null) {
      const auth = await requireFactoryPriceEditAuth();
      if (auth.error) return auth.error;
    }

    const prices = encryptRoutePrices({
      birimFiyat: validatedData.birimFiyat,
      fabrikaFiyati: validatedData.fabrikaFiyati,
    });

    const route = await prisma.route.update({
      where: { id: params.id },
      data: {
        ad: validatedData.ad,
        baslangicNoktasi: validatedData.baslangicNoktasi,
        bitisNoktasi: validatedData.bitisNoktasi,
        km: validatedData.km,
        birimFiyat: prices.birimFiyat,
        // Fabrika fiyatını göremeyen roller null gönderir; mevcut değeri koru
        fabrikaFiyati: canEditFactoryPrice(session!.user.role)
          ? prices.fabrikaFiyati
          : existing.fabrikaFiyati,
        kdvOrani: validatedData.kdvOrani,
      },
    });

    return NextResponse.json(mapRouteForClient(route, session));
  } catch (error: unknown) {
    const orgError = handleOrgError(error);
    if (orgError) return orgError;
    console.error("Route PUT error:", error);
    if (error && typeof error === "object" && "code" in error && (error as { code: string }).code === "P2025") {
      return NextResponse.json(
        { error: "Güzergah bulunamadı" },
        { status: 404 }
      );
    }
    return NextResponse.json(
      { error: "Güzergah güncellenemedi" },
      { status: 500 }
    );
  }
}

// DELETE - Güzergah sil
export async function DELETE(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { session, error: authError } = await requireAuth();
    if (authError) return authError;

    const existing = await findOrgRoute(params.id, getOrgId(session!));
    if (!existing) {
      return NextResponse.json(
        { error: "Güzergah bulunamadı" },
        { status: 404 }
      );
    }

    await prisma.route.delete({
      where: { id: params.id },
    });

    return NextResponse.json({ success: true });
  } catch (error: unknown) {
    const orgError = handleOrgError(error);
    if (orgError) return orgError;
    console.error("Route DELETE error:", error);
    if (error && typeof error === "object" && "code" in error && (error as { code: string }).code === "P2025") {
      return NextResponse.json(
        { error: "Güzergah bulunamadı" },
        { status: 404 }
      );
    }
    return NextResponse.json(
      { error: "Güzergah silinemedi" },
      { status: 500 }
    );
  }
}
