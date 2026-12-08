export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth, getOrgId } from "@/lib/api-auth";
import { findOrgTour } from "@/lib/org-access";
import { tourSchema } from "@/lib/validations";
import { diffFields, logAudit } from "@/lib/audit";
import { gunAnahtari, gunuTarihe } from "@/lib/tur";
import { turHataYaniti, turKapali, turuIstemciye, turYukle } from "@/lib/tour-data";

type Ctx = { params: { id: string } };

export async function GET(_req: NextRequest, { params }: Ctx) {
  const kapali = turKapali();
  if (kapali) return kapali;
  try {
    const { session, error } = await requireAuth();
    if (error) return error;
    const tur = await turYukle(params.id, getOrgId(session!));
    if (!tur) return NextResponse.json({ error: "Tur bulunamadı" }, { status: 404 });
    return NextResponse.json(turuIstemciye(tur, session));
  } catch (error) {
    return turHataYaniti(error, "Tour GET", "Tur alınamadı");
  }
}

export async function PUT(req: NextRequest, { params }: Ctx) {
  const kapali = turKapali();
  if (kapali) return kapali;
  try {
    const { session, error } = await requireAuth();
    if (error) return error;
    const organizationId = getOrgId(session!);
    const existing = await prisma.tour.findFirst({ where: { id: params.id, organizationId } });
    if (!existing) return NextResponse.json({ error: "Tur bulunamadı" }, { status: 404 });

    const data = tourSchema.parse(await req.json());
    const tur = await prisma.tour.update({
      where: { id: existing.id },
      data: {
        ...data,
        baslangic: gunuTarihe(data.baslangic),
        bitis: data.bitis ? gunuTarihe(data.bitis) : null,
      },
    });

    const gun = (d: Date | null) => (d ? gunAnahtari(d) : null);
    await logAudit(session, {
      action: "UPDATE",
      entity: "TOUR",
      entityId: tur.id,
      summary: `${tur.ad} turu güncellendi`,
      changes: diffFields(
        { ...existing, baslangic: gun(existing.baslangic), bitis: gun(existing.bitis) },
        { ...tur, baslangic: gun(tur.baslangic), bitis: gun(tur.bitis) },
        ["ad", "baslangic", "bitis", "sure", "kalkisYeri", "kalkisSaati", "kontenjan", "kisiBasiFiyat", "durum"]
      ),
    });
    return NextResponse.json({ id: tur.id });
  } catch (error) {
    return turHataYaniti(error, "Tour PUT", "Tur güncellenemedi");
  }
}

// Ödeme alınmış tur silinmez (para kaydı kaybolmasın); durumu İptal yapılır
export async function DELETE(_req: NextRequest, { params }: Ctx) {
  const kapali = turKapali();
  if (kapali) return kapali;
  try {
    const { session, error } = await requireAuth();
    if (error) return error;
    const organizationId = getOrgId(session!);
    const tur = await findOrgTour(params.id, organizationId);
    if (!tur) return NextResponse.json({ error: "Tur bulunamadı" }, { status: 404 });

    const odemeSayisi = await prisma.tourPayment.count({ where: { reservation: { tourId: tur.id } } });
    if (odemeSayisi > 0) {
      return NextResponse.json(
        { error: "Bu turda ödeme kaydı var, silinemez. Turu iptal etmek için durumunu “İptal” yapın." },
        { status: 409 }
      );
    }

    await prisma.tour.delete({ where: { id: tur.id } });
    await logAudit(session, { action: "DELETE", entity: "TOUR", entityId: tur.id, summary: `${tur.ad} turu silindi` });
    return NextResponse.json({ success: true });
  } catch (error) {
    return turHataYaniti(error, "Tour DELETE", "Tur silinemedi");
  }
}
