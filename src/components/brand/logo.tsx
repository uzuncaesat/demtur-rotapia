import Image from "next/image";
import { cn } from "@/lib/utils";
import { BRAND_NAME, BRAND_TAGLINE } from "@/lib/brand";

export { BRAND_NAME, BRAND_TAGLINE };

/**
 * HollyDem Tur kare işareti: koyu petrol zemin üzerinde doğan güneş ve dalga
 * (hollydem-tur sitesindeki ikonla aynı). Dar yerlerde (menü şeridi, portal başlığı) kullanılır.
 */
export function BrandMark({ className, title = BRAND_NAME }: { className?: string; title?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={cn("h-8 w-8", className)} role="img" aria-label={title}>
      <rect width="40" height="40" rx="10" fill="#0b3d45" />
      <path d="M9 25a11 11 0 0 1 22 0z" fill="#f2b632" />
      <g stroke="#f2b632" strokeWidth="2.6" strokeLinecap="round">
        <path d="M20 6v4M10.5 10l2.5 3M29.5 10l-2.5 3M5.5 18l3.4 1.2M34.5 18l-3.4 1.2" />
      </g>
      <path d="M7 30c5 2.5 9-2.5 13 0s8 2.5 13 0" fill="none" stroke="#2fa0a4" strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  );
}

/**
 * Yazılı HollyDem Tur logosu (beyaz yazı + sarı güneş; uygulama hep koyu temada).
 * Boyutu yükseklikle verin: className="h-10 w-auto".
 * Logo Instagram profil fotoğrafından kırpıldı (601x190); vektör dosyası gelince değiştirin.
 */
export function BrandLogo({ className, priority = false }: { className?: string; priority?: boolean }) {
  return (
    <Image
      src="/brand/hollydem-tur-beyaz.png"
      width={601}
      height={190}
      alt={BRAND_NAME}
      priority={priority}
      sizes="240px"
      className={cn("h-9 w-auto select-none", className)}
    />
  );
}
