// "Şifremi unuttum": e-postayla gönderilen 6 haneli kod. Kodun kendisi saklanmaz, yalnızca özeti.
import { createHash, randomInt, timingSafeEqual } from "crypto";
import { z } from "zod";
import { passwordSchema } from "@/lib/validations/password";
import { BRAND_NAME } from "@/lib/brand";

export const RESET_CODE_TTL_MINUTES = 15;
export const RESET_MAX_ATTEMPTS = 5;
/** Aynı hesap için yeni kod en erken bu kadar saniye sonra gönderilir (e-posta bombardımanına karşı) */
export const RESET_RESEND_COOLDOWN_SECONDS = 60;
/** 24 saatte en fazla bu kadar kod: 5 kod × 5 deneme = günde en çok 25 tahmin (1.000.000 olasılıkta) */
export const RESET_MAX_REQUESTS_PER_DAY = 5;

/** Hesabın var olup olmadığını belli etmeyen ortak yanıt */
export const RESET_REQUEST_MESSAGE =
  "Bu e-posta sistemde kayıtlıysa 6 haneli bir kod gönderildi. Gelen kutunuzu (ve gereksiz klasörünü) kontrol edin.";
export const RESET_INVALID_CODE_MESSAGE = "Kod hatalı veya süresi dolmuş. Yeni kod isteyebilirsiniz.";

export function generateResetCode(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, "0");
}

/** Kod özeti: kullanıcıya bağlı (aynı kod farklı kullanıcıda farklı özet verir) */
export function hashResetCode(userId: string, code: string): string {
  return createHash("sha256").update(`rotapia-reset:${userId}:${code}`).digest("hex");
}

/**
 * Yeni kod gönderilebilir mi? 60 sn bekleme + 24 saatte en fazla RESET_MAX_REQUESTS_PER_DAY kod.
 * Sayaç, son istekten 24 saat geçince sıfırlanır. İzin verilirse kaydedilecek yeni sayaç döner.
 */
export function canRequestNewCode(
  resetRequestedAt: Date | null | undefined,
  resetRequestCount: number,
  now = new Date()
): { allowed: boolean; nextCount: number } {
  if (!resetRequestedAt) return { allowed: true, nextCount: 1 };
  const elapsed = now.getTime() - resetRequestedAt.getTime();
  if (elapsed >= 24 * 60 * 60 * 1000) return { allowed: true, nextCount: 1 };
  if (elapsed < RESET_RESEND_COOLDOWN_SECONDS * 1000 || resetRequestCount >= RESET_MAX_REQUESTS_PER_DAY) {
    return { allowed: false, nextCount: resetRequestCount };
  }
  return { allowed: true, nextCount: resetRequestCount + 1 };
}

export type ResetCodeCheck = "ok" | "wrong" | "invalid";

/**
 * Kod kontrolü. "wrong": deneme hakkı düşülür; "invalid": kod yok / süresi dolmuş / hak bitmiş.
 */
export function checkResetCode(
  user: { id: string; resetCodeHash: string | null; resetCodeExpires: Date | null; resetCodeAttempts: number },
  code: string,
  now = new Date()
): ResetCodeCheck {
  if (!user.resetCodeHash || !user.resetCodeExpires) return "invalid";
  if (user.resetCodeExpires <= now) return "invalid";
  if (user.resetCodeAttempts >= RESET_MAX_ATTEMPTS) return "invalid";
  const expected = Buffer.from(user.resetCodeHash, "hex");
  const actual = Buffer.from(hashResetCode(user.id, code), "hex");
  return expected.length === actual.length && timingSafeEqual(expected, actual) ? "ok" : "wrong";
}

export const resetRequestSchema = z.object({
  email: z.string().trim().email("Geçerli bir e-posta girin"),
});

/** Yalnızca kod kontrolü (kod ekranı otomatik doğrular; şifre sonraki adımda) */
export const resetVerifySchema = z.object({
  email: z.string().trim().email("Geçerli bir e-posta girin"),
  kod: z.string().trim().regex(/^\d{6}$/, "Kod 6 haneli olmalı"),
});

export const resetConfirmSchema = z
  .object({
    email: z.string().trim().email("Geçerli bir e-posta girin"),
    kod: z.string().trim().regex(/^\d{6}$/, "Kod 6 haneli olmalı"),
    yeniSifre: passwordSchema,
    yeniSifreTekrar: z.string(),
  })
  .refine((d) => d.yeniSifre === d.yeniSifreTekrar, {
    message: "Yeni şifreler eşleşmiyor",
    path: ["yeniSifreTekrar"],
  });

export function resetCodeEmailHtml(code: string, name: string): string {
  return `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 520px; margin: 0 auto; padding: 20px;">
      <div style="background: linear-gradient(135deg, #0b3d45 0%, #2fa0a4 100%); color: white; padding: 24px; border-radius: 12px 12px 0 0; text-align: center;">
        <h1 style="margin: 0; font-size: 20px;">${BRAND_NAME}</h1>
        <p style="margin: 4px 0 0; opacity: 0.8; font-size: 13px;">Şifre sıfırlama</p>
      </div>
      <div style="border: 1px solid #e2e8f0; border-top: none; padding: 24px; border-radius: 0 0 12px 12px;">
        <p style="margin: 0 0 16px; font-size: 14px; color: #334155;">Merhaba ${name.replace(/</g, "&lt;")},</p>
        <p style="margin: 0 0 16px; font-size: 14px; color: #334155;">Şifrenizi sıfırlamak için giriş ekranına şu kodu girin:</p>
        <p style="margin: 0 0 16px; text-align: center; font-size: 32px; font-weight: 700; letter-spacing: 8px; color: #0f172a;">${code}</p>
        <p style="margin: 0; font-size: 13px; color: #64748b;">
          Kod ${RESET_CODE_TTL_MINUTES} dakika geçerlidir. Bu isteği siz yapmadıysanız bu e-postayı yok sayın; şifreniz değişmez.
        </p>
      </div>
      <p style="text-align: center; color: #94a3b8; font-size: 11px; margin-top: 16px;">
        Bu e-posta ${BRAND_NAME} tarafından otomatik olarak gönderilmiştir.
      </p>
    </div>
  `;
}
