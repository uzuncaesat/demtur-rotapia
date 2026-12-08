export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth, getOrgId } from "@/lib/api-auth";
import { logAudit } from "@/lib/audit";
import { formatCurrency } from "@/lib/utils";
import { turHataYaniti, turKapali } from "@/lib/tour-data";

// Hatalı girilen ödeme / iade kaydını siler (işlem geçmişinde kalır)
export async function DELETE(_req: NextRequest, { params }: { params: { id: string; rid: string; pid: string } }) {
  const kapali = turKapali();
  if (kapali) return kapali;
  try {
    const { session, error } = await requireAuth();
    if (error) return error;
    const p = await prisma.tourPayment.findFirst({
      where: { id: params.pid, reservationId: params.rid, reservation: { tourId: params.id, tour: { organizationId: getOrgId(session!) } } },
      include: { reservation: { select: { iletisimAd: true, tour: { select: { ad: true } } } } },
    });
    if (!p) return NextResponse.json({ error: "Ödeme bulunamadı" }, { status: 404 });

    await prisma.tourPayment.delete({ where: { id: p.id } });
    await logAudit(session, {
      action: "DELETE",
      entity: "TOUR_PAYMENT",
      entityId: p.id,
      summary: `${p.reservation.tour.ad}: ${p.reservation.iletisimAd} ${p.tip === "IADE" ? "iade" : "ödeme"} kaydı silindi (${formatCurrency(p.tutar)}, ${p.yontem})`,
    });
    return NextResponse.json({ success: true });
  } catch (error) {
    return turHataYaniti(error, "Tour payment DELETE", "Ödeme silinemedi");
  }
}
