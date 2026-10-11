"use client";

import { usePathname } from "next/navigation";
import { ReactNode } from "react";

/**
 * Sayfa giriş animasyonu (saf CSS, yalnızca giriş).
 * Önceden framer-motion AnimatePresence mode="wait" kullanılıyordu; çıkış animasyonu
 * bazen tamamlanmadığı için yeni sayfa opacity 0'da takılı kalıyordu (menüden tıklayınca
 * sayfa açılmıyor, yenileyince açılıyor). CSS animasyonu bitince eleman normal (görünür)
 * haline döner. Opacity animasyonu kullanılmaz: tarayıcı animasyonu duraklatırsa (arka plan
 * sekmesi, güç tasarrufu) içerik yine görünür kalır.
 */
export function PageTransition({ children }: { children: ReactNode }) {
  const pathname = usePathname();

  return (
    <div key={pathname} className="animate-rise-in motion-reduce:animate-none">
      {children}
    </div>
  );
}
