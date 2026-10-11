import { describe, expect, it } from "vitest";
import {
  RESET_MAX_ATTEMPTS,
  RESET_MAX_REQUESTS_PER_DAY,
  canRequestNewCode,
  checkResetCode,
  generateResetCode,
  hashResetCode,
  resetConfirmSchema,
} from "./password-reset";

const now = new Date("2026-10-12T10:00:00Z");
const future = new Date("2026-10-12T10:10:00Z");
const past = new Date("2026-10-12T09:59:00Z");

function user(code: string, extra: Partial<{ resetCodeExpires: Date | null; resetCodeAttempts: number }> = {}) {
  return { id: "u1", resetCodeHash: hashResetCode("u1", code), resetCodeExpires: future, resetCodeAttempts: 0, ...extra };
}

describe("password reset", () => {
  it("6 haneli kod üretir", () => {
    for (let i = 0; i < 50; i++) expect(generateResetCode()).toMatch(/^\d{6}$/);
  });

  it("özet kullanıcıya bağlıdır; kodun kendisi saklanmaz", () => {
    expect(hashResetCode("u1", "123456")).not.toBe(hashResetCode("u2", "123456"));
    expect(hashResetCode("u1", "123456")).not.toContain("123456");
  });

  it("doğru kod ok, yanlış kod wrong", () => {
    expect(checkResetCode(user("123456"), "123456", now)).toBe("ok");
    expect(checkResetCode(user("123456"), "654321", now)).toBe("wrong");
  });

  it("süresi dolmuş, hakkı bitmiş veya hiç istenmemiş kod geçersiz", () => {
    expect(checkResetCode(user("123456", { resetCodeExpires: past }), "123456", now)).toBe("invalid");
    expect(checkResetCode(user("123456", { resetCodeAttempts: RESET_MAX_ATTEMPTS }), "123456", now)).toBe("invalid");
    expect(checkResetCode({ id: "u1", resetCodeHash: null, resetCodeExpires: null, resetCodeAttempts: 0 }, "123456", now)).toBe("invalid");
  });

  it("yeni kod: 60 sn bekleme ve günde en fazla 5 kod", () => {
    const ago = (ms: number) => new Date(now.getTime() - ms);
    expect(canRequestNewCode(null, 0, now)).toEqual({ allowed: true, nextCount: 1 });
    expect(canRequestNewCode(ago(30_000), 1, now).allowed).toBe(false);
    expect(canRequestNewCode(ago(61_000), 1, now)).toEqual({ allowed: true, nextCount: 2 });
    expect(canRequestNewCode(ago(61_000), RESET_MAX_REQUESTS_PER_DAY, now).allowed).toBe(false);
    expect(canRequestNewCode(ago(25 * 3600_000), RESET_MAX_REQUESTS_PER_DAY, now)).toEqual({ allowed: true, nextCount: 1 });
  });

  it("onay şeması: kod 6 hane, şifre politikası ve eşleşme", () => {
    const ok = { email: "a@b.com", kod: "012345", yeniSifre: "YeniSifre2026", yeniSifreTekrar: "YeniSifre2026" };
    expect(resetConfirmSchema.safeParse(ok).success).toBe(true);
    expect(resetConfirmSchema.safeParse({ ...ok, kod: "12345" }).success).toBe(false);
    expect(resetConfirmSchema.safeParse({ ...ok, yeniSifreTekrar: "Baska2026xx" }).success).toBe(false);
    expect(resetConfirmSchema.safeParse({ ...ok, yeniSifre: "kisa1", yeniSifreTekrar: "kisa1" }).success).toBe(false);
  });
});
