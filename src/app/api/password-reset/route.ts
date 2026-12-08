export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { ZodError } from "zod";
import { prisma } from "@/lib/prisma";
import { sendEmail } from "@/lib/email";
import { checkRateLimit } from "@/lib/rate-limit";
import { BRAND_NAME } from "@/lib/brand";
import {
  RESET_CODE_TTL_MINUTES,
  RESET_INVALID_CODE_MESSAGE,
  RESET_MAX_ATTEMPTS,
  RESET_REQUEST_MESSAGE,
  canRequestNewCode,
  checkResetCode,
  generateResetCode,
  hashResetCode,
  resetCodeEmailHtml,
  resetConfirmSchema,
  resetRequestSchema,
  resetVerifySchema,
} from "@/lib/password-reset";

// "Şifremi unuttum" — giriş gerektirmez (middleware'de açık).
//   { action: "request", email }                                   → e-postaya 6 haneli kod
//   { action: "verify", email, kod }                               → yalnızca kodu kontrol eder (kod ekranı)
//   { action: "confirm", email, kod, yeniSifre, yeniSifreTekrar }  → kodu tekrar kontrol edip şifreyi değiştirir
// Yanıtlar hesabın var olup olmadığını belli etmez.

function findUserByEmail(email: string) {
  return prisma.user.findFirst({
    where: { email: { equals: email, mode: "insensitive" } },
    select: {
      id: true,
      email: true,
      name: true,
      organizationId: true,
      resetCodeHash: true,
      resetCodeExpires: true,
      resetCodeAttempts: true,
      resetRequestedAt: true,
      resetRequestCount: true,
    },
  });
}

type ResetUser = NonNullable<Awaited<ReturnType<typeof findUserByEmail>>>;

/** Kod geçersiz/hatalıysa hata yanıtı (hatalıda deneme hakkı düşülür); geçerliyse null */
async function rejectInvalidCode(user: ResetUser | null, kod: string) {
  const result = user ? checkResetCode(user, kod) : "invalid";
  if (!user || result === "invalid") {
    return NextResponse.json({ error: RESET_INVALID_CODE_MESSAGE }, { status: 400 });
  }
  if (result === "wrong") {
    const attempts = user.resetCodeAttempts + 1;
    await prisma.user.update({
      where: { id: user.id },
      // Hak bitince kod tamamen geçersiz kılınır
      data:
        attempts >= RESET_MAX_ATTEMPTS
          ? { resetCodeHash: null, resetCodeExpires: null, resetCodeAttempts: 0 }
          : { resetCodeAttempts: attempts },
    });
    const left = RESET_MAX_ATTEMPTS - attempts;
    return NextResponse.json(
      {
        error:
          left > 0 ? `Kod hatalı. ${left} deneme hakkınız kaldı.` : "Kod hatalı. Deneme hakkınız bitti; yeni kod isteyin.",
      },
      { status: 400 }
    );
  }
  return null;
}

export async function POST(req: NextRequest) {
  try {
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
    const limited = await checkRateLimit(`password-reset:${ip}`);
    if (limited) return limited;

    const body = await req.json().catch(() => null);

    if (body?.action === "request") {
      if (!process.env.RESEND_API_KEY) {
        return NextResponse.json(
          { error: "Bu kurulumda e-posta gönderimi ayarlı değil. Şifrenizi firma yöneticiniz sıfırlayabilir." },
          { status: 503 }
        );
      }
      const { email } = resetRequestSchema.parse(body);
      const user = await findUserByEmail(email);

      const gate = user ? canRequestNewCode(user.resetRequestedAt, user.resetRequestCount) : null;
      if (user && gate?.allowed) {
        const code = generateResetCode();
        const now = new Date();
        await prisma.user.update({
          where: { id: user.id },
          data: {
            resetCodeHash: hashResetCode(user.id, code),
            resetCodeExpires: new Date(now.getTime() + RESET_CODE_TTL_MINUTES * 60_000),
            resetCodeAttempts: 0,
            resetRequestedAt: now,
            resetRequestCount: gate.nextCount,
          },
        });
        const sent = await sendEmail({
          to: user.email,
          subject: `${BRAND_NAME} şifre sıfırlama kodu`,
          html: resetCodeEmailHtml(code, user.name),
          text: `${BRAND_NAME} şifre sıfırlama kodunuz: ${code} (${RESET_CODE_TTL_MINUTES} dakika geçerli). Bu isteği siz yapmadıysanız yok sayın.`,
        });
        if (!sent.success) console.error("Password reset email failed:", sent.error);
      } else {
        // Hesap yoksa da yanıt süresi benzer olsun (zamanlamadan hesap varlığı anlaşılmasın)
        await new Promise((r) => setTimeout(r, 400 + Math.random() * 400));
      }

      return NextResponse.json({ message: RESET_REQUEST_MESSAGE });
    }

    if (body?.action === "verify") {
      const data = resetVerifySchema.parse(body);
      const rejected = await rejectInvalidCode(await findUserByEmail(data.email), data.kod);
      return rejected ?? NextResponse.json({ success: true });
    }

    if (body?.action === "confirm") {
      const data = resetConfirmSchema.parse(body);
      const user = await findUserByEmail(data.email);
      const rejected = await rejectInvalidCode(user, data.kod);
      if (rejected || !user) return rejected!;

      await prisma.user.update({
        where: { id: user.id },
        data: {
          password: await bcrypt.hash(data.yeniSifre, 10),
          resetCodeHash: null,
          resetCodeExpires: null,
          resetCodeAttempts: 0,
          failedLoginAttempts: 0,
          lockedUntil: null,
          emailVerified: true, // e-postaya gelen kodu bildi
        },
      });

      // Oturum olmadığı için işlem geçmişine doğrudan yazılır (şifre yazılmaz)
      if (user.organizationId) {
        await prisma.auditLog
          .create({
            data: {
              action: "UPDATE",
              entity: "USER",
              entityId: user.id,
              summary: `${user.email} şifresini e-posta koduyla sıfırladı`,
              userId: user.id,
              userName: user.name || user.email,
              organizationId: user.organizationId,
            },
          })
          .catch((e) => console.error("Audit log error:", e));
      }

      return NextResponse.json({ success: true });
    }

    return NextResponse.json({ error: "Geçersiz işlem" }, { status: 400 });
  } catch (error) {
    if (error instanceof ZodError) {
      return NextResponse.json({ error: error.errors[0]?.message ?? "Geçersiz veri" }, { status: 400 });
    }
    console.error("Password reset POST error:", error);
    return NextResponse.json({ error: "İşlem başarısız" }, { status: 500 });
  }
}
