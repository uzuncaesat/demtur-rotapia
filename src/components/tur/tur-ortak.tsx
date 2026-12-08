"use client";

import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { RezervasyonDurumu, TurDurumu } from "@/lib/tur";

type Variant = "success" | "warning" | "default" | "primary" | "destructive";

export const TUR_DURUM: Record<TurDurumu, { ad: string; variant: Variant }> = {
  TASLAK: { ad: "Taslak", variant: "default" },
  SATISTA: { ad: "Satışta", variant: "success" },
  DOLDU: { ad: "Doldu", variant: "primary" },
  TAMAMLANDI: { ad: "Tamamlandı", variant: "default" },
  IPTAL: { ad: "İptal", variant: "destructive" },
};

export const ODEME_DURUM: Record<RezervasyonDurumu, { ad: string; variant: Variant }> = {
  ODENDI: { ad: "Ödendi", variant: "success" },
  KAPORA: { ad: "Kapora", variant: "warning" },
  BEKLIYOR: { ad: "Ödeme bekliyor", variant: "destructive" },
  IADE_BEKLIYOR: { ad: "İade bekliyor", variant: "warning" },
  IPTAL: { ad: "İptal", variant: "default" },
};

export function TurDurumRozeti({ durum }: { durum: string }) {
  const d = TUR_DURUM[durum as TurDurumu] ?? { ad: durum, variant: "default" as const };
  return <Badge variant={d.variant}>{d.ad}</Badge>;
}

export function Doluluk({ satilan, kontenjan }: { satilan: number; kontenjan: number }) {
  const oran = kontenjan ? Math.min(1, satilan / kontenjan) : 0;
  return (
    <div className="flex items-center gap-2">
      <div className="h-1.5 w-20 overflow-hidden rounded-full bg-white/10">
        <div className="h-full rounded-full bg-gradient-to-r from-marka-400 to-gunes-400" style={{ width: `${oran * 100}%` }} />
      </div>
      <span className="text-sm tabular-nums">
        {satilan}/{kontenjan}
      </span>
    </div>
  );
}

/** "YYYY-AA-GG" → "Cmt 12 Aralık 2026" (saat dilimi kaymasın diye UTC) */
export function gunYaz(gun: string, yilli = true) {
  const d = new Date(`${gun}T00:00:00.000Z`);
  const o: Intl.DateTimeFormatOptions = { timeZone: "UTC", weekday: "short", day: "numeric", month: "long", ...(yilli ? { year: "numeric" } : {}) };
  return d.toLocaleDateString("tr-TR", o);
}

export function tarihAraligi(baslangic: string, bitis: string | null) {
  return bitis && bitis !== baslangic ? `${gunYaz(baslangic, false)} – ${gunYaz(bitis)}` : gunYaz(baslangic);
}

export function Ozetkutusu({ ad, deger, ton }: { ad: string; deger: string; ton?: "iyi" | "kotu" }) {
  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
      <p className="text-[11px] text-muted-foreground">{ad}</p>
      <p className={cn("text-base font-semibold tabular-nums", ton === "iyi" && "text-emerald-400", ton === "kotu" && "text-red-400")}>{deger}</p>
    </div>
  );
}

export async function apiIstek<T = unknown>(url: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  const { json, ...rest } = init ?? {};
  const res = await fetch(url, {
    ...rest,
    ...(json !== undefined ? { body: JSON.stringify(json), headers: { "Content-Type": "application/json" } } : {}),
  });
  const veri = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((veri as { error?: string }).error || "İşlem başarısız");
  return veri as T;
}
