export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth, getOrgId } from "@/lib/api-auth";
import { tourPaymentSchema } from "@/lib/validations";
import { logAudit } from "@/lib/audit";
import { formatCurrency } from "@/lib/utils";
import { netOdenen } from "@/lib/tur";
import { TourError, rezervasyonBul, turHataYaniti, turKapali } from "@/lib/tour-data";
import { gunuTarihe } from "@/lib/tur";

export async function POST(req: NextRequest, { params }: { params: { id: string; rid: string } }) {
  const kapali = turKapali();
  if (kapali) return kapali;
  try {
    const { session, error } = await requireAuth();
    if (error) return error;
    const r = await rezervasyonBul(params.rid, params.id, getOrgId(session!));
    if (!r) return NextResponse.json({ error: "Rezervasyon bulunamadı" }, { status: 404 });

    const data = tourPaymentSchema.parse(await req.json());
    const odenen = netOdenen(r.payments);
    if (data.tip === "IADE" && data.tutar > odenen + 0.001) {
      throw new TourError(`İade, ödenen tutardan (${formatCurrency(odenen)}) fazla olamaz`, 400);
    }
    if (data.tip === "ODEME" && r.durum === "IPTAL") throw new TourError("İptal edilmiş rezervasyona ödeme alınamaz", 409);

    const p = await prisma.tourPayment.create({
      data: { ...data, tarih: gunuTarihe(data.tarih), reservationId: r.id, createdById: session!.user.id },
    });

    await logAudit(session, {
      action: "CREATE",
      entity: "TOUR_PAYMENT",
      entityId: p.id,
      summary: `${r.tour.ad}: ${r.iletisimAd} ${data.tip === "IADE" ? "iade" : "ödeme"} ${formatCurrency(p.tutar)} (${p.yontem})`,
    });
    return NextResponse.json({ id: p.id }, { status: 201 });
  } catch (error) {
    return turHataYaniti(error, "Tour payment POST", "Ödeme kaydedilemedi");
  }
}
