import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { diffFields, logAudit } from "@/lib/audit";
import { projectSchema } from "@/lib/validations";
import { requireAuth, getOrgFilter } from "@/lib/api-auth";
import { mapRouteForClient, mapRoutesForClient } from "@/lib/price-sanitize";

// GET - Tek proje detayı
export async function GET(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { session, error } = await requireAuth();
    if (error) return error;

    const project = await prisma.project.findUnique({
      where: { id: params.id },
      include: {
        vehicles: {
          include: {
            vehicle: {
              include: {
                supplier: true,
                driver: true,
              },
            },
            vehicleRoutes: {
              include: {
                route: true,
              },
            },
          },
        },
        routes: {
          orderBy: { createdAt: "desc" },
        },
      },
    });

    if (!project) {
      return NextResponse.json(
        { error: "Proje bulunamadı" },
        { status: 404 }
      );
    }

    if (session!.user.organizationId && project.organizationId !== session!.user.organizationId) {
      return NextResponse.json({ error: "Erişim reddedildi" }, { status: 403 });
    }

    return NextResponse.json({
      ...project,
      vehicles: project.vehicles.map((pv) => ({
        ...pv,
        vehicleRoutes: pv.vehicleRoutes.map((vr) => ({
          ...vr,
          route: mapRouteForClient(vr.route, session),
        })),
      })),
      routes: mapRoutesForClient(project.routes, session),
    });
  } catch (error) {
    console.error("Project GET error:", error);
    return NextResponse.json(
      { error: "Proje alınamadı" },
      { status: 500 }
    );
  }
}

// PUT - Proje güncelle
export async function PUT(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { session, error } = await requireAuth();
    if (error) return error;

    const existing = await prisma.project.findUnique({ where: { id: params.id } });
    if (existing && session!.user.organizationId && existing.organizationId !== session!.user.organizationId) {
      return NextResponse.json({ error: "Erişim reddedildi" }, { status: 403 });
    }

    const body = await req.json();
    const validatedData = projectSchema.parse(body);

    const project = await prisma.project.update({
      where: { id: params.id },
      data: {
        ad: validatedData.ad,
        aciklama: validatedData.aciklama,
        baslangicTarihi: validatedData.baslangicTarihi
          ? new Date(validatedData.baslangicTarihi)
          : null,
        bitisTarihi: validatedData.bitisTarihi
          ? new Date(validatedData.bitisTarihi)
          : null,
      },
    });

    const changes = existing ? diffFields(existing, project, ["ad", "aciklama", "baslangicTarihi", "bitisTarihi"]) : null;
    if (changes) {
      await logAudit(session, {
        action: "UPDATE",
        entity: "PROJECT",
        entityId: project.id,
        summary: `"${project.ad}" projesi güncellendi`,
        changes,
      });
    }

    return NextResponse.json(project);
  } catch (error: unknown) {
    console.error("Project PUT error:", error);
    if (error && typeof error === "object" && "code" in error && (error as { code: string }).code === "P2025") {
      return NextResponse.json(
        { error: "Proje bulunamadı" },
        { status: 404 }
      );
    }
    return NextResponse.json(
      { error: "Proje güncellenemedi" },
      { status: 500 }
    );
  }
}

// DELETE - Proje sil
export async function DELETE(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { session, error } = await requireAuth();
    if (error) return error;

    const existing = await prisma.project.findUnique({ where: { id: params.id } });
    if (existing && session!.user.organizationId && existing.organizationId !== session!.user.organizationId) {
      return NextResponse.json({ error: "Erişim reddedildi" }, { status: 403 });
    }

    await prisma.project.delete({
      where: { id: params.id },
    });

    await logAudit(session, {
      action: "DELETE",
      entity: "PROJECT",
      entityId: params.id,
      summary: `"${existing?.ad ?? params.id}" projesi silindi`,
    });

    return NextResponse.json({ success: true });
  } catch (error: unknown) {
    console.error("Project DELETE error:", error);
    if (error && typeof error === "object" && "code" in error && (error as { code: string }).code === "P2025") {
      return NextResponse.json(
        { error: "Proje bulunamadı" },
        { status: 404 }
      );
    }
    return NextResponse.json(
      { error: "Proje silinemedi" },
      { status: 500 }
    );
  }
}

// PATCH - Projeyi aktife / pasife al  { aktif: boolean }. Veri silinmez.
export async function PATCH(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { session, error } = await requireAuth();
    if (error) return error;

    const body = await req.json().catch(() => null);
    if (typeof body?.aktif !== "boolean") {
      return NextResponse.json({ error: "aktif (true/false) zorunludur" }, { status: 400 });
    }

    const existing = await prisma.project.findFirst({
      where: { id: params.id, ...getOrgFilter(session!) },
      select: { id: true, ad: true, aktif: true },
    });
    if (!existing) {
      return NextResponse.json({ error: "Proje bulunamadı" }, { status: 404 });
    }
    if (existing.aktif === body.aktif) {
      return NextResponse.json(existing);
    }

    const project = await prisma.project.update({
      where: { id: existing.id },
      data: { aktif: body.aktif, pasifTarihi: body.aktif ? null : new Date() },
      select: { id: true, ad: true, aktif: true, pasifTarihi: true },
    });

    await logAudit(session, {
      action: "UPDATE",
      entity: "PROJECT",
      entityId: project.id,
      summary: `"${project.ad}" projesi ${project.aktif ? "aktife alındı" : "pasife alındı"}`,
      changes: { aktif: { from: existing.aktif, to: project.aktif } },
    });

    return NextResponse.json(project);
  } catch (error) {
    console.error("Project PATCH error:", error);
    return NextResponse.json({ error: "Proje güncellenemedi" }, { status: 500 });
  }
}
