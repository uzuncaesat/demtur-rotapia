// KVKK firma bilgilerinin Setting anahtarları (istemci ve sunucu ortak; veritabanı kodu içermez)
export const KVKK_SETTING_KEYS = {
  unvan: "kvkk.unvan",
  adres: "kvkk.adres",
  basvuru: "kvkk.basvuru",
  saklamaYil: "kvkk.saklamaYil",
} as const;

export type KvkkField = keyof typeof KVKK_SETTING_KEYS;
