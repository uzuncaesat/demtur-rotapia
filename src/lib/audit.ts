import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { decryptPrice, encryptPrice } from "@/lib/price-crypto";

// İşlem geçmişi (audit log). Log yazımı hiçbir zaman asıl işlemi bozmamalı:
// hata olursa yalnızca konsola yazılır.

export type AuditAction = "CREATE" | "UPDATE" | "DELETE" | "LOCK" | "UNLOCK" | "APPROVE";
export type AuditEntity =
  | "ROUTE"
  | "TIMESHEET"
  | "EXTRA_WORK"
  | "USER"
  | "PROJECT"
  | "VEHICLE"
  | "SUPPLIER"
  | "DRIVER"
  | "FIXED_COST"
  | "DEDUCTION"
  | "TOUR"
  | "TOUR_RESERVATION"
  | "TOUR_PAYMENT";

export type AuditChanges = Record<string, { from: unknown; to: unknown }>;

// Bu alanların değerleri log'da şifreli saklanır (DB'deki fiyat şifrelemesiyle tutarlı).
// Anahtar "alan|açıklama" biçiminde olabilir (örn. "birimFiyat|KÖRFEZ (52 sefer)"); tür "|" öncesinden okunur.
export const AUDIT_PRICE_FIELDS = new Set(["birimFiyat", "fabrikaFiyati", "fiyat", "kiraBedeli"]);

export function isAuditPriceField(key: string) {
  return AUDIT_PRICE_FIELDS.has(key.split("|")[0]);
}

/** Fiyat değişikliğini log için şifreli kayıt haline getirir */
export function encryptedPriceChange(from: number | null, to: number | null) {
  return {
    from: from == null ? null : encryptPrice(from),
    to: to == null ? null : encryptPrice(to),
  };
}

interface AuditSession {
  user: { id: string; name?: string | null; email?: string | null; organizationId?: string | null };
}

function normalize(value: unknown): unknown {
  if (value === undefined || value === "") return null;
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return value;
}

/**
 * İki kaydın belirtilen alanlarını karşılaştırır. Fiyat alanları sayısal (çözülmüş)
 * değerlerle verilmeli; çıktıda şifrelenir. Değişiklik yoksa null döner.
 */
export function diffFields(
  before: Record<string, unknown>,
  after: Record<string, unknown>,
  fields: string[]
): AuditChanges | null {
  const changes: AuditChanges = {};
  for (const field of fields) {
    const from = normalize(before[field]);
    const to = normalize(after[field]);
    if (from === to) continue;
    if (AUDIT_PRICE_FIELDS.has(field)) {
      changes[field] = {
        from: typeof from === "number" ? encryptPrice(from) : null,
        to: typeof to === "number" ? encryptPrice(to) : null,
      };
    } else {
      changes[field] = { from, to };
    }
  }
  return Object.keys(changes).length > 0 ? changes : null;
}

/** Log görüntülerken fiyat alanlarını çöz (yalnızca ADMIN ekranında kullanılır) */
export function decryptAuditChanges(changes: unknown): AuditChanges | null {
  if (!changes || typeof changes !== "object") return null;
  const result: AuditChanges = {};
  for (const [field, value] of Object.entries(changes as AuditChanges)) {
    if (isAuditPriceField(field)) {
      const dec = (v: unknown) => {
        if (typeof v !== "string") return v ?? null;
        try {
          return decryptPrice(v);
        } catch {
          return null;
        }
      };
      result[field] = { from: dec(value?.from), to: dec(value?.to) };
    } else {
      result[field] = value;
    }
  }
  return result;
}

export async function logAudit(
  session: AuditSession | null | undefined,
  entry: {
    action: AuditAction;
    entity: AuditEntity;
    entityId: string;
    summary: string;
    changes?: AuditChanges | null;
  }
) {
  const organizationId = session?.user.organizationId;
  if (!session || !organizationId) return;
  try {
    await prisma.auditLog.create({
      data: {
        action: entry.action,
        entity: entry.entity,
        entityId: entry.entityId,
        summary: entry.summary,
        changes: (entry.changes ?? undefined) as Prisma.InputJsonValue | undefined,
        userId: session.user.id,
        userName: session.user.name || session.user.email || "Bilinmiyor",
        organizationId,
      },
    });
  } catch (error) {
    console.error("Audit log error:", error);
  }
}

type TripRow = { routeId: string; tarih: Date; seferSayisi: number };

/**
 * Puantaj sefer girişlerinin önce/sonra özetini çıkarır (gün gün log yerine).
 * Değişiklik yoksa null döner.
 */
export function summarizeTripChanges(
  before: TripRow[],
  after: TripRow[],
  routeNames: Map<string, string>
): { summary: string; changes: AuditChanges } | null {
  const key = (r: TripRow) => `${r.routeId}|${r.tarih.toISOString().slice(0, 10)}`;
  const beforeMap = new Map(before.map((r) => [key(r), r.seferSayisi]));
  const afterMap = new Map(after.map((r) => [key(r), r.seferSayisi]));

  const changedDaysByRoute = new Map<string, number>();
  for (const k of Array.from(new Set([...Array.from(beforeMap.keys()), ...Array.from(afterMap.keys())]))) {
    if ((beforeMap.get(k) ?? 0) !== (afterMap.get(k) ?? 0)) {
      const routeId = k.split("|")[0];
      changedDaysByRoute.set(routeId, (changedDaysByRoute.get(routeId) ?? 0) + 1);
    }
  }
  if (changedDaysByRoute.size === 0) return null;

  const total = (rows: TripRow[], routeId?: string) =>
    rows.filter((r) => !routeId || r.routeId === routeId).reduce((s, r) => s + r.seferSayisi, 0);

  const changes: AuditChanges = {
    toplamSefer: { from: total(before), to: total(after) },
  };
  let changedDays = 0;
  for (const [routeId, days] of Array.from(changedDaysByRoute.entries())) {
    changedDays += days;
    const name = routeNames.get(routeId) ?? "Güzergah";
    changes[`${name} (${days} gün)`] = { from: total(before, routeId), to: total(after, routeId) };
  }

  return {
    summary: `Sefer girişleri güncellendi: ${changedDays} gün değişti, toplam sefer ${total(before)} → ${total(after)}`,
    changes,
  };
}
