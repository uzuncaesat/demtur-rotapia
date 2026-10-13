export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth, getOrgId, handleOrgError } from "@/lib/api-auth";

// GET - Fabrika portalından gelen aylık onay / itirazlar (iç kullanıcılar). ?yil=&ay=
export async function GET(req: NextRequest) {
  try {
    const { session, error } = await requireAuth();
    if (error) return error;

    const sp = new URL(req.url).searchParams;
    const yil = Number(sp.get("yil"));
    const ay = Number(sp.get("ay"));
    if (!Number.isInteger(yil) || !Number.isInteger(ay) || ay < 1 || ay > 12) {
      return NextResponse.json({ error: "Geçerli yıl ve ay zorunludur" }, { status: 400 });
    }

    const items = await prisma.factoryApproval.findMany({
      where: { yil, ay, project: { organizationId: getOrgId(session!) } },
      select: {
        durum: true,
        not: true,
        userName: true,
        updatedAt: true,
        project: { select: { id: true, ad: true } },
      },
      orderBy: { project: { ad: "asc" } },
    });
    return NextResponse.json(items);
  } catch (error) {
    const orgError = handleOrgError(error);
    if (orgError) return orgError;
    console.error("Factory approvals GET error:", error);
    return NextResponse.json({ error: "Fabrika onayları alınamadı" }, { status: 500 });
  }
}
