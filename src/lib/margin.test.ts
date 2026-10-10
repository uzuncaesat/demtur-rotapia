import { describe, expect, it } from "vitest";
import { calculateMargin } from "./margin";

const rented = { vehicleId: "v1", plaka: "41 A 1", ownership: "RENTED" as const, supplierAd: "Tedarikçi A" };
const owned = { vehicleId: "v2", plaka: "41 B 2", ownership: "OWNED" as const, supplierAd: null };
const projectA = { projectId: "p1", projectAd: "Proje A" };
const projectB = { projectId: "p2", projectAd: "Proje B" };

describe("calculateMargin", () => {
  it("kiralık araçta gelir = sefer × fabrika fiyatı, gider = sefer × tedarikçi fiyatı", () => {
    const r = calculateMargin({
      trips: [{ ...rented, ...projectA, sefer: 10, birimFiyat: 100, fabrikaFiyati: 130 }],
      extraWorks: [],
      vehicleCosts: [],
    });
    expect(r.totals.gelir).toBe(1300);
    expect(r.totals.tedarikciGideri).toBe(1000);
    expect(r.totals.kar).toBe(300);
    expect(r.totals.marj).toBeCloseTo((300 / 1300) * 100);
    expect(r.projects[0]).toMatchObject({ projectId: "p1", sefer: 10, kar: 300 });
  });

  it("özmal araçta tedarikçi gideri yoktur; yakıt + masraf araç kârından düşülür", () => {
    const r = calculateMargin({
      trips: [{ ...owned, ...projectA, sefer: 5, birimFiyat: 100, fabrikaFiyati: 200 }],
      extraWorks: [],
      vehicleCosts: [{ ...owned, yakit: 300, masraf: 50 }],
    });
    const v = r.vehicles.find((x) => x.vehicleId === "v2")!;
    expect(v.tedarikciGideri).toBe(0);
    expect(v.gelir).toBe(1000);
    expect(v.kar).toBe(1000 - 350);
    // Proje kârına yakıt/masraf dahil değil, toplamda düşülür
    expect(r.projects[0].kar).toBe(1000);
    expect(r.totals.kar).toBe(650);
  });

  it("fabrika fiyatı tanımsızsa gelir = tedarikçi fiyatı (kâr 0) ve eksik sayılır", () => {
    const r = calculateMargin({
      trips: [{ ...rented, ...projectA, sefer: 4, birimFiyat: 100, fabrikaFiyati: null }],
      extraWorks: [{ ...rented, ...projectA, fiyat: 500, fabrikaFiyati: null }],
      vehicleCosts: [],
    });
    expect(r.totals.kar).toBe(0);
    expect(r.totals.eksikFabrikaFiyati).toBe(4 + 1);
  });

  it("ek işler gelire ve gidere eklenir ama sefer sayısına eklenmez", () => {
    const r = calculateMargin({
      trips: [],
      extraWorks: [{ ...rented, ...projectB, fiyat: 400, fabrikaFiyati: 600 }],
      vehicleCosts: [],
    });
    expect(r.totals).toMatchObject({ gelir: 600, tedarikciGideri: 400, kar: 200, sefer: 0 });
  });

  it("satırları kâra göre azalan sıralar, sıfır seferli satırları atlar", () => {
    const r = calculateMargin({
      trips: [
        { ...rented, ...projectA, sefer: 1, birimFiyat: 100, fabrikaFiyati: 110 },
        { ...rented, ...projectB, sefer: 1, birimFiyat: 100, fabrikaFiyati: 300 },
        { ...rented, ...projectB, sefer: 0, birimFiyat: 999, fabrikaFiyati: 999 },
      ],
      extraWorks: [],
      vehicleCosts: [],
    });
    expect(r.projects.map((p) => p.projectId)).toEqual(["p2", "p1"]);
    expect(r.totals.sefer).toBe(2);
  });

  it("veri yoksa marj null döner", () => {
    const r = calculateMargin({ trips: [], extraWorks: [], vehicleCosts: [] });
    expect(r.totals.marj).toBeNull();
    expect(r.vehicles).toEqual([]);
  });
});
