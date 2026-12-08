export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth, getOrgId } from "@/lib/api-auth";
import { findOrgTour } from "@/lib/org-access";
import { reservationSchema } from "@/lib/validations";
import { logAudit } from "@/lib/audit";
import { formatCurrency } from "@/lib/utils";
import { TourError, kontenjanKontrol, rezervasyonAraci, turHataYaniti, turKapali } from "@/lib/tour-data";

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const kapali = turKapali();
  if (kapali) return kapali;
  try {
    const { session, error } = await requireAuth();
    if (error) return error;
    const tur = await findOrgTour(params.id, getOrgId(session!));
    if (!tur) return NextResponse.json({ error: "Tur bulunamadı" }, { status: 404 });
    if (tur.durum === "IPTAL") throw new TourError("İptal edilmiş tura rezervasyon eklenemez", 409);

    const { yolcular, ...data } = reservationSchema.parse(await req.json());
    await kontenjanKontrol(tur.id, tur.kontenjan, data.kisiSayisi);
    const tourVehicleId = await rezervasyonAraci(tur.id, data.tourVehicleId);

    const r = await prisma.tourReservation.create({
      data: {
        ...data,
        tourVehicleId,
        tourId: tur.id,
        passengers: { create: yolcular.map((adSoyad, sira) => ({ adSoyad, sira })) },
      },
    });

    await logAudit(session, {
      action: "CREATE",
      entity: "TOUR_RESERVATION",
      entityId: r.id,
      summary: `${tur.ad}: ${r.iletisimAd} için ${r.kisiSayisi} kişilik rezervasyon (${formatCurrency(r.tutar)})`,
    });
    return NextResponse.json({ id: r.id }, { status: 201 });
  } catch (error) {
    return turHataYaniti(error, "Tour reservations POST", "Rezervasyon eklenemedi");
  }
}
