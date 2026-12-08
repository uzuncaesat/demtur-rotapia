export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth, getOrgId } from "@/lib/api-auth";
import { tourVehicleSchema } from "@/lib/validations";
import { encryptedPriceChange, logAudit } from "@/lib/audit";
import { encryptPrice } from "@/lib/price-crypto";
import { canViewFactoryPriceFromSession } from "@/lib/price-sanitize";
import { TourError, aracAdaylari, soforUyarilari, tekAracaBagla, turHataYaniti, turKapali } from "@/lib/tour-data";

type Ctx = { params: { id: string } };

// GET - Atanabilecek araçlar (uygunluğa göre sıralı, uyarılarıyla) ve şoför listesi
export async function GET(_req: NextRequest, { params }: Ctx) {
  const kapali = turKapali();
  if (kapali) return kapali;
  try {
    const { session, error } = await requireAuth();
    if (error) return error;
    const organizationId = getOrgId(session!);
    const [adaylar, soforler] = await Promise.all([
      aracAdaylari(params.id, organizationId),
      prisma.driver.findMany({ where: { organizationId }, orderBy: { adSoyad: "asc" }, select: { id: true, adSoyad: true } }),
    ]);
    return NextResponse.json({ adaylar: adaylar.map(({ puan: _p, ...a }) => a), soforler });
  } catch (error) {
    return turHataYaniti(error, "Tour vehicles GET", "Araçlar alınamadı");
  }
}

// POST - Araç ata. Çakışma engeller; kırmızı uyarılar (evrak / şoför belgesi) yalnızca onayla geçilir.
export async function POST(req: NextRequest, { params }: Ctx) {
  const kapali = turKapali();
  if (kapali) return kapali;
  try {
    const { session, error } = await requireAuth();
    if (error) return error;
    const organizationId = getOrgId(session!);
    const data = tourVehicleSchema.parse(await req.json());
    const admin = canViewFactoryPriceFromSession(session);
    if (data.kiraBedeli != null && !admin) throw new TourError("Kira bedelini yalnızca yönetici girebilir", 403);

    const tur = await prisma.tour.findFirst({ where: { id: params.id, organizationId }, select: { id: true, ad: true, baslangic: true, bitis: true } });
    if (!tur) return NextResponse.json({ error: "Tur bulunamadı" }, { status: 404 });

    const aday = (await aracAdaylari(tur.id, organizationId)).find((a) => a.vehicleId === data.vehicleId);
    if (!aday) throw new TourError("Araç bulunamadı ya da bu tura zaten atanmış", 404);

    // Aracın kendi şoförü yerine başka şoför seçildiyse şoför uyarıları o şoföre göre
    let uyarilar = aday.uyarilar;
    if (data.driverId !== aday.driverId) {
      uyarilar = [...uyarilar.filter((u) => !u.kod.startsWith("SOFOR")), ...(await soforUyarilari(data.driverId, organizationId, tur))];
    }
    const engel = uyarilar.filter((u) => u.seviye === "ENGEL");
    if (engel.length) return NextResponse.json({ error: engel.map((u) => u.mesaj).join("; "), uyarilar }, { status: 409 });
    const kirmizi = uyarilar.filter((u) => u.seviye === "KIRMIZI");
    if (kirmizi.length && !data.onay) {
      return NextResponse.json({ error: "Evrak uyarılarını onaylamanız gerekiyor", uyarilar, onayGerekli: true }, { status: 409 });
    }

    const tv = await prisma.tourVehicle.create({
      data: {
        tourId: tur.id,
        vehicleId: data.vehicleId,
        driverId: data.driverId,
        kiraBedeli: data.kiraBedeli != null ? encryptPrice(data.kiraBedeli) : null,
      },
    });
    await tekAracaBagla(tur.id);

    await logAudit(session, {
      action: "UPDATE",
      entity: "TOUR",
      entityId: tur.id,
      summary: `${tur.ad}: ${aday.plaka} aracı atandı${kirmizi.length ? ` (onaylanan uyarı: ${kirmizi.map((u) => u.mesaj).join("; ")})` : ""}`,
      changes: data.kiraBedeli != null ? { [`kiraBedeli|${aday.plaka}`]: encryptedPriceChange(null, data.kiraBedeli) } : null,
    });
    return NextResponse.json({ id: tv.id }, { status: 201 });
  } catch (error) {
    return turHataYaniti(error, "Tour vehicles POST", "Araç atanamadı");
  }
}
