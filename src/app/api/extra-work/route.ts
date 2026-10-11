import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { extraWorkSchema } from "@/lib/validations/extra-work";
import { requireAuth, requireFactoryPriceEditAuth, getOrgFilter, getOrgId, handleOrgError } from "@/lib/api-auth";
import { belongsToOrg, findOrgProject } from "@/lib/org-access";
import { logAudit } from "@/lib/audit";
import { encryptExtraWorkPrices } from "@/lib/price-repository";
import { mapExtraWorkForClient, mapExtraWorksForClient } from "@/lib/price-sanitize";

// GET - List all extra work entries (with filters)
export async function GET(req: NextRequest) {
  try {
    const { session, error } = await requireAuth();
    if (error) return error;

    const { searchParams } = new URL(req.url);
    const supplierId = searchParams.get("supplierId");
    const yil = searchParams.get("yil");
    const ay = searchParams.get("ay");

    const where: {
      supplierId?: string;
      tarih?: { gte: Date; lt: Date };
      project?: Record<string, unknown>;
    } = {};

    // Multi-tenant org filter through project
    where.project = { ...getOrgFilter(session!) };

    if (supplierId) {
      where.supplierId = supplierId;
    }

    if (yil && ay) {
      const startDate = new Date(parseInt(yil), parseInt(ay) - 1, 1);
      const endDate = new Date(parseInt(yil), parseInt(ay), 1);
      where.tarih = {
        gte: startDate,
        lt: endDate,
      };
    }

    const extraWorks = await prisma.extraWork.findMany({
      where,
      include: {
        supplier: {
          select: { id: true, firmaAdi: true },
        },
        vehicle: {
          select: { id: true, plaka: true },
        },
        project: {
          select: { id: true, ad: true },
        },
        approvedBy: {
          select: { id: true, name: true },
        },
      },
      orderBy: { tarih: "desc" },
    });

    return NextResponse.json(mapExtraWorksForClient(extraWorks, session!));
  } catch (error) {
    console.error("Extra work list error:", error);
    return NextResponse.json(
      { error: "Ek işler yüklenemedi" },
      { status: 500 }
    );
  }
}

// POST - Create new extra work entry
export async function POST(req: NextRequest) {
  try {
    const { session, error } = await requireAuth();
    if (error) return error;

    const body = await req.json();
    const validated = extraWorkSchema.parse(body);

    if (!(await belongsToOrg(validated, getOrgId(session!)))) {
      return NextResponse.json(
        { error: "Proje, araç veya tedarikçi bulunamadı" },
        { status: 404 }
      );
    }
    if (!(await findOrgProject(validated.projectId, getOrgId(session!)))?.aktif) {
      return NextResponse.json(
        { error: "Proje pasif. Yeni kayıt için önce projeyi aktife alın." },
        { status: 409 }
      );
    }

    if (validated.fabrikaFiyati != null) {
      const auth = await requireFactoryPriceEditAuth();
      if (auth.error) return auth.error;
    }

    const prices = encryptExtraWorkPrices({
      fiyat: validated.fiyat,
      fabrikaFiyati: validated.fabrikaFiyati,
    });

    const isAdmin = session!.user.role === "ADMIN";
    const extraWork = await prisma.extraWork.create({
      data: {
        tarih: new Date(validated.tarih),
        aciklama: validated.aciklama,
        fiyat: prices.fiyat,
        fabrikaFiyati: prices.fabrikaFiyati,
        supplierId: validated.supplierId,
        vehicleId: validated.vehicleId,
        projectId: validated.projectId,
        status: isAdmin ? "APPROVED" : "PENDING_APPROVAL",
        approvedById: isAdmin ? session!.user.id : null,
        approvedAt: isAdmin ? new Date() : null,
      },
      include: {
        supplier: {
          select: { id: true, firmaAdi: true },
        },
        vehicle: {
          select: { id: true, plaka: true },
        },
        project: {
          select: { id: true, ad: true },
        },
        approvedBy: {
          select: { id: true, name: true },
        },
      },
    });

    await logAudit(session, {
      action: "CREATE",
      entity: "EXTRA_WORK",
      entityId: extraWork.id,
      summary: `Ek iş eklendi: ${extraWork.project.ad} / ${extraWork.vehicle.plaka} — ${extraWork.aciklama}${
        isAdmin ? " (otomatik onaylı)" : ""
      }`,
    });

    return NextResponse.json(mapExtraWorkForClient(extraWork, session!), { status: 201 });
  } catch (error) {
    const orgError = handleOrgError(error);
    if (orgError) return orgError;
    console.error("Extra work create error:", error);
    if (error instanceof Error && error.name === "ZodError") {
      return NextResponse.json(
        { error: "Geçersiz veri" },
        { status: 400 }
      );
    }
    return NextResponse.json(
      { error: "Ek iş oluşturulamadı" },
      { status: 500 }
    );
  }
}
