import { useId } from "react";
import { cn } from "@/lib/utils";

// Müşteriye özel kurulumda marka adı ve işaret harfi ortam değişkeninden gelir (build sırasında gömülür).
// Verilmezse her şey Rotapia olarak kalır.
const OZEL_AD = process.env.NEXT_PUBLIC_MARKA_ADI?.trim();
const OZEL_HARF = process.env.NEXT_PUBLIC_MARKA_HARF?.trim().slice(0, 2);

export const BRAND_NAME = OZEL_AD || "Rotapia";
/** Marka adının altındaki küçük satır: özel kurulumda "Rotapia ile" */
export const BRAND_TAGLINE = OZEL_AD ? "Rotapia ile" : "Servis yönetimi";

/**
 * Rotapia işareti: turuncu → kırmızı degrade kare içinde,
 * başlangıç noktasından hedef iğnesine kıvrılan bir rota çizgisi.
 */
export function RotapiaMark({ className, title = BRAND_NAME }: { className?: string; title?: string }) {
  const id = useId().replace(/:/g, "");
  return (
    <svg viewBox="0 0 48 48" className={cn("h-8 w-8", className)} role="img" aria-label={title}>
      <defs>
        <linearGradient id={`${id}-bg`} x1="4" y1="4" x2="44" y2="44" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#FF8A1F" />
          <stop offset="0.55" stopColor="#FF5A1F" />
          <stop offset="1" stopColor="#E8314F" />
        </linearGradient>
        <linearGradient id={`${id}-shine`} x1="24" y1="2" x2="24" y2="26" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#fff" stopOpacity="0.35" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="44" height="44" rx="13" fill={`url(#${id}-bg)`} />
      <rect x="2" y="2" width="44" height="22" rx="13" fill={`url(#${id}-shine)`} />
      {OZEL_HARF ? (
        <text x="24" y="32.5" textAnchor="middle" fontSize={OZEL_HARF.length > 1 ? 19 : 24} fontWeight="800" fill="#fff"
          fontFamily="inherit">{OZEL_HARF}</text>
      ) : (
      <>
      {/* Rota: kesikli kıvrımlı yol */}
      <path
        d="M13 35 C 13 26, 22 29, 24 23 S 30 14, 34 15"
        fill="none"
        stroke="#fff"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeDasharray="0.1 6.2"
      />
      <path
        d="M13 35 C 13 26, 22 29, 24 23 S 30 14, 34 15"
        fill="none"
        stroke="#fff"
        strokeOpacity="0.35"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      {/* Başlangıç noktası */}
      <circle cx="13" cy="35" r="3.6" fill="#fff" />
      <circle cx="13" cy="35" r="1.5" fill="#E8314F" />
      {/* Hedef iğnesi */}
      <path d="M34 7.5c-3.3 0-6 2.6-6 5.9 0 4.3 6 10.1 6 10.1s6-5.8 6-10.1c0-3.3-2.7-5.9-6-5.9z" fill="#fff" />
      <circle cx="34" cy="13.4" r="2.2" fill="#FF5A1F" />
      </>
      )}
    </svg>
  );
}

/** İşaret + yazı */
export function RotapiaLogo({
  className,
  markClassName,
  textClassName,
}: {
  className?: string;
  markClassName?: string;
  textClassName?: string;
}) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <RotapiaMark className={markClassName} />
      <span className={cn("text-[17px] font-bold tracking-tight text-white", textClassName)}>{BRAND_NAME}</span>
    </span>
  );
}
