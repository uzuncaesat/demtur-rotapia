import { describe, expect, it } from "vitest";
import { formatVehicleDocStatus, getVehicleDocStatus } from "./vehicle-docs";

const now = new Date("2026-10-11T10:00:00Z");

describe("getVehicleDocStatus", () => {
  it("tarih yoksa none", () => {
    expect(getVehicleDocStatus({}, now).level).toBe("none");
  });

  it("süresi geçmiş evrak en kritik olarak öne çıkar", () => {
    const s = getVehicleDocStatus(
      { muayeneBitis: "2026-10-07T00:00:00Z", sigortaBitis: "2026-10-29T00:00:00Z", ruhsatBitis: "2027-05-01" },
      now
    );
    expect(s).toMatchObject({ level: "expired", label: "Muayene", days: -4, expiredCount: 1, soonCount: 1 });
    expect(formatVehicleDocStatus(s)).toBe("Muayene 4 gün geçti +1");
  });

  it("30 gün içindeki evrak yaklaşıyor sayılır", () => {
    const s = getVehicleDocStatus({ sigortaBitis: "2026-10-29T00:00:00Z", ruhsatBitis: "2027-05-01" }, now);
    expect(s).toMatchObject({ level: "soon", label: "Sigorta", days: 18 });
    expect(formatVehicleDocStatus(s)).toBe("Sigorta 18 gün");
  });

  it("bugün biten evrak süresi geçmiş sayılmaz", () => {
    const s = getVehicleDocStatus({ muayeneBitis: "2026-10-11T00:00:00Z" }, now);
    expect(s.level).toBe("soon");
    expect(formatVehicleDocStatus(s)).toBe("Muayene bugün bitiyor");
  });

  it("hepsi uzaktaysa ok", () => {
    expect(getVehicleDocStatus({ ruhsatBitis: "2027-05-01" }, now).level).toBe("ok");
  });
});
