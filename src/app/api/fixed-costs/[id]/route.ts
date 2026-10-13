export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { ZodError } from "zod";
import { prisma } from "@/lib/prisma";
import { requireFactoryReportAuth, getOrgId, handleOrgError } from "@/lib/api-auth";
import { findOrgVehicle } from "@/lib/org-access";
import { fixedCostSchema } from "@/lib/validations";
import { diffFields, logAudit } from "@/lib/audit";

function findOrgFixedCost(id: string, organizationId: string) {
  return prisma.fixedCost.findFirst({ where: { id, organizationId } });
}

export async function PUT(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const { session, error } = await requireFactoryReportAuth();
    if (error) return error;
    const organizationId = getOrgId(session!);

    const existing = await findOrgFixedCost(params.id, organizationId);
    if (!existing) return NextResponse.json({ error: "Sabit gider bulunamadı" }, { status: 404 });

    const data = fixedCostSchema.parse(await req.json());
    if (data.vehicleId && !(await findOrgVehicle(data.vehicleId, organizationId))) {
      return NextResponse.json({ error: "Araç bulunamadı" }, { status: 404 });
    }

    const item = await prisma.fixedCost.update({
      where: { id: existing.id },
      data: {
        ad: data.ad,
        kategori: data.kategori,
        tutar: data.tutar,
        periyot: data.periyot,
        baslangicDonem: data.baslangic,
        bitisDonem: data.bitis,
        vehicleId: data.vehicleId,
        notlar: data.notlar || null,
      },
    });

    await logAudit(session, {
      action: "UPDATE",
      entity: "FIXED_COST",
      entityId: item.id,
      summary: `"${item.ad}" sabit gideri güncellendi`,
      changes: diffFields(existing, item, ["ad", "kategori", "tutar", "periyot", "baslangicDonem", "bitisDonem", "vehicleId"]),
    });

    return NextResponse.json(item);
  } catch (error) {
    const orgError = handleOrgError(error);
    if (orgError) return orgError;
    if (error instanceof ZodError) {
      return NextResponse.json({ error: "Geçersiz veri", details: error.errors }, { status: 400 });
    }
    console.error("FixedCost PUT error:", error);
    return NextResponse.json({ error: "Sabit gider güncellenemedi" }, { status: 500 });
  }
}

export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const { session, error } = await requireFactoryReportAuth();
    if (error) return error;

    const existing = await findOrgFixedCost(params.id, getOrgId(session!));
    if (!existing) return NextResponse.json({ error: "Sabit gider bulunamadı" }, { status: 404 });

    await prisma.fixedCost.delete({ where: { id: existing.id } });
    await logAudit(session, {
      action: "DELETE",
      entity: "FIXED_COST",
      entityId: existing.id,
      summary: `"${existing.ad}" sabit gideri silindi`,
    });
    return NextResponse.json({ success: true });
  } catch (error) {
    const orgError = handleOrgError(error);
    if (orgError) return orgError;
    console.error("FixedCost DELETE error:", error);
    return NextResponse.json({ error: "Sabit gider silinemedi" }, { status: 500 });
  }
}
