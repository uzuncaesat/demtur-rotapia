import { describe, expect, it } from "vitest";
import { applyPriceChange, bulkPriceSchema } from "./bulk-price";

describe("applyPriceChange", () => {
  it("yüzde zam ve kuruşa yuvarlama", () => {
    expect(applyPriceChange(950, "yuzde", 8, 0)).toBe(1026);
    expect(applyPriceChange(333.33, "yuzde", 10, 0)).toBe(366.66);
  });

  it("yüzde indirim", () => {
    expect(applyPriceChange(1000, "yuzde", -5, 0)).toBe(950);
  });

  it("sabit tutar ekleme", () => {
    expect(applyPriceChange(950, "tutar", 75, 0)).toBe(1025);
  });

  it("en yakın 5 / 10 ₺'ye yuvarlar", () => {
    expect(applyPriceChange(950, "yuzde", 7, 5)).toBe(1015); // 1016,5 → 1015
    expect(applyPriceChange(950, "yuzde", 7, 10)).toBe(1020);
    expect(applyPriceChange(1180, "yuzde", 7.5, 1)).toBe(1269); // 1268,5 → 1269
  });

  it("negatif fiyat üretmez", () => {
    expect(applyPriceChange(100, "tutar", -500, 0)).toBe(0);
  });
});

describe("bulkPriceSchema", () => {
  it("geçerli isteği kabul eder, 0 değişimi ve geçersiz yuvarlamayı reddeder", () => {
    const ok = { projectIds: ["p1"], hedef: "ikisi", tip: "yuzde", deger: 8, yuvarlama: 5 };
    expect(bulkPriceSchema.safeParse(ok).success).toBe(true);
    expect(bulkPriceSchema.safeParse({ ...ok, deger: 0 }).success).toBe(false);
    expect(bulkPriceSchema.safeParse({ ...ok, yuvarlama: 3 }).success).toBe(false);
    expect(bulkPriceSchema.safeParse({ ...ok, projectIds: [] }).success).toBe(false);
  });
});
