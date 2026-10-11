// Araç evrak bitiş tarihleri (Vehicle modelindeki tarih alanları) için ortak durum hesabı.

export const VEHICLE_DOC_FIELDS = [
  { key: "muayeneBitis", label: "Muayene" },
  { key: "sigortaBitis", label: "Sigorta" },
  { key: "koltukSigortasiBitis", label: "Koltuk sig." },
  { key: "ruhsatBitis", label: "Ruhsat" },
  { key: "calismaRuhsatiBitis", label: "Çalışma ruhsatı" },
] as const;

export type VehicleDocKey = (typeof VEHICLE_DOC_FIELDS)[number]["key"];
export type VehicleDocDates = Partial<Record<VehicleDocKey, string | Date | null>>;

/** Bu kadar gün içinde bitecek evrak "yaklaşıyor" sayılır */
export const DOC_WARNING_DAYS = 30;

export interface VehicleDocStatus {
  level: "expired" | "soon" | "ok" | "none";
  /** En kritik evrak: süresi en çok geçmiş ya da en yakında bitecek olan */
  label?: string;
  /** Bugüne göre gün farkı (geçmişse negatif) */
  days?: number;
  expiredCount: number;
  soonCount: number;
}

const DAY = 24 * 60 * 60 * 1000;
const dayStart = (d: Date) => Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());

export function getVehicleDocStatus(vehicle: VehicleDocDates, now: Date = new Date()): VehicleDocStatus {
  const today = dayStart(now);
  const items = VEHICLE_DOC_FIELDS.flatMap(({ key, label }) => {
    const value = vehicle[key];
    if (!value) return [];
    const date = new Date(value);
    if (isNaN(date.getTime())) return [];
    return [{ label, days: Math.round((dayStart(date) - today) / DAY) }];
  });

  if (items.length === 0) return { level: "none", expiredCount: 0, soonCount: 0 };

  const expired = items.filter((i) => i.days < 0);
  const soon = items.filter((i) => i.days >= 0 && i.days <= DOC_WARNING_DAYS);
  const worst = [...items].sort((a, b) => a.days - b.days)[0];
  const level = expired.length > 0 ? "expired" : soon.length > 0 ? "soon" : "ok";

  return {
    level,
    label: level === "ok" ? undefined : worst.label,
    days: level === "ok" ? undefined : worst.days,
    expiredCount: expired.length,
    soonCount: soon.length,
  };
}

/** Rozet metni: "Muayene 4 gün geçti", "Sigorta 18 gün", "Sigorta bugün" */
export function formatVehicleDocStatus(status: VehicleDocStatus): string {
  if (status.level === "none") return "Tarih yok";
  if (status.level === "ok") return "Tamam";
  const { label, days = 0 } = status;
  const extra = status.expiredCount + status.soonCount - 1;
  const base =
    days < 0 ? `${label} ${-days} gün geçti` : days === 0 ? `${label} bugün bitiyor` : `${label} ${days} gün`;
  return extra > 0 ? `${base} +${extra}` : base;
}
