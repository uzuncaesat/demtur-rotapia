// Toplu güzergah fiyat güncellemesi (ör. mazot zammı): yüzde ya da sabit tutar, isteğe bağlı yuvarlama.
import { z } from "zod";

export const YUVARLAMA_SECENEKLERI = [0, 1, 5, 10] as const;

export const bulkPriceSchema = z.object({
  projectIds: z.array(z.string().min(1)).min(1, "En az bir proje seçin").max(200),
  hedef: z.enum(["tedarikci", "fabrika", "ikisi"]),
  tip: z.enum(["yuzde", "tutar"]),
  deger: z.coerce.number().refine((v) => v !== 0, "Değişim 0 olamaz"),
  yuvarlama: z.coerce.number().refine((v) => (YUVARLAMA_SECENEKLERI as readonly number[]).includes(v), "Geçersiz yuvarlama"),
  onizleme: z.boolean().default(true),
});

export type BulkPriceInput = z.infer<typeof bulkPriceSchema>;

/**
 * Yeni fiyat: yüzde → fiyat × (1 + değer/100); tutar → fiyat + değer.
 * yuvarlama 0 ise kuruşa, değilse en yakın 1/5/10 ₺'ye yuvarlanır. Negatif olamaz.
 */
export function applyPriceChange(
  price: number,
  tip: "yuzde" | "tutar",
  deger: number,
  yuvarlama: number
): number {
  const raw = tip === "yuzde" ? price * (1 + deger / 100) : price + deger;
  const rounded = yuvarlama > 0 ? Math.round(raw / yuvarlama) * yuvarlama : Math.round(raw * 100) / 100;
  return Math.max(0, rounded);
}
