// Kâr/marj hesaplaması — DB'den bağımsız, çözülmüş (sayısal) fiyatlarla çalışır.
// Tüm tutarlar KDV hariç (net). Yakıt/gider tutarları girildiği gibi alınır.

export type Ownership = "RENTED" | "OWNED";

interface VehicleRef {
  vehicleId: string;
  plaka: string;
  ownership: Ownership;
  supplierAd: string | null;
}

interface ProjectRef {
  projectId: string;
  projectAd: string;
}

export interface MarginTripInput extends VehicleRef, ProjectRef {
  sefer: number;
  birimFiyat: number; // tedarikçiye ödenen (sefer başı)
  fabrikaFiyati: number | null; // fabrikadan alınan (sefer başı); null = tanımsız
}

export interface MarginExtraWorkInput extends VehicleRef, ProjectRef {
  fiyat: number;
  fabrikaFiyati: number | null;
}

export interface MarginVehicleCostInput extends VehicleRef {
  yakit: number;
  masraf: number;
}

interface Amounts {
  gelir: number;
  tedarikciGideri: number;
  kar: number;
  marj: number | null; // kar / gelir (%); gelir 0 ise null
  sefer: number;
  eksikFabrikaFiyati: number; // fabrika fiyatı tanımsız sefer + ek iş sayısı
}

export interface MarginProjectRow extends ProjectRef, Amounts {}

export interface MarginVehicleRow extends VehicleRef, Amounts {
  yakit: number;
  masraf: number;
}

export interface MarginReport {
  totals: Amounts & { yakit: number; masraf: number };
  projects: MarginProjectRow[];
  vehicles: MarginVehicleRow[];
}

function emptyAmounts(): Amounts {
  return { gelir: 0, tedarikciGideri: 0, kar: 0, marj: null, sefer: 0, eksikFabrikaFiyati: 0 };
}

function finalize<T extends Amounts>(row: T, extraCost = 0): T {
  row.kar = row.gelir - row.tedarikciGideri - extraCost;
  row.marj = row.gelir > 0 ? (row.kar / row.gelir) * 100 : null;
  return row;
}

/**
 * Fabrika fiyatı tanımsız kalemlerde gelir = tedarikçi fiyatı kabul edilir (kâr 0),
 * böylece eksik veri kârı yapay olarak düşürmez; sayısı `eksikFabrikaFiyati` ile raporlanır.
 * Özmal araçlarda tedarikçiye ödeme yoktur; maliyeti yakıt + masraftır (araç bazında).
 */
export function calculateMargin(input: {
  trips: MarginTripInput[];
  extraWorks: MarginExtraWorkInput[];
  vehicleCosts: MarginVehicleCostInput[];
}): MarginReport {
  const projects = new Map<string, MarginProjectRow>();
  const vehicles = new Map<string, MarginVehicleRow>();

  const projectRow = (p: ProjectRef) => {
    let row = projects.get(p.projectId);
    if (!row) {
      row = { projectId: p.projectId, projectAd: p.projectAd, ...emptyAmounts() };
      projects.set(p.projectId, row);
    }
    return row;
  };
  const vehicleRow = (v: VehicleRef) => {
    let row = vehicles.get(v.vehicleId);
    if (!row) {
      row = {
        vehicleId: v.vehicleId,
        plaka: v.plaka,
        ownership: v.ownership,
        supplierAd: v.supplierAd,
        yakit: 0,
        masraf: 0,
        ...emptyAmounts(),
      };
      vehicles.set(v.vehicleId, row);
    }
    return row;
  };

  const add = (
    item: VehicleRef & ProjectRef,
    gelir: number,
    gider: number,
    sefer: number,
    eksik: number
  ) => {
    for (const row of [projectRow(item), vehicleRow(item)]) {
      row.gelir += gelir;
      row.tedarikciGideri += gider;
      row.sefer += sefer;
      row.eksikFabrikaFiyati += eksik;
    }
  };

  for (const t of input.trips) {
    if (t.sefer <= 0) continue;
    const gider = t.ownership === "OWNED" ? 0 : t.sefer * t.birimFiyat;
    const missing = t.fabrikaFiyati == null;
    const gelir = missing ? t.sefer * t.birimFiyat : t.sefer * t.fabrikaFiyati!;
    add(t, gelir, gider, t.sefer, missing ? t.sefer : 0);
  }

  for (const ew of input.extraWorks) {
    const missing = ew.fabrikaFiyati == null;
    add(ew, missing ? ew.fiyat : ew.fabrikaFiyati!, ew.fiyat, 0, missing ? 1 : 0);
  }

  for (const c of input.vehicleCosts) {
    if (c.yakit === 0 && c.masraf === 0) continue;
    const row = vehicleRow(c);
    row.yakit += c.yakit;
    row.masraf += c.masraf;
  }

  const projectRows = Array.from(projects.values()).map((r) => finalize(r));
  const vehicleRows = Array.from(vehicles.values()).map((r) => finalize(r, r.yakit + r.masraf));

  const totals = { ...emptyAmounts(), yakit: 0, masraf: 0 };
  for (const r of vehicleRows) {
    totals.gelir += r.gelir;
    totals.tedarikciGideri += r.tedarikciGideri;
    totals.yakit += r.yakit;
    totals.masraf += r.masraf;
    totals.sefer += r.sefer;
    totals.eksikFabrikaFiyati += r.eksikFabrikaFiyati;
  }
  finalize(totals, totals.yakit + totals.masraf);

  return {
    totals,
    projects: projectRows.sort((a, b) => b.kar - a.kar),
    vehicles: vehicleRows.sort((a, b) => b.kar - a.kar),
  };
}
