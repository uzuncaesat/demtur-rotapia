export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth, getOrgId } from "@/lib/api-auth";
import { tourSchema } from "@/lib/validations";
import { logAudit } from "@/lib/audit";
import { gunGoster, gunuTarihe } from "@/lib/tur";
import { turHataYaniti, turKapali, turListesi } from "@/lib/tour-data";

// GET - Turlar. ?gecmis=1 ile biten turlar
export async function GET(req: NextRequest) {
  const kapali = turKapali();
  if (kapali) return kapali;
  try {
    const { session, error } = await requireAuth();
    if (error) return error;
    const gecmis = new URL(req.url).searchParams.get("gecmis") === "1";
    return NextResponse.json(await turListesi(getOrgId(session!), session, { gecmis }));
  } catch (error) {
    return turHataYaniti(error, "Tours GET", "Turlar alınamadı");
  }
}

export async function POST(req: NextRequest) {
  const kapali = turKapali();
  if (kapali) return kapali;
  try {
    const { session, error } = await requireAuth();
    if (error) return error;
    const organizationId = getOrgId(session!);
    const data = tourSchema.parse(await req.json());

    const tur = await prisma.tour.create({
      data: {
        ...data,
        baslangic: gunuTarihe(data.baslangic),
        bitis: data.bitis ? gunuTarihe(data.bitis) : null,
        organizationId,
      },
    });

    await logAudit(session, {
      action: "CREATE",
      entity: "TOUR",
      entityId: tur.id,
      summary: `${tur.ad} turu açıldı (${gunGoster(tur.baslangic)}, ${tur.kontenjan} kişilik)`,
    });
    return NextResponse.json({ id: tur.id }, { status: 201 });
  } catch (error) {
    return turHataYaniti(error, "Tours POST", "Tur oluşturulamadı");
  }
}
