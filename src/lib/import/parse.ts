// Excel hücre değerlerini okumak için yardımcılar (veritabanından bağımsız, test edilebilir).

/** exceljs hücre değeri → düz değer (zengin metin, köprü, formül sonucu çözülür) */
export function cellToPlain(value: unknown): string | number | boolean | Date | null {
  if (value == null) return null;
  if (value instanceof Date || typeof value === "number" || typeof value === "boolean") return value;
  if (typeof value === "string") return value;
  if (typeof value === "object") {
    const v = value as Record<string, unknown>;
    if (Array.isArray(v.richText)) {
      return (v.richText as { text?: string }[]).map((p) => p.text ?? "").join("");
    }
    if ("result" in v) return cellToPlain(v.result);
    if ("text" in v) return cellToPlain(v.text);
    if ("error" in v) return null;
  }
  return String(value);
}

/** Boşlukları toparlanmış metin; boşsa null */
export function cleanText(value: unknown): string | null {
  const plain = cellToPlain(value);
  if (plain == null) return null;
  if (plain instanceof Date) return plain.toISOString().slice(0, 10);
  const text = String(plain).replace(/\s+/g, " ").trim();
  return text === "" ? null : text;
}

const TR_FOLD: Record<string, string> = { ç: "c", ğ: "g", ı: "i", i̇: "i", ö: "o", ş: "s", ü: "u", â: "a", î: "i", û: "u" };

/** Eşleştirme anahtarı: küçük harf, Türkçe karakterler sadeleşir, noktalama/boşluk farkı yok sayılır.
 *  "Körfez Turizm A.Ş." ≡ "korfez turizm as" */
export function matchKey(value: string): string {
  return value
    .toLocaleLowerCase("tr-TR")
    .replace(/i̇|[çğıöşüâîû]/g, (ch) => TR_FOLD[ch] ?? ch)
    .replace(/[.'’]/g, "") // "A.Ş." ≡ "AŞ"
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Plaka karşılaştırma anahtarı: büyük harf, boşluksuz ("41 p 0312" ≡ "41P0312") */
export function plakaKey(value: string): string {
  return value.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

/** Plaka kayıt biçimi: büyük harf, tek boşluk */
export function formatPlaka(value: string): string {
  return value.toUpperCase().replace(/\s+/g, " ").trim();
}

/**
 * Sayı okur: Excel sayısı ya da Türkçe/İngilizce yazım ("1.250,50", "1250.5", "₺ 950", "950 TL").
 * Boşsa null, okunamazsa NaN.
 */
export function parseNumber(value: unknown): number | null {
  const plain = cellToPlain(value);
  if (plain == null) return null;
  if (typeof plain === "number") return plain;
  if (plain instanceof Date || typeof plain === "boolean") return NaN;
  let s = plain.replace(/[₺\s]|TL|tl/g, "");
  if (s === "") return null;
  const hasDot = s.includes(".");
  const hasComma = s.includes(",");
  if (hasDot && hasComma) {
    // Son ayraç ondalıktır
    s = s.lastIndexOf(",") > s.lastIndexOf(".") ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
  } else if (hasComma) {
    s = s.replace(",", ".");
  } else if (hasDot && (s.match(/\./g)?.length ?? 0) > 1) {
    s = s.replace(/\./g, ""); // 1.250.000
  } else if (hasDot && /^\d{1,3}\.\d{3}$/.test(s)) {
    s = s.replace(".", ""); // 1.250 → bin ayracı
  }
  const n = Number(s);
  return Number.isFinite(n) ? n : NaN;
}

const DAY = 24 * 60 * 60 * 1000;
const EXCEL_EPOCH = Date.UTC(1899, 11, 30);

/**
 * Tarih okur (UTC gece yarısı): Excel tarih hücresi, Excel seri numarası,
 * "31.12.2026", "31/12/2026", "2026-12-31". Boşsa null, okunamazsa "invalid".
 */
export function parseDate(value: unknown): Date | null | "invalid" {
  const plain = cellToPlain(value);
  if (plain == null) return null;
  if (plain instanceof Date) {
    if (isNaN(plain.getTime())) return "invalid";
    return new Date(Date.UTC(plain.getUTCFullYear(), plain.getUTCMonth(), plain.getUTCDate()));
  }
  if (typeof plain === "number") {
    if (plain < 1 || plain > 100000) return "invalid";
    return new Date(EXCEL_EPOCH + Math.floor(plain) * DAY);
  }
  const s = String(plain).trim();
  if (s === "") return null;
  let y: number, m: number, d: number;
  let match = s.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
  if (match) {
    [d, m, y] = [Number(match[1]), Number(match[2]), Number(match[3])];
  } else if ((match = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/))) {
    [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])];
  } else {
    return "invalid";
  }
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return "invalid";
  return date;
}
