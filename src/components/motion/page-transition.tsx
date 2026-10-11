"use client";

import { usePathname } from "next/navigation";
import { ReactNode } from "react";

/**
 * Sayfa giriş animasyonu (saf CSS, yalnızca giriş).
 * Önceden framer-motion AnimatePresence mode="wait" kullanılıyordu; çıkış animasyonu
 * bazen tamamlanmadığı için yeni sayfa opacity 0'da takılı kalıyordu (menüden tıklayınca
 * sayfa açılmıyor, yenileyince açılıyor). CSS animasyonu bitince eleman normal (görünür)
 * haline döner; animasyon hiç çalışmasa bile içerik görünür kalır.
 */
export function PageTransition({ children }: { children: ReactNode }) {
  const pathname = usePathname();

  return (
    <div key={pathname} className="animate-fade-in-up motion-reduce:animate-none">
      {children}
    </div>
  );
}
