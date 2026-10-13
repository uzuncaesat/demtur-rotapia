export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/api-auth";
import { getFactoryProjectIds, loadFactoryMonth } from "@/lib/factory-portal";

// GET - Fabrika portalı: kullanıcının projeleri için aylık özet (yalnızca fabrika fiyatı) + onay durumu.
// ?yil=&ay= (verilmezse bu ay)
export async function GET(req: NextRequest) {
  try {
    const { session, error } = await requireAuth({ allowFactory: true });
    if (error) return error;
    if (session!.user.role !== "FACTORY") {
      return NextResponse.json({ error: "Bu sayfa fabrika kullanıcıları içindir" }, { status: 403 });
    }

    const sp = new URL(req.url).searchParams;
    const now = new Date();
    const yil = Number(sp.get("yil")) || now.getFullYear();
    const ay = Number(sp.get("ay")) || now.getMonth() + 1;
    if (!Number.isInteger(yil) || !Number.isInteger(ay) || ay < 1 || ay > 12) {
      return NextResponse.json({ error: "Geçersiz dönem" }, { status: 400 });
    }

    const projectIds = await getFactoryProjectIds(session!.user.id);
    const projects = await prisma.project.findMany({
      where: { id: { in: projectIds }, organizationId: session!.user.organizationId ?? "__yok__" },
      select: {
        id: true,
        ad: true,
        factoryApprovals: {
          where: { yil, ay },
          select: { durum: true, not: true, userName: true, updatedAt: true },
        },
      },
      orderBy: { ad: "asc" },
    });

    const result = await Promise.all(
      projects.map(async (p) => ({
        id: p.id,
        ad: p.ad,
        ozet: await loadFactoryMonth(p.id, yil, ay),
        onay: p.factoryApprovals[0] ?? null,
      }))
    );

    return NextResponse.json({ yil, ay, projects: result });
  } catch (error) {
    console.error("Factory portal GET error:", error);
    return NextResponse.json({ error: "Veriler alınamadı" }, { status: 500 });
  }
}
