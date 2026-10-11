import { describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import { matchKey, parseDate, parseNumber, plakaKey } from "./parse";
import { validateRows, type ImportContext, type VehicleImport, type RouteImport } from "./definitions";
import { buildImportTemplate, readImportFile } from "./xlsx";

function ctx(partial: Partial<ImportContext> = {}): ImportContext {
  return {
    suppliers: new Map(),
    drivers: new Map(),
    plakalar: new Set(),
    projects: new Map(),
    routes: new Set(),
    ...partial,
  };
}

describe("parse", () => {
  it("Türkçe karakter ve noktalama farkını yok sayar", () => {
    expect(matchKey("Körfez Turizm A.Ş.")).toBe(matchKey("KORFEZ turizm as"));
    expect(matchKey("IŞIK Servis")).toBe(matchKey("isik servis"));
    expect(plakaKey("41 p 0312")).toBe(plakaKey("41P0312"));
  });

  it("sayıları Türkçe/İngilizce yazımla okur", () => {
    expect(parseNumber(950)).toBe(950);
    expect(parseNumber("1.250,50")).toBe(1250.5);
    expect(parseNumber("1,250.50")).toBe(1250.5);
    expect(parseNumber("950,5")).toBe(950.5);
    expect(parseNumber("₺ 1.250")).toBe(1250);
    expect(parseNumber("950 TL")).toBe(950);
    expect(parseNumber("")).toBeNull();
    expect(parseNumber("abc")).toBeNaN();
  });

  it("tarihleri okur", () => {
    expect(parseDate("31.12.2026")).toEqual(new Date(Date.UTC(2026, 11, 31)));
    expect(parseDate("2026-03-05")).toEqual(new Date(Date.UTC(2026, 2, 5)));
    expect(parseDate(46022)).toEqual(new Date(Date.UTC(2025, 11, 31))); // Excel seri numarası
    expect(parseDate(new Date(Date.UTC(2027, 0, 15, 0, 0)))).toEqual(new Date(Date.UTC(2027, 0, 15)));
    expect(parseDate("31.02.2026")).toBe("invalid");
    expect(parseDate("yarın")).toBe("invalid");
    expect(parseDate(null)).toBeNull();
  });
});

describe("validateRows", () => {
  it("tedarikçi: mevcut olanı atlar, dosya içi tekrarı ve hatalı e-postayı yakalar", () => {
    const r = validateRows(
      "tedarikci",
      [
        { satir: 2, values: { firmaAdi: "Yeni Tur" } },
        { satir: 3, values: { firmaAdi: "körfez turizm" } },
        { satir: 4, values: { firmaAdi: "YENİ TUR" } },
        { satir: 5, values: { firmaAdi: "Başka", email: "gecersiz" } },
        { satir: 6, values: { firmaAdi: null, telefon: null } }, // boş satır
      ],
      ctx({ suppliers: new Map([[matchKey("Körfez Turizm"), "s1"]]) })
    );
    expect(r.map((x) => [x.satir, x.durum])).toEqual([
      [2, "yeni"],
      [3, "atla"],
      [4, "hata"],
      [5, "hata"],
    ]);
    expect(r[2].mesajlar[0]).toContain("2. satırda");
  });

  it("araç: tedarikçi eşleşir, yeni şoför açılır, aynı şoför iki araca atanamaz", () => {
    const r = validateRows(
      "arac",
      [
        { satir: 2, values: { plaka: "41 abc 123", tedarikci: "KORFEZ TURIZM", sofor: "Ali Veli", muayeneBitis: "31.12.2026" } },
        { satir: 3, values: { plaka: "41ABC123", tedarikci: "Körfez Turizm" } },
        { satir: 4, values: { plaka: "34 XY 99", sahiplik: "Özmal", sofor: "ali veli" } },
        { satir: 5, values: { plaka: "06 ZZ 100", tedarikci: "Olmayan Firma" } },
        { satir: 6, values: { plaka: "35 KK 200", sahiplik: "özmal", sofor: "Mevcut Şoför" } },
        { satir: 7, values: { plaka: "16 MM 300", sahiplik: "Özmal", muayeneBitis: "32.13.2026" } },
        { satir: 8, values: { plaka: "41 P 0312", sahiplik: "Özmal" } },
      ],
      ctx({
        suppliers: new Map([[matchKey("Körfez Turizm"), "s1"]]),
        drivers: new Map([[matchKey("Mevcut Şoför"), { id: "d1", hasVehicle: true }]]),
        plakalar: new Set([plakaKey("41 P 0312")]),
      })
    );
    expect(r.map((x) => x.durum)).toEqual(["yeni", "hata", "hata", "hata", "hata", "hata", "atla"]);
    const first = r[0].data as VehicleImport;
    expect(first).toMatchObject({ plaka: "41 ABC 123", ownership: "RENTED", supplierId: "s1", driver: { yeniAd: "Ali Veli" } });
    expect(first.muayeneBitis).toEqual(new Date(Date.UTC(2026, 11, 31)));
    expect(r[1].mesajlar[0]).toContain("2. satırda"); // aynı plaka (boşluk farkı)
    expect(r[2].mesajlar.join()).toContain("2. satırdaki araca");
    expect(r[3].mesajlar.join()).toContain("tedarikçi sistemde yok");
    expect(r[4].mesajlar.join()).toContain("başka bir araca");
    expect(r[5].mesajlar.join()).toContain("Muayene bitiş okunamadı");
  });

  it("güzergah: proje eşleşir, fiyatlar sayıya çevrilir, pasif proje ve mevcut güzergah", () => {
    const r = validateRows(
      "guzergah",
      [
        { satir: 2, values: { proje: "delta otomotiv", ad: "Sabah", birimFiyat: "1.250,50", fabrikaFiyati: 1500 } },
        { satir: 3, values: { proje: "Delta Otomotiv", ad: "Akşam", birimFiyat: 900 } },
        { satir: 4, values: { proje: "Eski Proje", ad: "X", birimFiyat: 100 } },
        { satir: 5, values: { proje: "Delta Otomotiv", ad: "Gece" } },
      ],
      ctx({
        projects: new Map([
          [matchKey("Delta Otomotiv"), { id: "p1", aktif: true }],
          [matchKey("Eski Proje"), { id: "p2", aktif: false }],
        ]),
        routes: new Set([`p1|${matchKey("akşam")}`]),
      })
    );
    expect(r.map((x) => x.durum)).toEqual(["yeni", "atla", "hata", "hata"]);
    expect(r[0].data as RouteImport).toMatchObject({ projectId: "p1", birimFiyat: 1250.5, fabrikaFiyati: 1500, kdvOrani: 20 });
    expect(r[2].mesajlar.join()).toContain("pasif");
    expect(r[3].mesajlar.join()).toContain("Tedarikçi fiyatı boş");
  });
});

describe("xlsx", () => {
  it("şablon doldurulup geri okunabilir", async () => {
    const template = await buildImportTemplate("arac");
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(template as unknown as ArrayBuffer);
    const ws = wb.getWorksheet("Veri")!;
    expect(ws.getRow(1).getCell(1).text).toBe("Plaka *");
    ws.addRow(["41 ABC 123", "Kiralık", "Körfez", "Ford", "Transit", 14, "Ali Veli", new Date(Date.UTC(2026, 11, 31))]);
    const filled = await wb.xlsx.writeBuffer();

    const rows = await readImportFile("arac", filled as ArrayBuffer);
    expect(rows).toHaveLength(1);
    expect(rows[0].satir).toBe(2);
    expect(rows[0].values).toMatchObject({ plaka: "41 ABC 123", tedarikci: "Körfez", kisiSayisi: 14, sofor: "Ali Veli" });
    expect(parseDate(rows[0].values.muayeneBitis)).toEqual(new Date(Date.UTC(2026, 11, 31)));
  });

  it("yanlış şablon anlaşılır hata verir", async () => {
    const template = await buildImportTemplate("sofor");
    await expect(readImportFile("arac", template as unknown as ArrayBuffer)).rejects.toThrow(/Plaka/);
  });
});
