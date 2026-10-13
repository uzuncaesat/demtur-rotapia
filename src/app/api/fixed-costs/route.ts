export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { ZodError } from "zod";
import { prisma } from "@/lib/prisma";
import { requireFactoryReportAuth, getOrgId, handleOrgError } from "@/lib/api-auth";
import { findOrgVehicle } from "@/lib/org-access";
import { fixedCostSchema } from "@/lib/validations";
import { logAudit } from "@/lib/audit";

// Aylık sabit giderler (kâr analizi) — yalnızca ADMIN (kâr analiziyle aynı yetki)

export async function GET() {
  try {
    const { session, error } = await requireFactoryReportAuth();
    if (error) return error;

    const items = await prisma.fixedCost.findMany({
      where: { organizationId: getOrgId(session!) },
      orderBy: [{ bitisDonem: { sort: "asc", nulls: "first" } }, { baslangicDonem: "desc" }],
      include: { vehicle: { select: { id: true, plaka: true } } },
    });
    return NextResponse.json(items);
  } catch (error) {
    const orgError = handleOrgError(error);
    if (orgError) return orgError;
    console.error("FixedCosts GET error:", error);
    return NextResponse.json({ error: "Sabit giderler alınamadı" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const { session, error } = await requireFactoryReportAuth();
    if (error) return error;
    const organizationId = getOrgId(session!);

    const data = fixedCostSchema.parse(await req.json());
    if (data.vehicleId && !(await findOrgVehicle(data.vehicleId, organizationId))) {
      return NextResponse.json({ error: "Araç bulunamadı" }, { status: 404 });
    }

    const item = await prisma.fixedCost.create({
      data: {
        ad: data.ad,
        kategori: data.kategori,
        tutar: data.tutar,
        periyot: data.periyot,
        baslangicDonem: data.baslangic,
        bitisDonem: data.bitis,
        vehicleId: data.vehicleId,
        notlar: data.notlar || null,
        organizationId,
      },
    });

    await logAudit(session, {
      action: "CREATE",
      entity: "FIXED_COST",
      entityId: item.id,
      summary: `"${item.ad}" sabit gideri eklendi`,
    });

    return NextResponse.json(item, { status: 201 });
  } catch (error) {
    const orgError = handleOrgError(error);
    if (orgError) return orgError;
    if (error instanceof ZodError) {
      return NextResponse.json({ error: "Geçersiz veri", details: error.errors }, { status: 400 });
    }
    console.error("FixedCosts POST error:", error);
    return NextResponse.json({ error: "Sabit gider eklenemedi" }, { status: 500 });
  }
}
