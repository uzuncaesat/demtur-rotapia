import { describe, expect, it } from "vitest";
import { decryptAuditChanges, diffFields, summarizeTripChanges } from "./audit";

describe("diffFields", () => {
  it("yalnızca değişen alanları döndürür", () => {
    const changes = diffFields({ ad: "KÖRFEZ", km: 35 }, { ad: "KÖRFEZ", km: 40 }, ["ad", "km"]);
    expect(changes).toEqual({ km: { from: 35, to: 40 } });
  });

  it("değişiklik yoksa null döner; boş metin ile null eşit sayılır", () => {
    expect(diffFields({ a: 1, b: "" }, { a: 1, b: null }, ["a", "b"])).toBeNull();
  });

  it("tarihleri gün olarak karşılaştırır", () => {
    const same = diffFields(
      { t: new Date("2026-06-01T00:00:00Z") },
      { t: new Date("2026-06-01T00:00:00Z") },
      ["t"]
    );
    expect(same).toBeNull();
    const changed = diffFields({ t: new Date("2026-06-01T00:00:00Z") }, { t: new Date("2026-07-01T00:00:00Z") }, ["t"]);
    expect(changed).toEqual({ t: { from: "2026-06-01", to: "2026-07-01" } });
  });

  it("fiyat alanlarını şifreli saklar, decryptAuditChanges ile geri çözer", () => {
    const changes = diffFields({ birimFiyat: 1400, fabrikaFiyati: null }, { birimFiyat: 1500, fabrikaFiyati: 1950 }, [
      "birimFiyat",
      "fabrikaFiyati",
    ])!;
    expect(String(changes.birimFiyat.to)).toMatch(/^v1:/);
    expect(JSON.stringify(changes)).not.toContain("1500");
    expect(decryptAuditChanges(changes)).toEqual({
      birimFiyat: { from: 1400, to: 1500 },
      fabrikaFiyati: { from: null, to: 1950 },
    });
  });
});

describe("summarizeTripChanges", () => {
  const t = (routeId: string, day: number, seferSayisi: number) => ({
    routeId,
    tarih: new Date(Date.UTC(2026, 5, day)),
    seferSayisi,
  });
  const names = new Map([
    ["r1", "KÖRFEZ"],
    ["r2", "KARTEPE"],
  ]);

  it("değişen gün sayısını ve güzergah bazında toplamları çıkarır", () => {
    const before = [t("r1", 1, 2), t("r1", 2, 2), t("r2", 1, 1)];
    const after = [t("r1", 1, 2), t("r1", 2, 3), t("r1", 3, 2)];
    const result = summarizeTripChanges(before, after, names)!;
    expect(result.summary).toContain("3 gün değişti");
    expect(result.summary).toContain("5 → 7");
    expect(result.changes).toEqual({
      toplamSefer: { from: 5, to: 7 },
      "KÖRFEZ (2 gün)": { from: 4, to: 7 },
      "KARTEPE (1 gün)": { from: 1, to: 0 },
    });
  });

  it("değişiklik yoksa null döner", () => {
    const rows = [t("r1", 1, 2)];
    expect(summarizeTripChanges(rows, rows, names)).toBeNull();
  });
});
