export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { ZodError } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAuth, getOrgId, handleOrgError } from "@/lib/api-auth";
import { deductionSchema } from "@/lib/validations";
import { assertDeductionAllowed, DeductionError } from "@/lib/deductions";
import { logAudit } from "@/lib/audit";
import { formatCurrency } from "@/lib/utils";

// GET - Hakediş kesintileri. ?yil=&ay= (zorunlu değil) ?supplierId=
export async function GET(req: NextRequest) {
  try {
    const { session, error } = await requireAuth();
    if (error) return error;

    const sp = new URL(req.url).searchParams;
    const yil = Number(sp.get("yil"));
    const ay = Number(sp.get("ay"));
    const supplierId = sp.get("supplierId");

    const items = await prisma.deduction.findMany({
      where: {
        organizationId: getOrgId(session!),
        ...(Number.isInteger(yil) && yil > 0 ? { yil } : {}),
        ...(Number.isInteger(ay) && ay >= 1 && ay <= 12 ? { ay } : {}),
        ...(supplierId ? { supplierId } : {}),
      },
      orderBy: [{ yil: "desc" }, { ay: "desc" }, { createdAt: "desc" }],
      include: {
        supplier: { select: { id: true, firmaAdi: true } },
        vehicle: { select: { id: true, plaka: true } },
      },
    });
    return NextResponse.json(items);
  } catch (error) {
    const orgError = handleOrgError(error);
    if (orgError) return orgError;
    console.error("Deductions GET error:", error);
    return NextResponse.json({ error: "Kesintiler alınamadı" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const { session, error } = await requireAuth();
    if (error) return error;
    const organizationId = getOrgId(session!);

    const data = deductionSchema.parse(await req.json());
    const supplier = await assertDeductionAllowed(session!, organizationId, data);

    const item = await prisma.deduction.create({ data: { ...data, organizationId } });

    await logAudit(session, {
      action: "CREATE",
      entity: "DEDUCTION",
      entityId: item.id,
      summary: `${supplier.firmaAdi} için ${data.ay}/${data.yil} hakedişine ${formatCurrency(data.tutar)} kesinti eklendi (${data.aciklama})`,
    });

    return NextResponse.json(item, { status: 201 });
  } catch (error) {
    if (error instanceof DeductionError) return NextResponse.json({ error: error.message }, { status: error.status });
    const orgError = handleOrgError(error);
    if (orgError) return orgError;
    if (error instanceof ZodError) {
      return NextResponse.json({ error: "Geçersiz veri", details: error.errors }, { status: 400 });
    }
    console.error("Deductions POST error:", error);
    return NextResponse.json({ error: "Kesinti eklenemedi" }, { status: 500 });
  }
}
