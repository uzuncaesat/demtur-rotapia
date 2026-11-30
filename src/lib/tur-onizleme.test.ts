import { describe, expect, it } from "vitest";
import { bosAraclar, ornekTurlar, seferliAraclar, sonrakiCumartesiler, turOzet, yolcuDurumu } from "./tur-onizleme";

describe("tur önizleme hesapları", () => {
  it("yolcu durumu ödemeye göre belirlenir", () => {
    expect(yolcuDurumu({ ad: "a", kisi: 2, tutar: 2000, odenen: 2000 })).toBe("ODENDI");
    expect(yolcuDurumu({ ad: "a", kisi: 2, tutar: 2000, odenen: 600 })).toBe("KAPORA");
    expect(yolcuDurumu({ ad: "a", kisi: 2, tutar: 2000, odenen: 0 })).toBe("BEKLIYOR");
  });

  it("özet: satılan koltuk, tahsilat, alacak ve kâr", () => {
    const o = turOzet({
      kontenjan: 27,
      yolcular: [
        { ad: "a", kisi: 2, tutar: 2400, odenen: 2400 },
        { ad: "b", kisi: 3, tutar: 3600, odenen: 1000 },
        { ad: "c", kisi: 1, tutar: 1200, odenen: 5000 }, // fazla ödeme tahsilatı şişirmez
      ],
      giderler: [{ kalem: "Yakıt", tutar: 3000 }, { kalem: "Rehber", tutar: 2000 }],
    });
    expect(o.satilan).toBe(6);
    expect(o.bosKoltuk).toBe(21);
    expect(o.ciro).toBe(7200);
    expect(o.tahsilat).toBe(4600);
    expect(o.alacak).toBe(2600);
    expect(o.gider).toBe(5000);
    expect(o.kar).toBe(2200);
  });

  it("boştaki araçlar: seferli, turdaki ve küçük araçlar elenir; özmal önce", () => {
    const araclar = [
      { id: "1", plaka: "41 A 1", kisiSayisi: 31, ownership: "RENTED" },
      { id: "2", plaka: "41 A 2", kisiSayisi: 27, ownership: "OWNED" },
      { id: "3", plaka: "41 A 3", kisiSayisi: 16, ownership: "OWNED" },
      { id: "4", plaka: "41 A 4", kisiSayisi: 27, ownership: "RENTED" },
      { id: "5", plaka: "41 A 5", kisiSayisi: 46, ownership: "RENTED" },
    ];
    const sonuc = bosAraclar(araclar, new Set(["4"]), new Set(["41 A 5"]), 20);
    expect(sonuc.map((a) => a.id)).toEqual(["2", "1"]);
  });

  it("örnek turlar bugünden sonraki cumartesilerden başlar", () => {
    const bugun = new Date(2026, 11, 1); // 1 Aralık 2026 salı
    expect(sonrakiCumartesiler(bugun, 2).map((d) => d.getDate())).toEqual([5, 12]);
    const turlar = ornekTurlar(bugun);
    expect(turlar[0].tarih.getDay()).toBe(6);
    expect(turlar.every((t) => t.tarih > bugun)).toBe(true);
  });
});

describe("seferli araçlar", () => {
  const bugun = new Date(2026, 11, 1); // salı
  const k = (vehicleId: string, gun: string, seferSayisi = 2) => ({ vehicleId, tarih: `${gun}T00:00:00.000Z`, seferSayisi });

  it("geçmiş gün için gerçek puantaj kullanılır", () => {
    const s = seferliAraclar([k("a", "2026-11-28"), k("b", "2026-11-28", 0), k("c", "2026-11-27")], new Date(2026, 10, 28), bugun);
    expect(Array.from(s)).toEqual(["a"]);
  });

  it("ileri tarih için son 4 haftada aynı günde en az 2 sefer aranır", () => {
    const kayitlar = [k("a", "2026-11-28"), k("a", "2026-11-21"), k("b", "2026-11-28"), k("c", "2026-11-29"), k("c", "2026-11-22")];
    const cumartesi = new Date(2026, 11, 5);
    expect(Array.from(seferliAraclar(kayitlar, cumartesi, bugun))).toEqual(["a"]);
  });
});
