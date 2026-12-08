export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth, getOrgId } from "@/lib/api-auth";
import { reservationSchema, reservationStatusSchema } from "@/lib/validations";
import { diffFields, logAudit } from "@/lib/audit";
import { netOdenen } from "@/lib/tur";
import { TourError, kontenjanKontrol, rezervasyonAraci, rezervasyonBul, turHataYaniti, turKapali } from "@/lib/tour-data";

type Ctx = { params: { id: string; rid: string } };

// PATCH - { durum } ile iptal / geri alma, aksi halde tüm alanlar (yolcu isimleri dahil) güncellenir
export async function PATCH(req: NextRequest, { params }: Ctx) {
  const kapali = turKapali();
  if (kapali) return kapali;
  try {
    const { session, error } = await requireAuth();
    if (error) return error;
    const r = await rezervasyonBul(params.rid, params.id, getOrgId(session!));
    if (!r) return NextResponse.json({ error: "Rezervasyon bulunamadı" }, { status: 404 });
    const body = await req.json();

    if (body && typeof body === "object" && Object.keys(body).length === 1 && "durum" in body) {
      const { durum } = reservationStatusSchema.parse(body);
      if (durum === r.durum) return NextResponse.json({ id: r.id });
      if (durum === "AKTIF") {
        if (r.tour.durum === "IPTAL") throw new TourError("İptal edilmiş turda rezervasyon geri alınamaz", 409);
        await kontenjanKontrol(r.tourId, r.tour.kontenjan, r.kisiSayisi, r.id);
      }
      await prisma.tourReservation.update({ where: { id: r.id }, data: { durum } });
      const iadeEdilecek = durum === "IPTAL" ? netOdenen(r.payments) : 0;
      await logAudit(session, {
        action: "UPDATE",
        entity: "TOUR_RESERVATION",
        entityId: r.id,
        summary:
          durum === "IPTAL"
            ? `${r.tour.ad}: ${r.iletisimAd} rezervasyonu iptal edildi${iadeEdilecek > 0 ? " (iade bekliyor)" : ""}`
            : `${r.tour.ad}: ${r.iletisimAd} rezervasyonu yeniden etkinleştirildi`,
        changes: { durum: { from: r.durum, to: durum } },
      });
      return NextResponse.json({ id: r.id });
    }

    const { yolcular, ...data } = reservationSchema.parse(body);
    if (r.durum !== "IPTAL") await kontenjanKontrol(r.tourId, r.tour.kontenjan, data.kisiSayisi, r.id);
    const tourVehicleId = await rezervasyonAraci(r.tourId, data.tourVehicleId);

    const guncel = await prisma.$transaction(async (tx) => {
      await tx.tourPassenger.deleteMany({ where: { reservationId: r.id } });
      return tx.tourReservation.update({
        where: { id: r.id },
        data: { ...data, tourVehicleId, passengers: { create: yolcular.map((adSoyad, sira) => ({ adSoyad, sira })) } },
      });
    });

    await logAudit(session, {
      action: "UPDATE",
      entity: "TOUR_RESERVATION",
      entityId: r.id,
      summary: `${r.tour.ad}: ${guncel.iletisimAd} rezervasyonu güncellendi`,
      changes: diffFields(r, guncel, ["iletisimAd", "telefon", "kisiSayisi", "tutar", "kalkisNoktasi", "tourVehicleId"]),
    });
    return NextResponse.json({ id: r.id });
  } catch (error) {
    return turHataYaniti(error, "Tour reservation PATCH", "Rezervasyon güncellenemedi");
  }
}

// Ödeme kaydı olan rezervasyon silinmez, iptal edilir
export async function DELETE(_req: NextRequest, { params }: Ctx) {
  const kapali = turKapali();
  if (kapali) return kapali;
  try {
    const { session, error } = await requireAuth();
    if (error) return error;
    const r = await rezervasyonBul(params.rid, params.id, getOrgId(session!));
    if (!r) return NextResponse.json({ error: "Rezervasyon bulunamadı" }, { status: 404 });
    if (r.payments.length) throw new TourError("Ödeme kaydı olan rezervasyon silinemez, iptal edin", 409);

    await prisma.tourReservation.delete({ where: { id: r.id } });
    await logAudit(session, {
      action: "DELETE",
      entity: "TOUR_RESERVATION",
      entityId: r.id,
      summary: `${r.tour.ad}: ${r.iletisimAd} rezervasyonu silindi (${r.kisiSayisi} kişi)`,
    });
    return NextResponse.json({ success: true });
  } catch (error) {
    return turHataYaniti(error, "Tour reservation DELETE", "Rezervasyon silinemedi");
  }
}
