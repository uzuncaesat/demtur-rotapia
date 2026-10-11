// KVKK aydınlatma metni için firma bilgileri. Yönetici "Ayarlar" sayfasından doldurur (Setting tablosu).
// Her kurulum tek firmalıdır; herkese açık /kvkk sayfası bu firmanın bilgilerini gösterir.
import { prisma } from "@/lib/prisma";
import { KVKK_SETTING_KEYS, type KvkkField } from "@/lib/kvkk-keys";
export type KvkkInfo = Record<KvkkField, string | null> & { hizmetSaglayici: string };

/** Rotapia'yı sağlayan şirketin unvanı (tüm kurulumlarda aynı; Vercel ortam değişkeni) */
export function hizmetSaglayiciUnvani() {
  return process.env.HIZMET_SAGLAYICI_UNVANI?.trim() || "Rotapia yazılım hizmet sağlayıcısı";
}

/** Kurulumdaki firmanın KVKK bilgileri; unvan girilmemişse firma adı kullanılır */
export async function loadKvkkInfo(): Promise<KvkkInfo> {
  const org = await prisma.organization.findFirst({
    where: { users: { some: {} } },
    orderBy: { createdAt: "asc" },
    select: { id: true, name: true, settings: { select: { key: true, value: true } } },
  });
  const values = new Map(org?.settings.map((s) => [s.key, s.value.trim()]) ?? []);
  const get = (field: KvkkField) => values.get(KVKK_SETTING_KEYS[field]) || null;

  return {
    unvan: get("unvan") ?? org?.name ?? null,
    adres: get("adres"),
    basvuru: get("basvuru"),
    saklamaYil: get("saklamaYil"),
    hizmetSaglayici: hizmetSaglayiciUnvani(),
  };
}
