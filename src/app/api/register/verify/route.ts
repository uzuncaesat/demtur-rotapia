import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { MAX_VERIFICATION_ATTEMPTS } from "@/lib/login-lockout";
import { isRegistrationOpen } from "@/lib/registration";
import { z } from "zod";

const verifySchema = z.object({
  email: z.string().email(),
  code: z.string().length(6),
});

export async function POST(req: NextRequest) {
  try {
    if (!isRegistrationOpen()) {
      return NextResponse.json({ error: "Kayıt şu anda kapalı" }, { status: 403 });
    }

    const body = await req.json();
    const { email, code } = verifySchema.parse(body);

    const user = await prisma.user.findUnique({
      where: { email },
      select: {
        id: true,
        emailVerified: true,
        verificationCode: true,
        verificationExpires: true,
        verificationAttempts: true,
      },
    });

    if (!user) {
      return NextResponse.json(
        { error: "Kullanıcı bulunamadı" },
        { status: 404 }
      );
    }

    if (user.emailVerified) {
      return NextResponse.json({ success: true, alreadyVerified: true });
    }

    if (!user.verificationCode || !user.verificationExpires) {
      return NextResponse.json(
        { error: "Doğrulama kodu bulunamadı" },
        { status: 400 }
      );
    }

    if (new Date() > user.verificationExpires) {
      return NextResponse.json(
        { error: "Doğrulama kodunun süresi dolmuş. Yeni kod talep edin." },
        { status: 400 }
      );
    }

    if (user.verificationCode !== code) {
      // Brute-force koruması: art arda hatalı denemede kod geçersiz olur, yeni kod istenmeli
      const attempts = user.verificationAttempts + 1;
      const exhausted = attempts >= MAX_VERIFICATION_ATTEMPTS;
      await prisma.user.update({
        where: { id: user.id },
        data: exhausted
          ? // Kodu silmek yerine süresini doldur: kod alanı dolu kaldıkça doğrulanmamış hesap giriş yapamaz
            { verificationAttempts: 0, verificationExpires: new Date(0) }
          : { verificationAttempts: attempts },
      });
      return NextResponse.json(
        {
          error: exhausted
            ? "Çok fazla hatalı deneme. Kod geçersiz oldu, lütfen yeni kod isteyin."
            : "Geçersiz doğrulama kodu",
        },
        { status: 400 }
      );
    }

    // E-posta doğrulandı
    await prisma.user.update({
      where: { id: user.id },
      data: {
        emailVerified: true,
        verificationCode: null,
        verificationExpires: null,
        verificationAttempts: 0,
      },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: error.errors[0].message },
        { status: 400 }
      );
    }
    console.error("Verify error:", error);
    return NextResponse.json(
      { error: "Doğrulama başarısız" },
      { status: 500 }
    );
  }
}
