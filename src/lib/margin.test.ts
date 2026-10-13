import { describe, expect, it } from "vitest";
import { calculateMargin } from "./margin";

const rented = { vehicleId: "v1", plaka: "41 A 1", ownership: "RENTED" as const, supplierAd: "Tedarikçi A", kendiAraci: false };
const owned = { vehicleId: "v2", plaka: "41 B 2", ownership: "OWNED" as const, supplierAd: null, kendiAraci: true };
// "Kendi firmamız" işaretli tedarikçinin aracı: kayıtta kiralık, hesapta kendi aracı
const ic = { vehicleId: "v3", plaka: "41 C 3", ownership: "RENTED" as const, supplierAd: "Tantanoğlu", kendiAraci: true };
const ic2 = { vehicleId: "v4", plaka: "41 D 4", ownership: "RENTED" as const, supplierAd: "Tantanoğlu", kendiAraci: true };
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

  it("kendi firmamız tedarikçisinin aracında tedarikçi gideri yok; birim fiyat taşeron fiyatı olarak tutulur", () => {
    const r = calculateMargin({
      trips: [{ ...ic, ...projectA, sefer: 10, birimFiyat: 100, fabrikaFiyati: 150 }],
      extraWorks: [{ ...ic, ...projectA, fiyat: 200, fabrikaFiyati: 300 }],
      vehicleCosts: [{ ...ic, yakit: 400, masraf: 100 }],
    });
    const v = r.vehicles[0];
    expect(v.tedarikciGideri).toBe(0);
    expect(v.gelir).toBe(1500 + 300);
    expect(v.icFiyat).toBe(1000 + 200);
    expect(v.kar).toBe(1800 - 500);
    expect(v.taseronFarki).toBe(1200 - 500); // kendi aracım taşerondan 700 ucuz
    expect(r.totals.tedarikciGideri).toBe(0);
  });

  it("ortak sabit gider o ay sefer yapan kendi araçlarına eşit dağıtılır, kiralığa dağıtılmaz", () => {
    const r = calculateMargin({
      trips: [
        { ...ic, ...projectA, sefer: 10, birimFiyat: 100, fabrikaFiyati: 200 },
        { ...ic2, ...projectA, sefer: 2, birimFiyat: 100, fabrikaFiyati: 200 },
        { ...rented, ...projectA, sefer: 5, birimFiyat: 100, fabrikaFiyati: 150 },
      ],
      extraWorks: [],
      vehicleCosts: [],
      fixedCosts: [
        { aylikTutar: 1000, vehicle: null }, // şoför maaşları toplamı
        { aylikTutar: 300, vehicle: ic }, // ic aracının kredisi
      ],
    });
    const byId = Object.fromEntries(r.vehicles.map((v) => [v.vehicleId, v]));
    expect(byId.v3.sabit).toBe(500 + 300);
    expect(byId.v4.sabit).toBe(500);
    expect(byId.v1.sabit).toBe(0);
    expect(r.totals.sabit).toBe(1300);
    expect(r.totals.kar).toBe(2400 + 750 - 500 - 1300);
  });

  it("sefer yapan kendi aracı yoksa ortak sabit gider dağıtılamaz ama toplam kârdan düşülür", () => {
    const r = calculateMargin({
      trips: [{ ...rented, ...projectA, sefer: 1, birimFiyat: 100, fabrikaFiyati: 150 }],
      extraWorks: [],
      vehicleCosts: [],
      fixedCosts: [{ aylikTutar: 400, vehicle: null }],
    });
    expect(r.totals.sabitDagitilamayan).toBe(400);
    expect(r.totals.kar).toBe(50 - 400);
  });

  it("kiralık araçta taşeron farkı yoktur", () => {
    const r = calculateMargin({
      trips: [{ ...rented, ...projectA, sefer: 1, birimFiyat: 100, fabrikaFiyati: 150 }],
      extraWorks: [],
      vehicleCosts: [],
    });
    expect(r.vehicles[0].taseronFarki).toBeNull();
  });
});
