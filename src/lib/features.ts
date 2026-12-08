// Henüz tamamlanmamış modüller için açma/kapama.
// NEXT_PUBLIC_ önekli olduğu için hem sunucu, hem tarayıcı, hem middleware okuyabilir.
// Değiştirildikten sonra yeniden deploy gerekir (build sırasında koda gömülür).

/** SMS modülü taslak: varsayılan kapalı. Açmak için NEXT_PUBLIC_FEATURE_SMS=true */
export const SMS_ENABLED = process.env.NEXT_PUBLIC_FEATURE_SMS === "true";

/** Tur modülü (tur, rezervasyon, araç ataması). Kapalıyken sayfa ve /api/tours uçları 404. Açmak için NEXT_PUBLIC_FEATURE_TUR=true */
export const TUR_ENABLED = process.env.NEXT_PUBLIC_FEATURE_TUR === "true";
