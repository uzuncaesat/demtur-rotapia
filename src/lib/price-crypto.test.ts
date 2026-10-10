import { afterEach, describe, expect, it } from "vitest";
import { decryptPrice, encryptPrice, generatePriceEncryptionKey, isLegacyPlainPrice } from "./price-crypto";

const TEST_KEY = process.env.PRICE_ENCRYPTION_KEY!;

afterEach(() => {
  process.env.PRICE_ENCRYPTION_KEY = TEST_KEY;
});

describe("price-crypto", () => {
  it("şifreler ve aynı değeri geri çözer", () => {
    for (const value of [0, 1400, 1825.5, 1234567.89]) {
      const enc = encryptPrice(value);
      expect(enc.startsWith("v1:")).toBe(true);
      // Şifreli veri kısmı düz metin değil
      const data = Buffer.from(enc.split(":")[3], "base64").toString("utf8");
      expect(data).not.toBe(String(value));
      expect(decryptPrice(enc)).toBe(value);
    }
  });

  it("aynı değer her seferinde farklı şifrelenir (rastgele IV)", () => {
    expect(encryptPrice(100)).not.toBe(encryptPrice(100));
  });

  it("eski düz sayı değerlerini (migration öncesi) okur", () => {
    expect(isLegacyPlainPrice("1400")).toBe(true);
    expect(decryptPrice("1400")).toBe(1400);
    expect(decryptPrice(null)).toBeNull();
    expect(decryptPrice("")).toBeNull();
  });

  it("farklı anahtarla çözmeye çalışınca hata verir (sessizce yanlış fiyat dönmez)", () => {
    const enc = encryptPrice(1400);
    process.env.PRICE_ENCRYPTION_KEY = generatePriceEncryptionKey();
    expect(() => decryptPrice(enc)).toThrow();
  });

  it("değiştirilmiş şifreli metni reddeder (GCM bütünlük kontrolü)", () => {
    const enc = encryptPrice(1400);
    const parts = enc.split(":");
    const data = Buffer.from(parts[3], "base64");
    data[0] ^= 0xff;
    parts[3] = data.toString("base64");
    expect(() => decryptPrice(parts.join(":"))).toThrow();
  });

  it("anahtar yoksa veya zayıfsa çalışmaz", () => {
    process.env.PRICE_ENCRYPTION_KEY = "";
    expect(() => encryptPrice(1)).toThrow(/tanımlı değil/);
    process.env.PRICE_ENCRYPTION_KEY = "0".repeat(64);
    expect(() => encryptPrice(1)).toThrow(/zayıf/);
  });

  it("sonlu olmayan fiyatı şifrelemez", () => {
    expect(() => encryptPrice(Number.NaN)).toThrow();
    expect(() => encryptPrice(Number.POSITIVE_INFINITY)).toThrow();
  });
});
