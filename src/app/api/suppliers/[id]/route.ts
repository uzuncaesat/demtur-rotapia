import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { diffFields, logAudit } from "@/lib/audit";
import { supplierSchema } from "@/lib/validations";
import { requireAuth, getOrgFilter } from "@/lib/api-auth";

// GET - Tek tedarikçi detayı
export async function GET(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { session, error } = await requireAuth();
    if (error) return error;

    const supplier = await prisma.supplier.findUnique({
      where: { id: params.id },
      include: {
        vehicles: {
          include: {
            driver: true,
          },
        },
      },
    });

    if (!supplier) {
      return NextResponse.json(
        { error: "Tedarikçi bulunamadı" },
        { status: 404 }
      );
    }

    if (session!.user.organizationId && supplier.organizationId !== session!.user.organizationId) {
      return NextResponse.json({ error: "Erişim reddedildi" }, { status: 403 });
    }

    return NextResponse.json(supplier);
  } catch (error) {
    console.error("Supplier GET error:", error);
    return NextResponse.json(
      { error: "Tedarikçi alınamadı" },
      { status: 500 }
    );
  }
}

// PUT - Tedarikçi güncelle
export async function PUT(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { session, error } = await requireAuth();
    if (error) return error;

    const existing = await prisma.supplier.findUnique({ where: { id: params.id } });
    if (existing && session!.user.organizationId && existing.organizationId !== session!.user.organizationId) {
      return NextResponse.json({ error: "Erişim reddedildi" }, { status: 403 });
    }

    const body = await req.json();
    const validatedData = supplierSchema.parse(body);

    const supplier = await prisma.supplier.update({
      where: { id: params.id },
      data: validatedData,
    });

    const changes = existing ? diffFields(existing, supplier, ["firmaAdi", "vergiNo", "vergiDairesi", "telefon", "email", "adres", "kendiFirmamiz"]) : null;
    if (changes) {
      await logAudit(session, {
        action: "UPDATE",
        entity: "SUPPLIER",
        entityId: supplier.id,
        summary: `"${supplier.firmaAdi}" tedarikçisi güncellendi`,
        changes,
      });
    }

    return NextResponse.json(supplier);
  } catch (error: unknown) {
    console.error("Supplier PUT error:", error);
    if (error && typeof error === "object" && "code" in error && (error as { code: string }).code === "P2025") {
      return NextResponse.json(
        { error: "Tedarikçi bulunamadı" },
        { status: 404 }
      );
    }
    return NextResponse.json(
      { error: "Tedarikçi güncellenemedi" },
      { status: 500 }
    );
  }
}

// DELETE - Tedarikçi sil
export async function DELETE(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { session, error } = await requireAuth();
    if (error) return error;

    const existing = await prisma.supplier.findUnique({ where: { id: params.id } });
    if (existing && session!.user.organizationId && existing.organizationId !== session!.user.organizationId) {
      return NextResponse.json({ error: "Erişim reddedildi" }, { status: 403 });
    }

    await prisma.supplier.delete({
      where: { id: params.id },
    });

    await logAudit(session, {
      action: "DELETE",
      entity: "SUPPLIER",
      entityId: params.id,
      summary: `"${existing?.firmaAdi ?? params.id}" tedarikçisi silindi`,
    });

    return NextResponse.json({ success: true });
  } catch (error: unknown) {
    console.error("Supplier DELETE error:", error);
    if (error && typeof error === "object" && "code" in error && (error as { code: string }).code === "P2025") {
      return NextResponse.json(
        { error: "Tedarikçi bulunamadı" },
        { status: 404 }
      );
    }
    return NextResponse.json(
      { error: "Tedarikçi silinemedi" },
      { status: 500 }
    );
  }
}
