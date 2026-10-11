// Excel toplu aktarma: tür tanımları ve satır doğrulama (veritabanından bağımsız).
// API, mevcut kayıtları ImportContext olarak verir; burada yalnızca karar verilir.
import { z } from "zod";
import { cleanText, formatPlaka, matchKey, parseDate, parseNumber, plakaKey } from "./parse";

export const IMPORT_TIPLERI = ["tedarikci", "sofor", "arac", "guzergah"] as const;
export type ImportTip = (typeof IMPORT_TIPLERI)[number];

export function isImportTip(value: string): value is ImportTip {
  return (IMPORT_TIPLERI as readonly string[]).includes(value);
}

export interface ImportColumn {
  key: string;
  header: string;
  required?: boolean;
  example: string | number;
  note?: string;
  width?: number;
}

export interface ImportDefinition {
  baslik: string; // "Araçlar"
  tekil: string; // "araç"
  columns: ImportColumn[];
}

const DATE_NOTE = "GG.AA.YYYY (ör. 31.12.2026) veya Excel tarih hücresi";

export const IMPORT_DEFS: Record<ImportTip, ImportDefinition> = {
  tedarikci: {
    baslik: "Tedarikçiler",
    tekil: "tedarikçi",
    columns: [
      { key: "firmaAdi", header: "Firma adı", required: true, example: "Körfez Turizm Taşımacılık", width: 32 },
      { key: "vergiNo", header: "Vergi no", example: "1234567890" },
      { key: "vergiDairesi", header: "Vergi dairesi", example: "Körfez" },
      { key: "telefon", header: "Telefon", example: "0262 555 10 10" },
      { key: "email", header: "E-posta", example: "info@korfezturizm.com", width: 26 },
      { key: "adres", header: "Adres", example: "Körfez / Kocaeli", width: 30 },
    ],
  },
  sofor: {
    baslik: "Şoförler",
    tekil: "şoför",
    columns: [
      { key: "adSoyad", header: "Ad soyad", required: true, example: "Ahmet Yılmaz", width: 26 },
      { key: "telefon", header: "Telefon", example: "0532 555 10 10" },
      { key: "ehliyetSinifi", header: "Ehliyet sınıfı", example: "D1" },
      { key: "email", header: "E-posta", example: "ahmet@ornek.com", width: 26 },
    ],
  },
  arac: {
    baslik: "Araçlar",
    tekil: "araç",
    columns: [
      { key: "plaka", header: "Plaka", required: true, example: "41 ABC 123" },
      { key: "sahiplik", header: "Sahiplik", example: "Kiralık", note: "Kiralık veya Özmal (boşsa Kiralık)" },
      {
        key: "tedarikci",
        header: "Tedarikçi",
        example: "Körfez Turizm Taşımacılık",
        note: "Kiralık araçlarda zorunlu; sistemdeki firma adıyla aynı olmalı",
        width: 30,
      },
      { key: "marka", header: "Marka", example: "Mercedes" },
      { key: "model", header: "Model", example: "Sprinter" },
      { key: "kisiSayisi", header: "Kişi sayısı", example: 16 },
      {
        key: "sofor",
        header: "Şoför",
        example: "Ahmet Yılmaz",
        note: "Sistemde yoksa otomatik eklenir; bir şoför tek araca atanabilir",
        width: 24,
      },
      { key: "muayeneBitis", header: "Muayene bitiş", example: "31.12.2026", note: DATE_NOTE },
      { key: "sigortaBitis", header: "Sigorta bitiş", example: "15.03.2027", note: DATE_NOTE },
      { key: "koltukSigortasiBitis", header: "Koltuk sigortası bitiş", example: "15.03.2027", note: DATE_NOTE },
      { key: "ruhsatBitis", header: "Ruhsat bitiş", example: "", note: DATE_NOTE },
      { key: "calismaRuhsatiBitis", header: "Çalışma ruhsatı bitiş", example: "", note: DATE_NOTE },
    ],
  },
  guzergah: {
    baslik: "Güzergahlar",
    tekil: "güzergah",
    columns: [
      {
        key: "proje",
        header: "Proje",
        required: true,
        example: "Delta Otomotiv – Gebze",
        note: "Sistemdeki aktif proje adıyla aynı olmalı",
        width: 30,
      },
      { key: "ad", header: "Güzergah adı", required: true, example: "Gebze Merkez – Fabrika (08:00)", width: 32 },
      { key: "baslangicNoktasi", header: "Başlangıç", example: "Gebze Merkez" },
      { key: "bitisNoktasi", header: "Bitiş", example: "Gebze OSB" },
      { key: "km", header: "KM", example: 18 },
      {
        key: "birimFiyat",
        header: "Tedarikçi fiyatı",
        required: true,
        example: 950,
        note: "Sefer başı, KDV hariç (₺)",
      },
      { key: "fabrikaFiyati", header: "Fabrika fiyatı", example: 1160, note: "Sefer başı, KDV hariç (₺)" },
      { key: "kdvOrani", header: "KDV %", example: 20, note: "Boşsa %20" },
    ],
  },
};

/** Şablon başlığı → sütun anahtarı eşleşmesi ("Plaka *" ≡ "plaka") */
export function headerToKey(tip: ImportTip, header: string): string | null {
  const key = matchKey(header.replace(/\*/g, ""));
  return IMPORT_DEFS[tip].columns.find((c) => matchKey(c.header) === key)?.key ?? null;
}

// ---------------------------------------------------------------------------

export interface ImportContext {
  /** matchKey(firmaAdi) → id */
  suppliers: Map<string, string>;
  /** matchKey(adSoyad) → şoför */
  drivers: Map<string, { id: string; hasVehicle: boolean }>;
  /** Veritabanındaki tüm plakalar (plakaKey) — plaka sistem genelinde benzersiz */
  plakalar: Set<string>;
  /** matchKey(ad) → proje */
  projects: Map<string, { id: string; aktif: boolean }>;
  /** `${projectId}|${matchKey(ad)}` */
  routes: Set<string>;
}

export type RawRow = { satir: number; values: Record<string, unknown> };

export type SupplierImport = {
  firmaAdi: string;
  vergiNo: string | null;
  vergiDairesi: string | null;
  telefon: string | null;
  email: string | null;
  adres: string | null;
};
export type DriverImport = { adSoyad: string; telefon: string | null; ehliyetSinifi: string | null; email: string | null };
export type VehicleImport = {
  plaka: string;
  marka: string | null;
  model: string | null;
  kisiSayisi: number | null;
  ownership: "RENTED" | "OWNED";
  supplierId: string | null;
  /** Mevcut şoför id'si, yeni açılacak şoförün adı ya da hiçbiri */
  driver: { id: string } | { yeniAd: string } | null;
  muayeneBitis: Date | null;
  sigortaBitis: Date | null;
  koltukSigortasiBitis: Date | null;
  ruhsatBitis: Date | null;
  calismaRuhsatiBitis: Date | null;
};
export type RouteImport = {
  projectId: string;
  ad: string;
  baslangicNoktasi: string | null;
  bitisNoktasi: string | null;
  km: number | null;
  birimFiyat: number;
  fabrikaFiyati: number | null;
  kdvOrani: number;
};

type ImportData = SupplierImport | DriverImport | VehicleImport | RouteImport;

export interface ImportRowResult<T = ImportData> {
  satir: number;
  durum: "yeni" | "atla" | "hata";
  /** Satırın kısa tanımı (önizlemede gösterilir) */
  ozet: string;
  mesajlar: string[];
  data?: T;
}

const emailSchema = z.string().email();

function text(values: Record<string, unknown>, key: string) {
  return cleanText(values[key]);
}

/** Satırları doğrular; dosya içindeki tekrarları da yakalar. Boş satırlar atlanır. */
export function validateRows(tip: ImportTip, rows: RawRow[], ctx: ImportContext): ImportRowResult[] {
  const results: ImportRowResult[] = [];
  const seen = new Map<string, number>(); // dosya içi tekrar: anahtar → ilk satır
  const newDrivers = new Map<string, number>(); // araç aktarımında yeni şoför → ilk satır
  const usedDrivers = new Map<string, number>(); // bu dosyada araca atanan mevcut şoför → satır

  for (const { satir, values } of rows) {
    if (Object.values(values).every((v) => cleanText(v) == null)) continue;

    const errors: string[] = [];
    const dupCheck = (key: string, label: string): "ok" | "dup" => {
      const first = seen.get(key);
      if (first != null) {
        errors.push(`${label} dosyada ${first}. satırda da var`);
        return "dup";
      }
      seen.set(key, satir);
      return "ok";
    };
    const optEmail = (key: string) => {
      const v = text(values, key);
      if (v && !emailSchema.safeParse(v).success) errors.push(`E-posta geçersiz: "${v}"`);
      return v;
    };

    if (tip === "tedarikci" || tip === "sofor") {
      const nameKey = tip === "tedarikci" ? "firmaAdi" : "adSoyad";
      const name = text(values, nameKey);
      const label = tip === "tedarikci" ? "Firma adı" : "Ad soyad";
      if (!name) {
        results.push({ satir, durum: "hata", ozet: "—", mesajlar: [`${label} boş`] });
        continue;
      }
      const key = matchKey(name);
      const existsInDb = tip === "tedarikci" ? ctx.suppliers.has(key) : ctx.drivers.has(key);
      if (dupCheck(key, `"${name}"`) === "ok" && existsInDb) {
        results.push({ satir, durum: "atla", ozet: name, mesajlar: ["Sistemde zaten var, atlanacak"] });
        continue;
      }
      const data =
        tip === "tedarikci"
          ? {
              firmaAdi: name,
              vergiNo: text(values, "vergiNo"),
              vergiDairesi: text(values, "vergiDairesi"),
              telefon: text(values, "telefon"),
              email: optEmail("email"),
              adres: text(values, "adres"),
            }
          : {
              adSoyad: name,
              telefon: text(values, "telefon"),
              ehliyetSinifi: text(values, "ehliyetSinifi"),
              email: optEmail("email"),
            };
      results.push(errors.length ? { satir, durum: "hata", ozet: name, mesajlar: errors } : { satir, durum: "yeni", ozet: name, mesajlar: [], data });
      continue;
    }

    if (tip === "arac") {
      const plakaRaw = text(values, "plaka");
      if (!plakaRaw) {
        results.push({ satir, durum: "hata", ozet: "—", mesajlar: ["Plaka boş"] });
        continue;
      }
      const plaka = formatPlaka(plakaRaw);
      const pKey = plakaKey(plaka);
      if (pKey.length < 5) errors.push(`Plaka geçersiz: "${plakaRaw}"`);
      if (dupCheck(pKey, `Plaka "${plaka}"`) === "ok" && ctx.plakalar.has(pKey)) {
        results.push({ satir, durum: "atla", ozet: plaka, mesajlar: ["Bu plaka sistemde zaten kayıtlı, atlanacak"] });
        continue;
      }

      const sahiplik = matchKey(text(values, "sahiplik") ?? "kiralik");
      let ownership: "RENTED" | "OWNED" = "RENTED";
      if (["ozmal", "oz mal", "owned", "kendi", "sirket"].includes(sahiplik)) ownership = "OWNED";
      else if (!["kiralik", "rented", "kira"].includes(sahiplik)) errors.push(`Sahiplik "Kiralık" veya "Özmal" olmalı`);

      let supplierId: string | null = null;
      const tedarikci = text(values, "tedarikci");
      if (ownership === "RENTED") {
        if (!tedarikci) errors.push("Kiralık araç için tedarikçi zorunlu");
        else {
          supplierId = ctx.suppliers.get(matchKey(tedarikci)) ?? null;
          if (!supplierId) errors.push(`"${tedarikci}" adlı tedarikçi sistemde yok (önce tedarikçileri aktarın)`);
        }
      }

      const kisi = parseNumber(values.kisiSayisi);
      if (kisi != null && (!Number.isInteger(kisi) || kisi < 1)) errors.push("Kişi sayısı pozitif tam sayı olmalı");

      let driver: VehicleImport["driver"] = null;
      const soforAd = text(values, "sofor");
      if (soforAd) {
        const dKey = matchKey(soforAd);
        const existing = ctx.drivers.get(dKey);
        const prev = usedDrivers.get(dKey) ?? newDrivers.get(dKey);
        if (prev != null) errors.push(`Şoför "${soforAd}" ${prev}. satırdaki araca da atanmış (bir şoför tek araç)`);
        else if (existing?.hasVehicle) errors.push(`Şoför "${soforAd}" zaten başka bir araca atanmış`);
        else if (existing) {
          driver = { id: existing.id };
          usedDrivers.set(dKey, satir);
        } else {
          driver = { yeniAd: soforAd };
          newDrivers.set(dKey, satir);
        }
      }

      const dates = {} as Record<
        "muayeneBitis" | "sigortaBitis" | "koltukSigortasiBitis" | "ruhsatBitis" | "calismaRuhsatiBitis",
        Date | null
      >;
      for (const col of IMPORT_DEFS.arac.columns) {
        if (!col.key.endsWith("Bitis")) continue;
        const d = parseDate(values[col.key]);
        if (d === "invalid") errors.push(`${col.header} okunamadı: "${cleanText(values[col.key])}" (GG.AA.YYYY)`);
        dates[col.key as keyof typeof dates] = d === "invalid" ? null : d;
      }

      const ozet = [plaka, ownership === "OWNED" ? "Özmal" : tedarikci, soforAd && `şoför: ${soforAd}${driver && "yeniAd" in driver ? " (yeni)" : ""}`]
        .filter(Boolean)
        .join(" · ");
      if (errors.length) {
        results.push({ satir, durum: "hata", ozet, mesajlar: errors });
        continue;
      }
      const data: VehicleImport = {
        plaka,
        marka: text(values, "marka"),
        model: text(values, "model"),
        kisiSayisi: kisi,
        ownership,
        supplierId,
        driver,
        ...dates,
      };
      results.push({ satir, durum: "yeni", ozet, mesajlar: [], data });
      continue;
    }

    // guzergah
    const projeAd = text(values, "proje");
    const ad = text(values, "ad");
    const ozet = [projeAd, ad].filter(Boolean).join(" · ") || "—";
    if (!projeAd) errors.push("Proje boş");
    if (!ad) errors.push("Güzergah adı boş");
    const project = projeAd ? ctx.projects.get(matchKey(projeAd)) : undefined;
    if (projeAd && !project) errors.push(`"${projeAd}" adlı proje sistemde yok`);
    if (project && !project.aktif) errors.push(`"${projeAd}" projesi pasif; önce aktife alın`);
    if (project && ad) {
      const rKey = `${project.id}|${matchKey(ad)}`;
      if (dupCheck(rKey, `"${ad}"`) === "ok" && ctx.routes.has(rKey) && errors.length === 0) {
        results.push({ satir, durum: "atla", ozet, mesajlar: ["Bu projede aynı adlı güzergah var, atlanacak"] });
        continue;
      }
    }

    const money = (key: string, label: string, required: boolean) => {
      const n = parseNumber(values[key]);
      if (n == null) {
        if (required) errors.push(`${label} boş`);
        return null;
      }
      if (Number.isNaN(n) || n < 0) {
        errors.push(`${label} geçersiz: "${cleanText(values[key])}"`);
        return null;
      }
      return Math.round(n * 100) / 100;
    };
    const birimFiyat = money("birimFiyat", "Tedarikçi fiyatı", true);
    const fabrikaFiyati = money("fabrikaFiyati", "Fabrika fiyatı", false);
    const km = parseNumber(values.km);
    if (km != null && (Number.isNaN(km) || km < 0)) errors.push("KM geçersiz");
    const kdv = parseNumber(values.kdvOrani);
    if (kdv != null && (Number.isNaN(kdv) || kdv < 0 || kdv > 100)) errors.push("KDV % 0–100 arası olmalı");

    if (errors.length || !project || !ad || birimFiyat == null) {
      results.push({ satir, durum: "hata", ozet, mesajlar: errors });
      continue;
    }
    results.push({
      satir,
      durum: "yeni",
      ozet,
      mesajlar: [],
      data: {
        projectId: project.id,
        ad,
        baslangicNoktasi: text(values, "baslangicNoktasi"),
        bitisNoktasi: text(values, "bitisNoktasi"),
        km: km == null || Number.isNaN(km) ? null : km,
        birimFiyat,
        fabrikaFiyati,
        kdvOrani: kdv == null || Number.isNaN(kdv) ? 20 : kdv,
      },
    });
  }

  return results;
}
