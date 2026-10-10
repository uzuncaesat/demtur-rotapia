import type { Session } from "next-auth";
import { canViewFactoryPrice } from "@/lib/auth";
import { decryptPrice } from "@/lib/price-crypto";

type SessionLike = Session | { user?: { role?: string } } | null | undefined;

export function canViewFactoryPriceFromSession(session: SessionLike): boolean {
  return canViewFactoryPrice(session?.user?.role as Parameters<typeof canViewFactoryPrice>[0]);
}

/** DB'den gelen route — şifreli alanları sayıya çevirir */
export function decryptRoutePrices<T extends {
  birimFiyat: string;
  fabrikaFiyati?: string | null;
}>(route: T): T & { birimFiyat: number; fabrikaFiyati: number | null } {
  return {
    ...route,
    birimFiyat: decryptPrice(route.birimFiyat) ?? 0,
    fabrikaFiyati: route.fabrikaFiyati
      ? decryptPrice(route.fabrikaFiyati)
      : null,
  };
}

export function decryptTimesheetEntryPrices<T extends {
  birimFiyatSnapshot: string;
  fabrikaFiyatSnapshot?: string | null;
}>(entry: T): T & {
  birimFiyatSnapshot: number;
  fabrikaFiyatSnapshot: number | null;
} {
  return {
    ...entry,
    birimFiyatSnapshot: decryptPrice(entry.birimFiyatSnapshot) ?? 0,
    fabrikaFiyatSnapshot: entry.fabrikaFiyatSnapshot
      ? decryptPrice(entry.fabrikaFiyatSnapshot)
      : null,
  };
}

export function decryptExtraWorkPrices<T extends {
  fiyat: string;
  fabrikaFiyati?: string | null;
}>(item: T): T & { fiyat: number; fabrikaFiyati: number | null } {
  return {
    ...item,
    fiyat: decryptPrice(item.fiyat) ?? 0,
    fabrikaFiyati: item.fabrikaFiyati ? decryptPrice(item.fabrikaFiyati) : null,
  };
}

export function decryptFuelEntryPrices<T extends { birimFiyat: string }>(
  entry: T
): T & { birimFiyat: number } {
  return {
    ...entry,
    birimFiyat: decryptPrice(entry.birimFiyat) ?? 0,
  };
}

/** API yanıtı — fabrika fiyatını yetkisiz rollere gösterme */
export function sanitizeRouteForClient<T extends {
  birimFiyat: number;
  fabrikaFiyati?: number | null;
}>(route: T, session: SessionLike): T {
  if (canViewFactoryPriceFromSession(session)) return route;
  return { ...route, fabrikaFiyati: null };
}

export function sanitizeExtraWorkForClient<T extends {
  fiyat: number;
  fabrikaFiyati?: number | null;
}>(item: T, session: SessionLike): T {
  if (canViewFactoryPriceFromSession(session)) return item;
  return { ...item, fabrikaFiyati: null };
}

export function sanitizeTimesheetEntryForClient<T extends {
  birimFiyatSnapshot: number;
  fabrikaFiyatSnapshot?: number | null;
}>(entry: T, session: SessionLike): T {
  if (canViewFactoryPriceFromSession(session)) return entry;
  return { ...entry, fabrikaFiyatSnapshot: null };
}

export function mapRouteForClient<T extends { birimFiyat: string; fabrikaFiyati?: string | null }>(
  route: T,
  session: SessionLike
) {
  return sanitizeRouteForClient(decryptRoutePrices(route), session);
}

export function mapRoutesForClient<T extends { birimFiyat: string; fabrikaFiyati?: string | null }>(
  routes: T[],
  session: SessionLike
) {
  return routes.map((r) => mapRouteForClient(r, session));
}

export function mapExtraWorkForClient<T extends { fiyat: string; fabrikaFiyati?: string | null }>(
  item: T,
  session: SessionLike
) {
  return sanitizeExtraWorkForClient(decryptExtraWorkPrices(item), session);
}

export function mapExtraWorksForClient<T extends { fiyat: string; fabrikaFiyati?: string | null }>(
  items: T[],
  session: SessionLike
) {
  return items.map((i) => mapExtraWorkForClient(i, session));
}

export function mapFuelEntryForClient<T extends { birimFiyat: string }>(entry: T) {
  return decryptFuelEntryPrices(entry);
}

export function mapFuelEntriesForClient<T extends { birimFiyat: string }>(
  entries: T[]
) {
  return entries.map(mapFuelEntryForClient);
}

export function mapTimesheetEntryForClient<
  T extends {
    birimFiyatSnapshot: string;
    fabrikaFiyatSnapshot?: string | null;
    route?: { birimFiyat: string; fabrikaFiyati?: string | null } | null;
  },
>(entry: T, session: SessionLike) {
  const base = sanitizeTimesheetEntryForClient(
    decryptTimesheetEntryPrices(entry),
    session
  );
  if (!entry.route) return base;
  return {
    ...base,
    route: mapRouteForClient(entry.route, session),
  };
}

export function mapTimesheetEntriesForClient<
  T extends {
    birimFiyatSnapshot: string;
    fabrikaFiyatSnapshot?: string | null;
    route?: { birimFiyat: string; fabrikaFiyati?: string | null } | null;
  },
>(entries: T[], session: SessionLike) {
  return entries.map((e) => mapTimesheetEntryForClient(e, session));
}

/** Rapor hesaplamaları — şifreli DB alanlarından sayısal fiyat */
export function resolveTimesheetEntryPrice(
  entry: {
    birimFiyatSnapshot: string;
    fabrikaFiyatSnapshot?: string | null;
    route: { birimFiyat: string; fabrikaFiyati?: string | null };
  },
  useFactoryPricing: boolean
): number {
  if (useFactoryPricing) {
    const fromSnapshot = entry.fabrikaFiyatSnapshot
      ? decryptPrice(entry.fabrikaFiyatSnapshot)
      : null;
    const fromRoute = entry.route.fabrikaFiyati
      ? decryptPrice(entry.route.fabrikaFiyati)
      : null;
    return (
      fromSnapshot ??
      fromRoute ??
      decryptPrice(entry.birimFiyatSnapshot) ??
      0
    );
  }
  return decryptPrice(entry.birimFiyatSnapshot) ?? 0;
}

export function resolveRouteDisplayPrice(
  route: { birimFiyat: string; fabrikaFiyati?: string | null },
  useFactoryPricing: boolean
): number {
  if (useFactoryPricing) {
    return (
      (route.fabrikaFiyati ? decryptPrice(route.fabrikaFiyati) : null) ??
      decryptPrice(route.birimFiyat) ??
      0
    );
  }
  return decryptPrice(route.birimFiyat) ?? 0;
}

export function resolveExtraWorkPrice(
  item: { fiyat: string; fabrikaFiyati?: string | null },
  useFactoryPricing: boolean
): number {
  if (useFactoryPricing) {
    return (
      (item.fabrikaFiyati ? decryptPrice(item.fabrikaFiyati) : null) ??
      decryptPrice(item.fiyat) ??
      0
    );
  }
  return decryptPrice(item.fiyat) ?? 0;
}
