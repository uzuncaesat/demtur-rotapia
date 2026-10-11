import { z } from "zod";

// Ortak şifre politikası (yeni şifreler için; mevcut şifreler etkilenmez)
export const PASSWORD_MIN_LENGTH = 10;
export const PASSWORD_HINT = `En az ${PASSWORD_MIN_LENGTH} karakter, harf ve rakam içermeli`;

export const passwordSchema = z
  .string()
  .min(PASSWORD_MIN_LENGTH, `Şifre en az ${PASSWORD_MIN_LENGTH} karakter olmalıdır`)
  .max(128, "Şifre en fazla 128 karakter olabilir")
  .regex(/[A-Za-zÇĞİÖŞÜçğıöşü]/, "Şifre en az bir harf içermelidir")
  .regex(/[0-9]/, "Şifre en az bir rakam içermelidir");

// Kullanıcının kendi şifresini değiştirmesi (Hesabım)
export const changePasswordSchema = z
  .object({
    mevcutSifre: z.string().min(1, "Mevcut şifrenizi girin"),
    yeniSifre: passwordSchema,
    yeniSifreTekrar: z.string(),
  })
  .refine((d) => d.yeniSifre === d.yeniSifreTekrar, {
    message: "Yeni şifreler eşleşmiyor",
    path: ["yeniSifreTekrar"],
  })
  .refine((d) => d.yeniSifre !== d.mevcutSifre, {
    message: "Yeni şifre mevcut şifreyle aynı olamaz",
    path: ["yeniSifre"],
  });

export type ChangePasswordFormData = z.infer<typeof changePasswordSchema>;
