import { describe, expect, it } from "vitest";
import { summarizeFactoryMonth } from "./factory-portal";

describe("summarizeFactoryMonth", () => {
  it("aynı araç + güzergahı birleştirir; KDV puantajdan, ek işte KDV yok", () => {
    const r = summarizeFactoryMonth(
      [
        { plaka: "41 A 1", guzergah: "Sabah", sefer: 10, fiyat: 100, kdvOrani: 20 },
        { plaka: "41 A 1", guzergah: "Sabah", sefer: 5, fiyat: 100, kdvOrani: 20 },
        { plaka: "41 B 2", guzergah: "Akşam", sefer: 4, fiyat: 150, kdvOrani: 20 },
        { plaka: "41 B 2", guzergah: "Akşam", sefer: 0, fiyat: 150, kdvOrani: 20 },
      ],
      [{ tarih: "2026-10-05T00:00:00.000Z", plaka: "41 A 1", aciklama: "Fuar", fiyat: 500 }]
    );
    expect(r.rows).toHaveLength(2);
    expect(r.rows[0]).toMatchObject({ plaka: "41 A 1", sefer: 15, toplam: 1500 });
    expect(r.sefer).toBe(19);
    expect(r.puantajToplam).toBe(1500 + 600);
    expect(r.ekIsToplam).toBe(500);
    expect(r.toplam).toBe(2600);
    expect(r.kdv).toBeCloseTo(420);
    expect(r.tevkifat).toBeCloseTo(210);
    expect(r.fatura).toBeCloseTo(2600 + 420 - 210);
  });

  it("fabrika fiyatı tanımsız kalem tutara girmez, eksik sayılır", () => {
    const r = summarizeFactoryMonth(
      [{ plaka: "41 A 1", guzergah: "Sabah", sefer: 3, fiyat: null, kdvOrani: 20 }],
      [{ tarih: "2026-10-05T00:00:00.000Z", plaka: "41 A 1", aciklama: "X", fiyat: null }]
    );
    expect(r.toplam).toBe(0);
    expect(r.eksikFiyat).toBe(4);
    expect(r.rows[0].birimFiyat).toBeNull();
  });

  it("sonuçta tedarikçi veya şoför bilgisi yoktur", () => {
    const r = summarizeFactoryMonth([{ plaka: "41 A 1", guzergah: "S", sefer: 1, fiyat: 10, kdvOrani: 20 }], []);
    expect(Object.keys(r.rows[0]).sort()).toEqual(["birimFiyat", "guzergah", "kdv", "plaka", "sefer", "toplam"]);
  });
});
