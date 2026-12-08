import { describe, expect, it } from "vitest";
import {
  adayPuani,
  araliklarCakisir,
  aracUygunluk,
  kalanTutar,
  netOdenen,
  puanKarsilastir,
  rezervasyonDurumu,
  seferliAraclar,
  turGunleri,
  turOzet,
  yolcuListesi,
  type AracUygunlukGirdisi,
} from "./tur";

const g = (s: string) => new Date(`${s}T00:00:00.000Z`);
const odeme = (tutar: number) => ({ tip: "ODEME", tutar });
const iade = (tutar: number) => ({ tip: "IADE", tutar });

describe("rezervasyon ve ödeme", () => {
  it("net ödenen = ödemeler − iadeler", () => {
    expect(netOdenen([odeme(1000), odeme(500), iade(300)])).toBe(1200);
  });

  it("durum ödemeye ve iptale göre belirlenir", () => {
    const r = (durum: string, payments: { tip: string; tutar: number }[]) => ({ durum, kisiSayisi: 2, tutar: 2000, payments });
    expect(rezervasyonDurumu(r("AKTIF", [odeme(2000)]))).toBe("ODENDI");
    expect(rezervasyonDurumu(r("AKTIF", [odeme(600)]))).toBe("KAPORA");
    expect(rezervasyonDurumu(r("AKTIF", []))).toBe("BEKLIYOR");
    expect(rezervasyonDurumu(r("AKTIF", [odeme(2000), iade(2000)]))).toBe("BEKLIYOR");
    expect(rezervasyonDurumu(r("IPTAL", [odeme(600)]))).toBe("IADE_BEKLIYOR");
    expect(rezervasyonDurumu(r("IPTAL", [odeme(600), iade(600)]))).toBe("IPTAL");
  });

  it("kalan tutar fazla ödemede eksiye düşmez, iptalde sıfırdır", () => {
    expect(kalanTutar({ durum: "AKTIF", kisiSayisi: 1, tutar: 1000, payments: [odeme(1500)] })).toBe(0);
    expect(kalanTutar({ durum: "AKTIF", kisiSayisi: 1, tutar: 1000, payments: [odeme(300)] })).toBe(700);
    expect(kalanTutar({ durum: "IPTAL", kisiSayisi: 1, tutar: 1000, payments: [] })).toBe(0);
  });
});

describe("tur özeti", () => {
  it("iptaller koltuk ve ciroya girmez; iade edilmemiş para tahsilatta ve iade bekleyende görünür", () => {
    const o = turOzet({
      kontenjan: 27,
      reservations: [
        { durum: "AKTIF", kisiSayisi: 2, tutar: 2400, payments: [odeme(2400)] },
        { durum: "AKTIF", kisiSayisi: 3, tutar: 3600, payments: [odeme(1000)] },
        { durum: "IPTAL", kisiSayisi: 4, tutar: 4800, payments: [odeme(1500)] },
      ],
      expenses: [{ tutar: 3000 }, { tutar: 2000 }],
      aracKiralari: [4500],
    });
    expect(o.satilan).toBe(5);
    expect(o.bosKoltuk).toBe(22);
    expect(o.ciro).toBe(6000);
    expect(o.tahsilat).toBe(4900);
    expect(o.alacak).toBe(2600);
    expect(o.iadeBekleyen).toBe(1500);
    expect(o.aracKirasi).toBe(4500);
    expect(o.gider).toBe(9500);
    expect(o.kar).toBe(-3500);
  });

  it("boş tur", () => {
    const o = turOzet({ kontenjan: 0, reservations: [], expenses: [] });
    expect(o.doluluk).toBe(0);
    expect(o.kar).toBe(0);
  });
});

describe("tarihler", () => {
  it("tur günleri ve çakışma (gün dahil)", () => {
    expect(turGunleri({ baslangic: g("2026-12-30"), bitis: g("2027-01-01") })).toEqual(["2026-12-30", "2026-12-31", "2027-01-01"]);
    expect(turGunleri({ baslangic: g("2026-12-20") })).toEqual(["2026-12-20"]);
    expect(araliklarCakisir({ baslangic: g("2026-12-20") }, { baslangic: g("2026-12-19"), bitis: g("2026-12-20") })).toBe(true);
    expect(araliklarCakisir({ baslangic: g("2026-12-21") }, { baslangic: g("2026-12-19"), bitis: g("2026-12-20") })).toBe(false);
  });

  it("serviste olan araçlar: geçmiş gün gerçek sefer, ileri gün son 4 haftadaki düzen", () => {
    const kayit = (vehicleId: string, tarih: string, seferSayisi = 2) => ({ vehicleId, tarih: `${tarih}T00:00:00.000Z`, seferSayisi });
    const kayitlar = [
      kayit("a", "2026-12-05"), // cumartesi
      kayit("a", "2026-11-28"), // cumartesi
      kayit("b", "2026-12-05"), // tek cumartesi: düzenli sayılmaz
      kayit("c", "2026-12-07"), // pazartesi
      kayit("d", "2026-12-05", 0),
    ];
    expect(Array.from(seferliAraclar(kayitlar, "2026-12-05", "2026-12-08")).sort()).toEqual(["a", "b"]);
    expect(Array.from(seferliAraclar(kayitlar, "2026-12-12", "2026-12-08"))).toEqual(["a"]);
  });
});

describe("araç uygunluğu", () => {
  const temel = (): AracUygunlukGirdisi => ({
    tur: { id: "t1", baslangic: g("2026-12-30"), bitis: g("2027-01-01") },
    arac: { id: "v1", kisiSayisi: 46, muayeneBitis: g("2027-06-01"), sigortaBitis: g("2027-03-01") },
    sofor: { adSoyad: "Ali", belgeler: [{ title: "SRC", validTo: g("2028-01-01") }] },
    digerTurlar: [],
    servisteGunler: [],
    yolcuSayisi: 30,
  });

  it("sorunsuz araçta uyarı yok", () => {
    expect(aracUygunluk(temel())).toEqual([]);
  });

  it("aynı tarihte başka tur engeldir; turun kendisi sayılmaz", () => {
    const x = temel();
    x.digerTurlar = [
      { id: "t1", ad: "Kendisi", baslangic: g("2026-12-30") },
      { id: "t2", ad: "Kapadokya", baslangic: g("2027-01-01"), bitis: g("2027-01-03") },
      { id: "t3", ad: "Sonra", baslangic: g("2027-01-02") },
    ];
    const u = aracUygunluk(x);
    expect(u).toHaveLength(1);
    expect(u[0]).toMatchObject({ seviye: "ENGEL", kod: "CAKISMA" });
    expect(u[0].mesaj).toContain("Kapadokya");
  });

  it("tur bitmeden dolan evrak ve şoför belgesi kırmızı; tam bitiş günü sorun değil", () => {
    const x = temel();
    x.arac.muayeneBitis = g("2026-12-31");
    x.arac.sigortaBitis = g("2027-01-01");
    x.sofor = { adSoyad: "Ali", belgeler: [{ title: "SRC", validTo: g("2026-12-15") }, { title: "Ehliyet", validTo: null }] };
    const u = aracUygunluk(x);
    expect(u.map((y) => y.kod)).toEqual(["EVRAK", "SOFOR_BELGE"]);
    expect(u[0].mesaj).toBe("Muayene 31.12.2026 tarihinde bitiyor");
  });

  it("serviste, kapasite ve şoför yok sarı uyarılardır", () => {
    const x = temel();
    x.sofor = null;
    x.servisteGunler = ["2026-12-30"];
    x.yolcuSayisi = 50;
    expect(aracUygunluk(x).map((y) => `${y.seviye}:${y.kod}`)).toEqual(["SARI:SOFOR_YOK", "SARI:SERVISTE", "SARI:KAPASITE"]);
  });

  it("aday sıralaması: engelsiz, kırmızısız, özmal, kapasitesi yakın önce", () => {
    const adaylar = [
      { ad: "engelli", p: adayPuani([{ seviye: "ENGEL", kod: "", mesaj: "" }], "OWNED", 46, 30) },
      { ad: "kiralik", p: adayPuani([], "RENTED", 31, 30) },
      { ad: "ozmal-buyuk", p: adayPuani([], "OWNED", 46, 30) },
      { ad: "evrak", p: adayPuani([{ seviye: "KIRMIZI", kod: "", mesaj: "" }], "OWNED", 31, 30) },
      { ad: "kucuk", p: adayPuani([], "OWNED", 16, 30) },
    ];
    adaylar.sort((a, b) => puanKarsilastir(a.p, b.p));
    expect(adaylar.map((a) => a.ad)).toEqual(["ozmal-buyuk", "kiralik", "kucuk", "evrak", "engelli"]);
  });
});

describe("yolcu listesi", () => {
  const rez = (id: string, kisiSayisi: number, isimler: string[], tourVehicleId: string | null = null, durum = "AKTIF") => ({
    id,
    durum,
    iletisimAd: `İletişim ${id}`,
    telefon: null,
    kisiSayisi,
    kalkisNoktasi: null,
    tourVehicleId,
    passengers: isimler.map((adSoyad, sira) => ({ adSoyad, sira })),
  });

  it("tek araçta herkes o araca yazılır, eksik isimler işaretlenir, iptaller çıkar", () => {
    const l = yolcuListesi([rez("r1", 3, ["Ayşe", "Mehmet"]), rez("r2", 1, ["Can"]), rez("r3", 2, ["X", "Y"], null, "IPTAL")], [{ id: "a1", plaka: "41 A 1", sofor: "Ali" }]);
    expect(l).toHaveLength(1);
    expect(l[0].arac?.plaka).toBe("41 A 1");
    expect(l[0].satirlar.map((s) => s.adSoyad)).toEqual(["Ayşe", "Mehmet", null, "Can"]);
    expect(l[0].satirlar.map((s) => s.sira)).toEqual([1, 2, 3, 4]);
    expect(l[0].eksikIsim).toBe(1);
  });

  it("birden çok araçta atanmamışlar ayrı grupta", () => {
    const l = yolcuListesi(
      [rez("r1", 1, ["A"], "a1"), rez("r2", 1, ["B"], "a2"), rez("r3", 1, ["C"])],
      [
        { id: "a1", plaka: "1", sofor: null },
        { id: "a2", plaka: "2", sofor: null },
      ]
    );
    expect(l.map((x) => [x.arac?.plaka ?? null, x.satirlar.map((s) => s.adSoyad)])).toEqual([
      ["1", ["A"]],
      ["2", ["B"]],
      [null, ["C"]],
    ]);
  });
});
