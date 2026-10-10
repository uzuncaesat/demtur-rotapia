export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { requireAdminAuth, getOrgId, handleOrgError } from "@/lib/api-auth";
import { prisma } from "@/lib/prisma";

// GET - Kullanıcının kendi organizasyonu (platform yöneticisi rolü yok)
export async function GET() {
  try {
    const { session, error } = await requireAdminAuth();
    if (error) return error;

    const organizations = await prisma.organization.findMany({
      where: { id: getOrgId(session!) },
      include: {
        _count: {
          select: {
            users: true,
            vehicles: true,
            projects: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json(organizations);
  } catch (error) {
    const orgError = handleOrgError(error);
    if (orgError) return orgError;
    console.error("Organizations GET error:", error);
    return NextResponse.json({ error: "Sunucu hatası" }, { status: 500 });
  }
}

// POST - Kapalı: organizasyon oluşturma yalnızca kayıt akışı (/api/register) ile yapılır
export async function POST() {
  return NextResponse.json(
    { error: "Bu işlem desteklenmiyor" },
    { status: 403 }
  );
}
