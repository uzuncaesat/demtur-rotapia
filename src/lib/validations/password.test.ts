import { describe, expect, it } from "vitest";
import { changePasswordSchema, passwordSchema } from "./password";

describe("passwordSchema", () => {
  it("kurala uyan şifreyi kabul eder", () => {
    expect(passwordSchema.safeParse("Servis2026guvenli").success).toBe(true);
    expect(passwordSchema.safeParse("şoförbey2026").success).toBe(true);
  });

  it("kısa, rakamsız veya harfsiz şifreyi reddeder", () => {
    expect(passwordSchema.safeParse("admin123").success).toBe(false); // 8 karakter
    expect(passwordSchema.safeParse("sadeceharfler").success).toBe(false);
    expect(passwordSchema.safeParse("1234567890").success).toBe(false);
  });
});

const ok = { mevcutSifre: "eskiSifre123", yeniSifre: "yeniSifre456", yeniSifreTekrar: "yeniSifre456" };

describe("changePasswordSchema", () => {
  it("geçerli değişikliği kabul eder", () => {
    expect(changePasswordSchema.safeParse(ok).success).toBe(true);
  });

  it("tekrar eşleşmezse reddeder", () => {
    const r = changePasswordSchema.safeParse({ ...ok, yeniSifreTekrar: "baska456abc" });
    expect(r.success).toBe(false);
    expect(r.error?.errors[0].path).toEqual(["yeniSifreTekrar"]);
  });

  it("yeni şifre eskisiyle aynıysa reddeder", () => {
    const r = changePasswordSchema.safeParse({ ...ok, yeniSifre: ok.mevcutSifre, yeniSifreTekrar: ok.mevcutSifre });
    expect(r.success).toBe(false);
    expect(r.error?.errors[0].path).toEqual(["yeniSifre"]);
  });

  it("şifre politikasını uygular (rakamsız / kısa)", () => {
    expect(changePasswordSchema.safeParse({ ...ok, yeniSifre: "sadeceharf", yeniSifreTekrar: "sadeceharf" }).success).toBe(false);
    expect(changePasswordSchema.safeParse({ ...ok, yeniSifre: "kisa1", yeniSifreTekrar: "kisa1" }).success).toBe(false);
  });
});
