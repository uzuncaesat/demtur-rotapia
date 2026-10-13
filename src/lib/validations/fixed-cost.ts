import { z } from "zod";

export const fixedCostCategories = [
  { value: "SOFOR", label: "Şoför maaşı / SGK" },
  { value: "KREDI", label: "Kredi / amortisman" },
  { value: "SIGORTA", label: "Sigorta / kasko" },
  { value: "VERGI", label: "MTV / vergi" },
  { value: "OTOYOL", label: "HGS / otoyol" },
  { value: "DIGER", label: "Diğer" },
] as const;

const categoryValues = fixedCostCategories.map((c) => c.value) as [string, ...string[]];

/** "2026-10" (input type=month) ↔ 202610 */
const donem = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Dönem YYYY-AA biçiminde olmalı")
  .transform((v) => Number(v.slice(0, 4)) * 100 + Number(v.slice(5, 7)));

export const fixedCostSchema = z
  .object({
    ad: z.string().trim().min(1, "Açıklama zorunludur").max(120),
    kategori: z.enum(categoryValues),
    tutar: z.coerce.number().positive("Tutar 0'dan büyük olmalı").max(100_000_000),
    periyot: z.enum(["AYLIK", "YILLIK"]).default("AYLIK"),
    baslangic: donem,
    bitis: z.union([donem, z.literal(""), z.null()]).optional().transform((v) => (typeof v === "number" ? v : null)),
    vehicleId: z.string().optional().nullable().transform((v) => v || null),
    notlar: z.string().max(500).optional().nullable(),
  })
  .refine((d) => d.bitis == null || d.bitis >= d.baslangic, {
    message: "Bitiş dönemi başlangıçtan önce olamaz",
    path: ["bitis"],
  });

export type FixedCostInput = z.input<typeof fixedCostSchema>;
