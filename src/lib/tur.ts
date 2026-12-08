// Tur modülünün saf hesapları (veritabanı kodu yok; Vitest ile test edilir).
// Tur tarihleri yalnızca gün içerir ve UTC gece yarısı olarak saklanır; karşılaştırmalar "YYYY-AA-GG" ile yapılır.

import { VEHICLE_DOC_FIELDS, type VehicleDocKey } from "./vehicle-docs";

export const TUR_DURUMLARI = ["TASLAK", "SATISTA", "DOLDU", "TAMAMLANDI", "IPTAL"] as const;
export type TurDurumu = (typeof TUR_DURUMLARI)[number];

export const ODEME_YONTEMLERI = ["NAKIT", "HAVALE", "KART"] as const;
export type OdemeYontemi = (typeof ODEME_YONTEMLERI)[number];

export const GIDER_KATEGORILERI = ["YAKIT", "OTOYOL", "OTEL", "REHBER", "YEMEK", "GIRIS", "SOFOR", "DIGER"] as const;
export type GiderKategorisi = (typeof GIDER_KATEGORILERI)[number];

export const GIDER_ADI: Record<GiderKategorisi, string> = {
  YAKIT: "Yakıt",
  OTOYOL: "Otoyol ve köprü",
  OTEL: "Konaklama",
  REHBER: "Rehber",
  YEMEK: "Yemek",
  GIRIS: "Müze / giriş",
  SOFOR: "Şoför yevmiyesi",
  DIGER: "Diğer",
};

// ---------- Tarih yardımcıları ----------

/** Date → "YYYY-AA-GG" (UTC; tur tarihleri UTC gece yarısı saklanır) */
export const gunAnahtari = (d: Date | string) => new Date(d).toISOString().slice(0, 10);

/** "YYYY-AA-GG" → UTC gece yarısı */
export const gunuTarihe = (s: string) => new Date(`${s}T00:00:00.000Z`);

const gunBicim = new Intl.DateTimeFormat("tr-TR", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" });
export const gunGoster = (d: Date | string) => gunBicim.format(new Date(d));

/** Turun son günü (günübirlikte başlangıç) */
export const turSonGunu = (t: { baslangic: Date | string; bitis?: Date | string | null }) => gunAnahtari(t.bitis ?? t.baslangic);

/** Turun kapsadığı tüm günler ("YYYY-AA-GG"), en fazla 31 gün */
export function turGunleri(t: { baslangic: Date | string; bitis?: Date | string | null }): string[] {
  const gunler: string[] = [];
  const bas = gunuTarihe(gunAnahtari(t.baslangic));
  const son = turSonGunu(t);
  for (let i = 0; i < 31; i++) {
    const g = gunAnahtari(new Date(bas.getTime() + i * 86_400_000));
    gunler.push(g);
    if (g >= son) break;
  }
  return gunler;
}

/** İki tarih aralığı (gün dahil) çakışıyor mu */
export function araliklarCakisir(
  a: { baslangic: Date | string; bitis?: Date | string | null },
  b: { baslangic: Date | string; bitis?: Date | string | null }
) {
  return gunAnahtari(a.baslangic) <= turSonGunu(b) && gunAnahtari(b.baslangic) <= turSonGunu(a);
}

// ---------- Ödemeler ve özet ----------

export type OdemeGirdisi = { tip: string; tutar: number };
export type RezervasyonGirdisi = {
  durum: string; // AKTIF | IPTAL
  kisiSayisi: number;
  tutar: number;
  payments: OdemeGirdisi[];
};

/** Ödemeler − iadeler */
export function netOdenen(odemeler: OdemeGirdisi[]) {
  return odemeler.reduce((s, o) => s + (o.tip === "IADE" ? -o.tutar : o.tutar), 0);
}

export type RezervasyonDurumu = "ODENDI" | "KAPORA" | "BEKLIYOR" | "IPTAL" | "IADE_BEKLIYOR";

export function rezervasyonDurumu(r: RezervasyonGirdisi): RezervasyonDurumu {
  const net = netOdenen(r.payments);
  if (r.durum === "IPTAL") return net > 0.004 ? "IADE_BEKLIYOR" : "IPTAL";
  if (net >= r.tutar - 0.004) return "ODENDI";
  if (net > 0.004) return "KAPORA";
  return "BEKLIYOR";
}

/** Rezervasyonun kalan borcu (iptalde 0) */
export function kalanTutar(r: RezervasyonGirdisi) {
  if (r.durum === "IPTAL") return 0;
  return Math.max(0, r.tutar - netOdenen(r.payments));
}

/**
 * Tur özeti. İptal rezervasyonlar koltuk ve ciroya girmez; ama iade edilmemiş paraları
 * hem tahsilatta hem "iade bekleyen" olarak görünür. Kâr tahakkuk esaslıdır: ciro − gider.
 * (KDV ayrımı yapılmaz.)
 */
export function turOzet(t: {
  kontenjan: number;
  reservations: RezervasyonGirdisi[];
  expenses: { tutar: number }[];
  aracKiralari?: number[];
}) {
  const aktif = t.reservations.filter((r) => r.durum !== "IPTAL");
  const satilan = aktif.reduce((s, r) => s + r.kisiSayisi, 0);
  const ciro = aktif.reduce((s, r) => s + r.tutar, 0);
  const tahsilat = t.reservations.reduce((s, r) => s + netOdenen(r.payments), 0);
  const alacak = aktif.reduce((s, r) => s + kalanTutar(r), 0);
  const iadeBekleyen = t.reservations.filter((r) => r.durum === "IPTAL").reduce((s, r) => s + Math.max(0, netOdenen(r.payments)), 0);
  const kiralar = (t.aracKiralari ?? []).reduce((s, k) => s + k, 0);
  const gider = t.expenses.reduce((s, g) => s + g.tutar, 0) + kiralar;
  return {
    satilan,
    bosKoltuk: Math.max(0, t.kontenjan - satilan),
    doluluk: t.kontenjan > 0 ? satilan / t.kontenjan : 0,
    ciro,
    tahsilat,
    alacak,
    iadeBekleyen,
    aracKirasi: kiralar,
    gider,
    kar: ciro - gider,
  };
}

// ---------- Araç uygunluğu ----------

export interface SeferKaydi {
  vehicleId: string;
  tarih: string; // ISO; gün kısmı (YYYY-AA-GG) kullanılır
  seferSayisi: number;
}

/**
 * O gün seferi olan (meşgul) araçlar. Geçmiş ya da bugünkü bir gün için puantajdaki gerçek sefer;
 * ileri bir gün için puantaj henüz girilmediğinden aracın son 4 haftada aynı haftanın gününde
 * en az 2 kez sefer yapması "düzenli çalışıyor" sayılır.
 */
export function seferliAraclar(kayitlar: SeferKaydi[], gun: string, bugun: string): Set<string> {
  if (gun <= bugun) {
    return new Set(kayitlar.filter((k) => k.seferSayisi > 0 && k.tarih.slice(0, 10) === gun).map((k) => k.vehicleId));
  }
  const bas = gunAnahtari(new Date(gunuTarihe(bugun).getTime() - 28 * 86_400_000));
  const haftaGunu = gunuTarihe(gun).getUTCDay();
  const gorulen = new Set<string>();
  for (const k of kayitlar) {
    const g = k.tarih.slice(0, 10);
    if (k.seferSayisi <= 0 || g <= bas || g > bugun) continue;
    if (gunuTarihe(g).getUTCDay() !== haftaGunu) continue;
    gorulen.add(`${k.vehicleId}|${g}`);
  }
  const sayac = new Map<string, number>();
  for (const a of Array.from(gorulen)) {
    const id = a.split("|")[0];
    sayac.set(id, (sayac.get(id) ?? 0) + 1);
  }
  return new Set(Array.from(sayac.entries()).filter(([, n]) => n >= 2).map(([id]) => id));
}

export type UyariSeviyesi = "ENGEL" | "KIRMIZI" | "SARI";
export type Uyari = { seviye: UyariSeviyesi; kod: string; mesaj: string };

export interface AracUygunlukGirdisi {
  tur: { id: string; baslangic: Date | string; bitis?: Date | string | null };
  arac: { id: string; kisiSayisi: number | null } & Partial<Record<VehicleDocKey, Date | string | null>>;
  sofor: { adSoyad: string; belgeler: { title: string; validTo: Date | string | null }[] } | null;
  /** Bu aracın atanmış olduğu, iptal edilmemiş diğer turlar */
  digerTurlar: { id: string; ad: string; baslangic: Date | string; bitis?: Date | string | null }[];
  /** Tur günlerinden en az birinde serviste mi (puantajdan) */
  servisteGunler: string[];
  /** Bu araca binecek yolcu sayısı (kapasite kontrolü) */
  yolcuSayisi: number;
}

/**
 * Araç atama uyarıları:
 * - ENGEL: aynı tarihte başka turda; atama yapılamaz.
 * - KIRMIZI: araç evrakı ya da şoför belgesi tur bitmeden doluyor; onay kutusuyla geçilebilir.
 * - SARI: bilgi (serviste, kapasite, şoför yok).
 */
export function aracUygunluk(g: AracUygunlukGirdisi): Uyari[] {
  const uyarilar: Uyari[] = [];
  const son = turSonGunu(g.tur);

  for (const t of g.digerTurlar) {
    if (t.id !== g.tur.id && araliklarCakisir(g.tur, t)) {
      uyarilar.push({ seviye: "ENGEL", kod: "CAKISMA", mesaj: `Aynı tarihte "${t.ad}" turunda` });
    }
  }

  for (const { key, label } of VEHICLE_DOC_FIELDS) {
    const v = g.arac[key];
    if (!v) continue;
    if (gunAnahtari(v) < son) {
      uyarilar.push({ seviye: "KIRMIZI", kod: "EVRAK", mesaj: `${label} ${gunGoster(v)} tarihinde bitiyor` });
    }
  }

  if (g.sofor) {
    for (const b of g.sofor.belgeler) {
      if (b.validTo && gunAnahtari(b.validTo) < son) {
        uyarilar.push({ seviye: "KIRMIZI", kod: "SOFOR_BELGE", mesaj: `Şoför belgesi "${b.title}" ${gunGoster(b.validTo)} tarihinde bitiyor` });
      }
    }
  } else {
    uyarilar.push({ seviye: "SARI", kod: "SOFOR_YOK", mesaj: "Şoför atanmamış" });
  }

  if (g.servisteGunler.length) {
    uyarilar.push({
      seviye: "SARI",
      kod: "SERVISTE",
      mesaj: `${g.servisteGunler.map(gunGoster).join(", ")} günü personel servisinde`,
    });
  }

  if (g.arac.kisiSayisi == null) {
    uyarilar.push({ seviye: "SARI", kod: "KAPASITE", mesaj: "Araç kapasitesi girilmemiş" });
  } else if (g.yolcuSayisi > g.arac.kisiSayisi) {
    uyarilar.push({ seviye: "SARI", kod: "KAPASITE", mesaj: `Kapasite ${g.arac.kisiSayisi}, yolcu ${g.yolcuSayisi}` });
  }

  const sira: Record<UyariSeviyesi, number> = { ENGEL: 0, KIRMIZI: 1, SARI: 2 };
  return uyarilar.sort((a, b) => sira[a.seviye] - sira[b.seviye]);
}

/** Uyarılara göre aday sıralaması: engelsiz → kırmızısız → özmal → kapasitesi ihtiyaca en yakın */
export function adayPuani(u: Uyari[], ownership: string, kisiSayisi: number | null, gereken: number) {
  const engel = u.some((x) => x.seviye === "ENGEL") ? 1 : 0;
  const kirmizi = u.filter((x) => x.seviye === "KIRMIZI").length;
  const sari = u.filter((x) => x.seviye === "SARI").length;
  const yetmiyor = kisiSayisi != null && kisiSayisi < gereken ? 1 : 0;
  const fazla = kisiSayisi == null ? 999 : Math.max(0, kisiSayisi - gereken);
  return [engel, kirmizi, yetmiyor, ownership === "OWNED" ? 0 : 1, sari, fazla];
}

export function puanKarsilastir(a: number[], b: number[]) {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const d = (a[i] ?? 0) - (b[i] ?? 0);
    if (d) return d;
  }
  return 0;
}

// ---------- Yolcu listesi ----------

export interface ListeRezervasyonu {
  id: string;
  durum: string;
  iletisimAd: string;
  telefon: string | null;
  kisiSayisi: number;
  kalkisNoktasi: string | null;
  tourVehicleId: string | null;
  passengers: { adSoyad: string; sira: number }[];
}

export interface ListeAraci {
  id: string;
  plaka: string;
  sofor: string | null;
}

export type ListeSatiri = {
  sira: number;
  adSoyad: string | null; // null: isim henüz girilmemiş
  iletisimAd: string;
  telefon: string | null;
  kalkisNoktasi: string | null;
};

export type ListeGrubu = { arac: ListeAraci | null; satirlar: ListeSatiri[]; eksikIsim: number };

/**
 * Araç bazında yolcu listesi. Tek araç varsa atanmamış rezervasyonlar o araca yazılır;
 * birden çok araçta atanmamışlar ayrı "Araç atanmamış" grubunda görünür.
 * Rezervasyondaki kişi sayısından az isim girilmişse eksik koltuklar "isim bekleniyor" satırıdır.
 */
export function yolcuListesi(rezervasyonlar: ListeRezervasyonu[], araclar: ListeAraci[]): ListeGrubu[] {
  const aktif = rezervasyonlar.filter((r) => r.durum !== "IPTAL");
  const tekArac = araclar.length === 1 ? araclar[0].id : null;
  const gruplar = new Map<string | null, ListeRezervasyonu[]>();
  for (const a of araclar) gruplar.set(a.id, []);
  for (const r of aktif) {
    const hedef = r.tourVehicleId && gruplar.has(r.tourVehicleId) ? r.tourVehicleId : tekArac;
    if (!gruplar.has(hedef)) gruplar.set(hedef, []);
    gruplar.get(hedef)!.push(r);
  }

  const sonuc: ListeGrubu[] = [];
  for (const [aracId, liste] of Array.from(gruplar.entries())) {
    const satirlar: ListeSatiri[] = [];
    let eksik = 0;
    for (const r of liste) {
      const isimler = [...r.passengers].sort((a, b) => a.sira - b.sira).map((p) => p.adSoyad.trim()).filter(Boolean);
      for (let i = 0; i < Math.max(r.kisiSayisi, isimler.length); i++) {
        const ad = isimler[i] ?? null;
        if (!ad) eksik++;
        satirlar.push({ sira: satirlar.length + 1, adSoyad: ad, iletisimAd: r.iletisimAd, telefon: r.telefon, kalkisNoktasi: r.kalkisNoktasi });
      }
    }
    if (aracId === null && satirlar.length === 0) continue;
    sonuc.push({ arac: araclar.find((a) => a.id === aracId) ?? null, satirlar, eksikIsim: eksik });
  }
  return sonuc;
}
