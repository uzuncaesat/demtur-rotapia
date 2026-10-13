export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { ZodError } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/api-auth";
import { changePasswordSchema } from "@/lib/validations/password";
import { checkRateLimit } from "@/lib/rate-limit";
import { logAudit } from "@/lib/audit";

// POST - Giriş yapmış kullanıcı kendi şifresini değiştirir (tedarikçi portalı dahil).
// { mevcutSifre, yeniSifre, yeniSifreTekrar }
export async function POST(req: NextRequest) {
  try {
    const { session, error } = await requireAuth({ allowSupplier: true, allowFactory: true });
    if (error) return error;

    const limited = await checkRateLimit(`change-password:${session!.user.id}`);
    if (limited) return limited;

    const data = changePasswordSchema.parse(await req.json());

    const user = await prisma.user.findUnique({
      where: { id: session!.user.id },
      select: { id: true, email: true, password: true },
    });
    if (!user) {
      // Oturum (JWT) silinmiş/yeniden oluşturulmuş bir hesaba ait
      return NextResponse.json(
        { error: "Oturumunuz geçersiz. Lütfen çıkış yapıp tekrar giriş yapın." },
        { status: 401 }
      );
    }

    if (!(await bcrypt.compare(data.mevcutSifre, user.password))) {
      return NextResponse.json(
        { error: "Mevcut şifre yanlış", details: [{ path: ["mevcutSifre"], message: "Mevcut şifre yanlış" }] },
        { status: 400 }
      );
    }

    await prisma.user.update({
      where: { id: user.id },
      data: { password: await bcrypt.hash(data.yeniSifre, 10), failedLoginAttempts: 0, lockedUntil: null },
    });

    // Şifrenin kendisi log'a yazılmaz
    await logAudit(session, {
      action: "UPDATE",
      entity: "USER",
      entityId: user.id,
      summary: `${user.email} kendi şifresini değiştirdi`,
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof ZodError) {
      return NextResponse.json(
        { error: error.errors[0]?.message ?? "Geçersiz veri", details: error.errors },
        { status: 400 }
      );
    }
    console.error("Account password POST error:", error);
    return NextResponse.json({ error: "Şifre değiştirilemedi" }, { status: 500 });
  }
}
