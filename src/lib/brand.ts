// HollyDem Tur markası. Bu repo yalnızca Demtur (HollyDem Tur) kurulumu için olduğundan
// marka bilgisi ortam değişkeninden değil doğrudan buradan gelir.
// Sunucu kodu (e-posta, Excel) da kullandığı için React içermez.

export const BRAND_NAME = "HollyDem Tur";
/** Menüde marka adının altındaki küçük satır */
export const BRAND_TAGLINE = "Tur ve servis yönetimi";

/** Logodaki renkler (e-posta şablonları gibi Tailwind olmayan yerler için) */
export const BRAND_COLORS = {
  koyu: "#0b3d45",
  turkuaz: "#2fa0a4",
  gunes: "#f2b632",
} as const;
