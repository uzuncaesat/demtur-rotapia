export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { ZodError } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAuth, getOrgId, handleOrgError } from "@/lib/api-auth";
import { deductionSchema } from "@/lib/validations";
import { assertDeductionAllowed, DeductionError } from "@/lib/deductions";
import { diffFields, logAudit } from "@/lib/audit";

function findOrgDeduction(id: string, organizationId: string) {
  return prisma.deduction.findFirst({
    where: { id, organizationId },
    include: { supplier: { select: { firmaAdi: true } } },
  });
}

export async function PUT(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const { session, error } = await requireAuth();
    if (error) return error;
    const organizationId = getOrgId(session!);

    const existing = await findOrgDeduction(params.id, organizationId);
    if (!existing) return NextResponse.json({ error: "Kesinti bulunamadı" }, { status: 404 });

    const data = deductionSchema.parse(await req.json());
    // Hem eski hem yeni dönem için kapatılmış ay kuralı
    await assertDeductionAllowed(session!, organizationId, existing);
    const supplier = await assertDeductionAllowed(session!, organizationId, data);

    const item = await prisma.deduction.update({ where: { id: existing.id }, data });

    await logAudit(session, {
      action: "UPDATE",
      entity: "DEDUCTION",
      entityId: item.id,
      summary: `${supplier.firmaAdi} için ${item.ay}/${item.yil} hakediş kesintisi güncellendi`,
      changes: diffFields(existing, item, ["supplierId", "vehicleId", "yil", "ay", "kategori", "aciklama", "tutar"]),
    });

    return NextResponse.json(item);
  } catch (error) {
    if (error instanceof DeductionError) return NextResponse.json({ error: error.message }, { status: error.status });
    const orgError = handleOrgError(error);
    if (orgError) return orgError;
    if (error instanceof ZodError) {
      return NextResponse.json({ error: "Geçersiz veri", details: error.errors }, { status: 400 });
    }
    console.error("Deduction PUT error:", error);
    return NextResponse.json({ error: "Kesinti güncellenemedi" }, { status: 500 });
  }
}

export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const { session, error } = await requireAuth();
    if (error) return error;
    const organizationId = getOrgId(session!);

    const existing = await findOrgDeduction(params.id, organizationId);
    if (!existing) return NextResponse.json({ error: "Kesinti bulunamadı" }, { status: 404 });
    await assertDeductionAllowed(session!, organizationId, existing);

    await prisma.deduction.delete({ where: { id: existing.id } });
    await logAudit(session, {
      action: "DELETE",
      entity: "DEDUCTION",
      entityId: existing.id,
      summary: `${existing.supplier.firmaAdi} için ${existing.ay}/${existing.yil} hakediş kesintisi silindi (${existing.aciklama})`,
    });
    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof DeductionError) return NextResponse.json({ error: error.message }, { status: error.status });
    const orgError = handleOrgError(error);
    if (orgError) return orgError;
    console.error("Deduction DELETE error:", error);
    return NextResponse.json({ error: "Kesinti silinemedi" }, { status: 500 });
  }
}
