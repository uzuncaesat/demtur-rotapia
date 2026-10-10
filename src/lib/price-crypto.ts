import { createCipheriv, createDecipheriv, randomBytes } from "crypto";

const VERSION = "v1";
const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 12;

// .env.example placeholder veya zayıf/öngörülebilir değerler
const WEAK_KEYS = new Set([
  "0000000000000000000000000000000000000000000000000000000000000000",
  "0000000000000000000000000000000000000000000000000000000000000001",
  "1111111111111111111111111111111111111111111111111111111111111111",
  "deadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeef",
]);

function getEncryptionKey(): Buffer {
  const raw = process.env.PRICE_ENCRYPTION_KEY;
  if (!raw || raw.trim() === "") {
    throw new Error(
      "PRICE_ENCRYPTION_KEY tanımlı değil. Üretmek için: npx tsx scripts/generate-price-key.ts"
    );
  }

  const normalized = raw.toLowerCase();
  if (WEAK_KEYS.has(normalized) || /^0+1?$/.test(normalized) || /^(.)\1{63}$/.test(normalized)) {
    throw new Error(
      "PRICE_ENCRYPTION_KEY zayıf/placeholder değer içeriyor. Gerçek bir anahtar üretin: npx tsx scripts/generate-price-key.ts"
    );
  }

  if (/^[0-9a-fA-F]{64}$/.test(raw)) {
    return Buffer.from(raw, "hex");
  }

  const buf = Buffer.from(raw, "base64");
  if (buf.length !== 32) {
    throw new Error(
      "PRICE_ENCRYPTION_KEY 32 byte olmalı (hex 64 karakter veya base64)."
    );
  }
  return buf;
}

/** Plaintext sayı mı (migration öncesi legacy değerler) */
export function isLegacyPlainPrice(value: string | null | undefined): boolean {
  if (value == null || value === "") return false;
  return !value.startsWith(`${VERSION}:`);
}

export function encryptPrice(value: number): string {
  if (!Number.isFinite(value)) {
    throw new Error("Geçersiz fiyat değeri");
  }
  const key = getEncryptionKey();
  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv(ALGORITHM, key, iv);
  const plaintext = value.toString();
  const encrypted = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return `${VERSION}:${iv.toString("base64")}:${tag.toString("base64")}:${encrypted.toString("base64")}`;
}

export function decryptPrice(
  ciphertext: string | null | undefined
): number | null {
  if (ciphertext == null || ciphertext === "") return null;

  if (isLegacyPlainPrice(ciphertext)) {
    const parsed = parseFloat(ciphertext);
    return Number.isFinite(parsed) ? parsed : null;
  }

  const parts = ciphertext.split(":");
  if (parts.length !== 4 || parts[0] !== VERSION) {
    throw new Error("Geçersiz şifreli fiyat formatı");
  }

  const [, ivB64, tagB64, dataB64] = parts;
  const key = getEncryptionKey();
  const iv = Buffer.from(ivB64, "base64");
  const tag = Buffer.from(tagB64, "base64");
  const data = Buffer.from(dataB64, "base64");

  const decipher = createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(tag);
  const decrypted = Buffer.concat([decipher.update(data), decipher.final()]);
  const parsed = parseFloat(decrypted.toString("utf8"));
  if (!Number.isFinite(parsed)) {
    throw new Error("Şifre çözüldü ancak fiyat sayı değil");
  }
  return parsed;
}

export function generatePriceEncryptionKey(): string {
  return randomBytes(32).toString("hex");
}
