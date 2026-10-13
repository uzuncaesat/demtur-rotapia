import { z } from "zod";

export const deductionCategories = [
  { value: "BAKIM", label: "Bakım / onarım" },
  { value: "CEZA", label: "Ceza" },
  { value: "AVANS", label: "Avans" },
  { value: "YAKIT", label: "Yakıt" },
  { value: "HASAR", label: "Hasar" },
  { value: "DIGER", label: "Diğer" },
] as const;

const categoryValues = deductionCategories.map((c) => c.value) as [string, ...string[]];

export const deductionSchema = z.object({
  supplierId: z.string().min(1, "Tedarikçi seçin"),
  vehicleId: z.string().optional().nullable().transform((v) => v || null),
  yil: z.coerce.number().int().min(2000).max(2100),
  ay: z.coerce.number().int().min(1).max(12),
  kategori: z.enum(categoryValues),
  aciklama: z.string().trim().min(1, "Açıklama zorunludur").max(300),
  tutar: z.coerce.number().positive("Tutar 0'dan büyük olmalı").max(100_000_000),
});

export type DeductionInput = z.input<typeof deductionSchema>;
