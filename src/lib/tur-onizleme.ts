// Tur modülü önizlemesi: örnek turlar ve hesaplar (veritabanına yazmaz).
// Boştaki araç önerisi ise gerçek araç ve puantaj verisinden hesaplanır.

export type TurDurumu = "TASLAK" | "SATISTA" | "DOLDU" | "TAMAMLANDI";
export type YolcuDurumu = "ODENDI" | "KAPORA" | "BEKLIYOR";

export interface TurYolcu {
  ad: string;
  kisi: number;
  tutar: number;
  odenen: number;
}

export interface TurGider {
  kalem: string;
  tutar: number;
}

export interface OrnekTur {
  id: string;
  ad: string;
  tarih: Date;
  sure: string;
  kalkisYeri: string;
  kalkisSaati: string;
  kisiBasi: number;
  kontenjan: number;
  plaka: string;
  sofor: string;
  durum: TurDurumu;
  program: [string, string][];
  dahil: string[];
  haric: string[];
  yolcular: TurYolcu[];
  giderler: TurGider[];
}

export interface AracAday {
  id: string;
  plaka: string;
  kisiSayisi: number | null;
  ownership: string;
  sofor?: string | null;
}

export function yolcuDurumu(y: TurYolcu): YolcuDurumu {
  if (y.odenen >= y.tutar) return "ODENDI";
  if (y.odenen > 0) return "KAPORA";
  return "BEKLIYOR";
}

/** Satılan koltuk, beklenen ciro, tahsilat, gider ve tahmini kâr (KDV ayrımı yapılmaz) */
export function turOzet(t: Pick<OrnekTur, "kontenjan" | "yolcular" | "giderler">) {
  const satilan = t.yolcular.reduce((s, y) => s + y.kisi, 0);
  const ciro = t.yolcular.reduce((s, y) => s + y.tutar, 0);
  const tahsilat = t.yolcular.reduce((s, y) => s + Math.min(y.odenen, y.tutar), 0);
  const gider = t.giderler.reduce((s, g) => s + g.tutar, 0);
  return {
    satilan,
    bosKoltuk: Math.max(0, t.kontenjan - satilan),
    doluluk: t.kontenjan > 0 ? satilan / t.kontenjan : 0,
    ciro,
    tahsilat,
    alacak: ciro - tahsilat,
    gider,
    kar: ciro - gider,
  };
}

/**
 * Tur günü kullanılabilecek araçlar: o gün puantajda seferi olmayan, başka tura atanmamış ve
 * kapasitesi yetenler. Özmal araçlar önce (kira ödenmez), sonra kapasitesi ihtiyaca en yakın olan.
 */
export function bosAraclar(
  araclar: AracAday[],
  seferliAracIdleri: Set<string>,
  turdakiPlakalar: Set<string>,
  gerekenKoltuk: number
): AracAday[] {
  return araclar
    .filter((a) => !seferliAracIdleri.has(a.id) && !turdakiPlakalar.has(a.plaka) && (a.kisiSayisi ?? 0) >= gerekenKoltuk)
    .sort((a, b) => {
      const ozmal = Number(b.ownership === "OWNED") - Number(a.ownership === "OWNED");
      if (ozmal) return ozmal;
      return (a.kisiSayisi ?? 0) - (b.kisiSayisi ?? 0);
    });
}

/** Bugünden sonraki ilk `adet` cumartesi (yerel tarih, saat sıfırlanmış) */
export function sonrakiCumartesiler(bugun: Date, adet: number): Date[] {
  const d = new Date(bugun.getFullYear(), bugun.getMonth(), bugun.getDate());
  d.setDate(d.getDate() + ((6 - d.getDay() + 7) % 7 || 7));
  return Array.from({ length: adet }, (_, i) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + i * 7));
}

const ISIMLER = ["A. Yılmaz", "M. Kaya", "S. Demir", "E. Çelik", "Z. Şahin", "B. Arslan", "H. Doğan", "F. Kılıç",
  "C. Aydın", "G. Öztürk", "K. Yıldız", "N. Koç", "T. Kurt", "D. Özdemir", "Y. Aksoy", "R. Polat"];

function yolcular(adet: number, kisiBasi: number, tohum: number): TurYolcu[] {
  const sonuc: TurYolcu[] = [];
  for (let i = 0; i < adet; i++) {
    const kisi = [1, 2, 2, 3, 1, 4][(i + tohum) % 6];
    const tutar = kisi * kisiBasi;
    const odeme = (i + tohum) % 5;
    sonuc.push({ ad: ISIMLER[(i * 3 + tohum) % ISIMLER.length], kisi, tutar, odenen: odeme < 2 ? tutar : odeme < 4 ? Math.round(tutar * 0.3) : 0 });
  }
  return sonuc;
}

/** Görüşmede her zaman güncel görünsün diye tarihler bugüne göre üretilir */
export function ornekTurlar(bugun: Date): OrnekTur[] {
  const [c1, c2, c3, c4] = sonrakiCumartesiler(bugun, 4);
  const pazar = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1);
  return [
    {
      id: "kartepe", ad: "Kartepe Kar Turu", tarih: c1, sure: "Günübirlik", kalkisYeri: "İzmit Otogar", kalkisSaati: "07:00",
      kisiBasi: 1450, kontenjan: 31, plaka: "41 DMR 206", sofor: "Emre Özdemir", durum: "SATISTA",
      program: [["07:00", "Buluşma ve hareket"], ["09:00", "Kartepe'ye varış, kahvaltı"], ["10:00", "Kayak merkezinde serbest zaman"], ["14:00", "Öğle yemeği"], ["16:30", "Dönüş"]],
      dahil: ["Ulaşım", "Kahvaltı", "Rehberlik", "Seyahat sigortası"], haric: ["Kayak ekipmanı", "Teleferik"],
      yolcular: yolcular(10, 1450, 1),
      giderler: [{ kalem: "Yakıt", tutar: 3200 }, { kalem: "Otoyol ve köprü", tutar: 900 }, { kalem: "Rehber", tutar: 2500 }, { kalem: "Kahvaltı", tutar: 6200 }, { kalem: "Şoför yevmiyesi", tutar: 1500 }],
    },
    {
      id: "abant", ad: "Abant Gölü", tarih: pazar(c1), sure: "Günübirlik", kalkisYeri: "İzmit Otogar", kalkisSaati: "07:30",
      kisiBasi: 1250, kontenjan: 27, plaka: "41 DMY 199", sofor: "Serkan Kurt", durum: "SATISTA",
      program: [["07:30", "Hareket"], ["10:00", "Göl çevresinde yürüyüş"], ["12:30", "Öğle yemeği"], ["14:00", "Serbest zaman"], ["16:00", "Dönüş"]],
      dahil: ["Ulaşım", "Kahvaltı", "Rehberlik"], haric: ["Öğle yemeği", "Fayton"],
      yolcular: yolcular(11, 1250, 2),
      giderler: [{ kalem: "Yakıt", tutar: 4100 }, { kalem: "Otoyol ve köprü", tutar: 1100 }, { kalem: "Rehber", tutar: 2500 }, { kalem: "Kahvaltı", tutar: 5400 }, { kalem: "Şoför yevmiyesi", tutar: 1500 }],
    },
    {
      id: "sile", ad: "Şile – Ağva", tarih: c2, sure: "Günübirlik", kalkisYeri: "Gebze Merkez", kalkisSaati: "08:00",
      kisiBasi: 1150, kontenjan: 27, plaka: "41 DMV 192", sofor: "Halil Koç", durum: "SATISTA",
      program: [["08:00", "Hareket"], ["10:00", "Şile feneri ve kalesi"], ["12:30", "Ağva'da öğle yemeği"], ["14:00", "Göksu deresi tekne turu"], ["17:00", "Dönüş"]],
      dahil: ["Ulaşım", "Rehberlik"], haric: ["Tekne turu", "Yemekler"],
      yolcular: yolcular(3, 1150, 3),
      giderler: [{ kalem: "Yakıt", tutar: 3600 }, { kalem: "Otoyol ve köprü", tutar: 1400 }, { kalem: "Rehber", tutar: 2500 }, { kalem: "Şoför yevmiyesi", tutar: 1500 }],
    },
    {
      id: "kapadokya", ad: "Kapadokya", tarih: c3, sure: "2 gün 1 gece", kalkisYeri: "İzmit Otogar", kalkisSaati: "23:00",
      kisiBasi: 4900, kontenjan: 31, plaka: "41 DMR 206", sofor: "Emre Özdemir", durum: "SATISTA",
      program: [["1. gün", "Göreme açık hava müzesi, Uçhisar, Paşabağları"], ["Akşam", "Otelde konaklama"], ["2. gün", "Ihlara vadisi, Derinkuyu yeraltı şehri"], ["18:00", "Dönüş"]],
      dahil: ["Ulaşım", "1 gece otel (yarım pansiyon)", "Rehberlik", "Sigorta"], haric: ["Balon turu", "Müze girişleri"],
      yolcular: yolcular(8, 4900, 4),
      giderler: [{ kalem: "Yakıt", tutar: 14500 }, { kalem: "Otoyol ve köprü", tutar: 2800 }, { kalem: "Otel", tutar: 42000 }, { kalem: "Rehber", tutar: 6000 }, { kalem: "Şoför yevmiyesi ve konaklama", tutar: 4500 }],
    },
    {
      id: "bursa", ad: "Bursa – Cumalıkızık", tarih: c4, sure: "Günübirlik", kalkisYeri: "Gebze Merkez", kalkisSaati: "07:30",
      kisiBasi: 1350, kontenjan: 27, plaka: "41 DMY 199", sofor: "Serkan Kurt", durum: "TASLAK",
      program: [["07:30", "Hareket"], ["10:00", "Cumalıkızık köyü ve kahvaltı"], ["12:30", "Ulu Cami, Koza Han"], ["14:00", "İskender molası"], ["17:00", "Dönüş"]],
      dahil: ["Ulaşım", "Köy kahvaltısı", "Rehberlik"], haric: ["Öğle yemeği"],
      yolcular: [],
      giderler: [{ kalem: "Yakıt", tutar: 3900 }, { kalem: "Otoyol ve köprü", tutar: 1700 }, { kalem: "Rehber", tutar: 2500 }],
    },
  ];
}

export interface SeferKaydi {
  vehicleId: string;
  tarih: string; // ISO; gün kısmı (YYYY-MM-DD) kullanılır
  seferSayisi: number;
}

const gunAnahtari = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/**
 * Tur günü seferi olan (meşgul) araçlar.
 * Geçmiş ya da bugünkü bir gün için puantajdaki gerçek sefer; ileri bir tarih için puantaj henüz girilmediğinden
 * aracın son 4 haftada aynı haftanın gününde en az 2 kez sefer yapması "düzenli çalışıyor" sayılır.
 */
export function seferliAraclar(kayitlar: SeferKaydi[], tarih: Date, bugun: Date): Set<string> {
  const hedef = gunAnahtari(tarih);
  const ileri = gunAnahtari(tarih) > gunAnahtari(bugun);
  if (!ileri) {
    return new Set(kayitlar.filter((k) => k.seferSayisi > 0 && k.tarih.slice(0, 10) === hedef).map((k) => k.vehicleId));
  }
  const bitis = gunAnahtari(bugun);
  const bas = gunAnahtari(new Date(bugun.getFullYear(), bugun.getMonth(), bugun.getDate() - 28));
  const sayac = new Map<string, number>();
  for (const k of kayitlar) {
    const gun = k.tarih.slice(0, 10);
    if (k.seferSayisi <= 0 || gun <= bas || gun > bitis) continue;
    const [y, m, d] = gun.split("-").map(Number);
    if (new Date(y, m - 1, d).getDay() !== tarih.getDay()) continue;
    sayac.set(`${k.vehicleId}|${gun}`, 1);
  }
  const arac = new Map<string, number>();
  for (const anahtar of Array.from(sayac.keys())) {
    const id = anahtar.split("|")[0];
    arac.set(id, (arac.get(id) ?? 0) + 1);
  }
  return new Set(Array.from(arac.entries()).filter(([, n]) => n >= 2).map(([id]) => id));
}
