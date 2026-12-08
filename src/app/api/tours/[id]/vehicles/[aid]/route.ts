export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth, getOrgId } from "@/lib/api-auth";
import { tourVehicleUpdateSchema } from "@/lib/validations";
import { encryptedPriceChange, logAudit, type AuditChanges } from "@/lib/audit";
import { encryptPrice } from "@/lib/price-crypto";
import { canViewFactoryPriceFromSession } from "@/lib/price-sanitize";
import { kiraCoz, soforUyarilari, tekAracaBagla, turHataYaniti, turKapali } from "@/lib/tour-data";

type Ctx = { params: { id: string; aid: string } };

function atamaBul(aid: string, turId: string, organizationId: string) {
  return prisma.tourVehicle.findFirst({
    where: { id: aid, tourId: turId, tour: { organizationId } },
    include: {
      vehicle: { select: { plaka: true } },
      driver: { select: { adSoyad: true } },
      tour: { select: { id: true, ad: true, baslangic: true, bitis: true } },
    },
  });
}

// PATCH - Şoför değiştir; kira bedeli (yalnızca ADMIN). Şoför belge uyarıları bilgi olarak döner.
export async function PATCH(req: NextRequest, { params }: Ctx) {
  const kapali = turKapali();
  if (kapali) return kapali;
  try {
    const { session, error } = await requireAuth();
    if (error) return error;
    const organizationId = getOrgId(session!);
    const a = await atamaBul(params.aid, params.id, organizationId);
    if (!a) return NextResponse.json({ error: "Atama bulunamadı" }, { status: 404 });

    const body = await req.json();
    const data = tourVehicleUpdateSchema.parse(body);
    const admin = canViewFactoryPriceFromSession(session);
    const kiraDegisecek = admin && body && typeof body === "object" && "kiraBedeli" in body;

    const uyarilar = await soforUyarilari(data.driverId, organizationId, a.tour);
    const guncel = await prisma.tourVehicle.update({
      where: { id: a.id },
      data: {
        driverId: data.driverId,
        ...(kiraDegisecek ? { kiraBedeli: data.kiraBedeli != null ? encryptPrice(data.kiraBedeli) : null } : {}),
      },
      include: { driver: { select: { adSoyad: true } } },
    });

    const changes: AuditChanges = {};
    if (a.driverId !== guncel.driverId) changes.sofor = { from: a.driver?.adSoyad ?? null, to: guncel.driver?.adSoyad ?? null };
    if (kiraDegisecek) {
      const once = kiraCoz(a.kiraBedeli);
      const sonra = data.kiraBedeli ?? null;
      if (once !== sonra) changes[`kiraBedeli|${a.vehicle.plaka}`] = encryptedPriceChange(once, sonra);
    }
    if (Object.keys(changes).length) {
      await logAudit(session, {
        action: "UPDATE",
        entity: "TOUR",
        entityId: a.tourId,
        summary: `${a.tour.ad}: ${a.vehicle.plaka} ataması güncellendi`,
        changes,
      });
    }
    return NextResponse.json({ id: a.id, uyarilar: uyarilar.filter((u) => u.seviye !== "SARI" || u.kod === "SOFOR_YOK") });
  } catch (error) {
    return turHataYaniti(error, "Tour vehicle PATCH", "Atama güncellenemedi");
  }
}

// DELETE - Atamayı kaldır (rezervasyonların araç bilgisi boşalır)
export async function DELETE(_req: NextRequest, { params }: Ctx) {
  const kapali = turKapali();
  if (kapali) return kapali;
  try {
    const { session, error } = await requireAuth();
    if (error) return error;
    const a = await atamaBul(params.aid, params.id, getOrgId(session!));
    if (!a) return NextResponse.json({ error: "Atama bulunamadı" }, { status: 404 });

    await prisma.tourVehicle.delete({ where: { id: a.id } });
    await tekAracaBagla(a.tourId);
    await logAudit(session, { action: "UPDATE", entity: "TOUR", entityId: a.tourId, summary: `${a.tour.ad}: ${a.vehicle.plaka} aracı turdan çıkarıldı` });
    return NextResponse.json({ success: true });
  } catch (error) {
    return turHataYaniti(error, "Tour vehicle DELETE", "Atama kaldırılamadı");
  }
}
