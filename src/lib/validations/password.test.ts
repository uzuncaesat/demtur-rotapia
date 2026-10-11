import { describe, expect, it } from "vitest";
import { passwordSchema } from "./password";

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
