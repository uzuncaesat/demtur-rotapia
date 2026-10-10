import { encryptPrice } from "@/lib/price-crypto";

export function encryptRoutePrices(data: {
  birimFiyat: number;
  fabrikaFiyati?: number | null;
}) {
  return {
    birimFiyat: encryptPrice(data.birimFiyat),
    fabrikaFiyati:
      data.fabrikaFiyati != null ? encryptPrice(data.fabrikaFiyati) : null,
  };
}

export function encryptExtraWorkPrices(data: {
  fiyat: number;
  fabrikaFiyati?: number | null;
}) {
  return {
    fiyat: encryptPrice(data.fiyat),
    fabrikaFiyati:
      data.fabrikaFiyati != null ? encryptPrice(data.fabrikaFiyati) : null,
  };
}

export function encryptFuelPrice(birimFiyat: number) {
  return encryptPrice(birimFiyat);
}

export function encryptTimesheetSnapshots(route: {
  birimFiyat: string;
  fabrikaFiyati?: string | null;
  kdvOrani: number;
}) {
  return {
    birimFiyatSnapshot: route.birimFiyat,
    fabrikaFiyatSnapshot: route.fabrikaFiyati ?? null,
    kdvOraniSnapshot: route.kdvOrani,
  };
}
