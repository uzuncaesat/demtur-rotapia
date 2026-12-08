export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth, getOrgId } from "@/lib/api-auth";
import { findOrgTour } from "@/lib/org-access";
import { tourExpenseSchema } from "@/lib/validations";
import { logAudit } from "@/lib/audit";
import { formatCurrency } from "@/lib/utils";
import { GIDER_ADI, gunuTarihe } from "@/lib/tur";
import { turHataYaniti, turKapali } from "@/lib/tour-data";

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const kapali = turKapali();
  if (kapali) return kapali;
  try {
    const { session, error } = await requireAuth();
    if (error) return error;
    const tur = await findOrgTour(params.id, getOrgId(session!));
    if (!tur) return NextResponse.json({ error: "Tur bulunamadı" }, { status: 404 });

    const data = tourExpenseSchema.parse(await req.json());
    const g = await prisma.tourExpense.create({ data: { ...data, tarih: gunuTarihe(data.tarih), tourId: tur.id } });

    await logAudit(session, {
      action: "UPDATE",
      entity: "TOUR",
      entityId: tur.id,
      summary: `${tur.ad}: gider eklendi, ${GIDER_ADI[data.kategori]} ${formatCurrency(g.tutar)} (${g.aciklama})`,
    });
    return NextResponse.json({ id: g.id }, { status: 201 });
  } catch (error) {
    return turHataYaniti(error, "Tour expenses POST", "Gider eklenemedi");
  }
}
