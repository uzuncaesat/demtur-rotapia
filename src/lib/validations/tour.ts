import { z } from "zod";
import { GIDER_KATEGORILERI, ODEME_YONTEMLERI, TUR_DURUMLARI } from "@/lib/tur";

const gun = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Geçerli bir tarih seçin");
const bosluksuz = (azami: number) =>
  z
    .string()
    .trim()
    .max(azami)
    .optional()
    .nullable()
    .transform((v) => v || null);
const satirlar = z
  .array(z.string().trim().max(300))
  .max(40)
  .transform((l) => l.filter(Boolean));

export const tourSchema = z
  .object({
    ad: z.string().trim().min(1, "Tur adı zorunludur").max(140),
    baslangic: gun,
    bitis: z
      .union([gun, z.literal(""), z.null()])
      .optional()
      .transform((v) => v || null),
    sure: z.string().trim().min(1, "Süre zorunludur").max(60),
    kalkisYeri: bosluksuz(200),
    kalkisSaati: bosluksuz(40),
    kontenjan: z.coerce.number().int().min(1, "Kontenjan en az 1 olmalı").max(2000),
    kisiBasiFiyat: z.coerce.number().min(0, "Fiyat negatif olamaz").max(10_000_000),
    durum: z.enum(TUR_DURUMLARI),
    program: z
      .array(z.object({ baslik: z.string().trim().max(80), metin: z.string().trim().max(4000) }))
      .max(30)
      .transform((g) => g.filter((x) => x.baslik || x.metin)),
    dahil: satirlar,
    haric: satirlar,
    notlar: bosluksuz(4000),
  })
  .refine((v) => !v.bitis || v.bitis >= v.baslangic, { message: "Bitiş başlangıçtan önce olamaz", path: ["bitis"] });

export type TourInput = z.input<typeof tourSchema>;

export const reservationSchema = z
  .object({
    iletisimAd: z.string().trim().min(1, "Ad soyad zorunludur").max(120),
    telefon: bosluksuz(30),
    kisiSayisi: z.coerce.number().int().min(1, "En az 1 kişi").max(200),
    tutar: z.coerce.number().min(0, "Tutar negatif olamaz").max(100_000_000),
    kalkisNoktasi: bosluksuz(200),
    notlar: bosluksuz(1000),
    tourVehicleId: z
      .string()
      .optional()
      .nullable()
      .transform((v) => v || null),
    // Yolcu isimleri sonradan da girilebilir; boş satırlar atılır
    yolcular: z
      .array(z.string().trim().max(120))
      .max(200)
      .default([])
      .transform((l) => l.filter(Boolean)),
  })
  .refine((v) => v.yolcular.length <= v.kisiSayisi, { message: "Yolcu ismi sayısı kişi sayısından fazla olamaz", path: ["yolcular"] });

export type ReservationInput = z.input<typeof reservationSchema>;

export const reservationStatusSchema = z.object({ durum: z.enum(["AKTIF", "IPTAL"]) });

export const tourPaymentSchema = z.object({
  tip: z.enum(["ODEME", "IADE"]),
  tutar: z.coerce.number().positive("Tutar 0'dan büyük olmalı").max(100_000_000),
  yontem: z.enum(ODEME_YONTEMLERI),
  tarih: gun,
  aciklama: bosluksuz(300),
});

export const tourExpenseSchema = z.object({
  kategori: z.enum(GIDER_KATEGORILERI),
  aciklama: z.string().trim().min(1, "Açıklama zorunludur").max(200),
  tutar: z.coerce.number().positive("Tutar 0'dan büyük olmalı").max(100_000_000),
  tarih: gun,
});

export const tourVehicleSchema = z.object({
  vehicleId: z.string().min(1, "Araç seçin"),
  driverId: z
    .string()
    .optional()
    .nullable()
    .transform((v) => v || null),
  kiraBedeli: z.coerce.number().min(0).max(100_000_000).optional().nullable(),
  // Kırmızı uyarılar (evrak / şoför belgesi) bu onayla geçilebilir
  onay: z.boolean().default(false),
});

export const tourVehicleUpdateSchema = z.object({
  driverId: z
    .string()
    .optional()
    .nullable()
    .transform((v) => v || null),
  kiraBedeli: z.coerce.number().min(0).max(100_000_000).optional().nullable(),
});
