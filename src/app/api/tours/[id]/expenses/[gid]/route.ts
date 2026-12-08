export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth, getOrgId } from "@/lib/api-auth";
import { tourExpenseSchema } from "@/lib/validations";
import { diffFields, logAudit } from "@/lib/audit";
import { formatCurrency } from "@/lib/utils";
import { gunuTarihe } from "@/lib/tur";
import { turHataYaniti, turKapali } from "@/lib/tour-data";

type Ctx = { params: { id: string; gid: string } };

function giderBul(gid: string, turId: string, organizationId: string) {
  return prisma.tourExpense.findFirst({ where: { id: gid, tourId: turId, tour: { organizationId } }, include: { tour: { select: { ad: true } } } });
}

export async function PATCH(req: NextRequest, { params }: Ctx) {
  const kapali = turKapali();
  if (kapali) return kapali;
  try {
    const { session, error } = await requireAuth();
    if (error) return error;
    const g = await giderBul(params.gid, params.id, getOrgId(session!));
    if (!g) return NextResponse.json({ error: "Gider bulunamadı" }, { status: 404 });

    const data = tourExpenseSchema.parse(await req.json());
    const guncel = await prisma.tourExpense.update({ where: { id: g.id }, data: { ...data, tarih: gunuTarihe(data.tarih) } });
    await logAudit(session, {
      action: "UPDATE",
      entity: "TOUR",
      entityId: g.tourId,
      summary: `${g.tour.ad}: gider güncellendi (${guncel.aciklama})`,
      changes: diffFields(g, guncel, ["kategori", "aciklama", "tutar", "tarih"]),
    });
    return NextResponse.json({ id: g.id });
  } catch (error) {
    return turHataYaniti(error, "Tour expense PATCH", "Gider güncellenemedi");
  }
}

export async function DELETE(_req: NextRequest, { params }: Ctx) {
  const kapali = turKapali();
  if (kapali) return kapali;
  try {
    const { session, error } = await requireAuth();
    if (error) return error;
    const g = await giderBul(params.gid, params.id, getOrgId(session!));
    if (!g) return NextResponse.json({ error: "Gider bulunamadı" }, { status: 404 });

    await prisma.tourExpense.delete({ where: { id: g.id } });
    await logAudit(session, {
      action: "UPDATE",
      entity: "TOUR",
      entityId: g.tourId,
      summary: `${g.tour.ad}: gider silindi (${g.aciklama}, ${formatCurrency(g.tutar)})`,
    });
    return NextResponse.json({ success: true });
  } catch (error) {
    return turHataYaniti(error, "Tour expense DELETE", "Gider silinemedi");
  }
}
