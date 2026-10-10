import { describe, expect, it } from "vitest";
import { calculateTimesheetTotals, getDaysInMonth } from "./utils";

describe("calculateTimesheetTotals", () => {
  it("KDV, 5/10 tevkifat ve fatura tutarını hesaplar (canlıdaki örnek puantaj)", () => {
    // 52 sefer × ₺1.400 — Haziran 2026, 41 P 2238
    const totals = calculateTimesheetTotals([{ seferSayisi: 52, birimFiyatSnapshot: 1400, kdvOraniSnapshot: 20 }]);
    expect(totals).toEqual({
      toplam: 72800,
      kdv: 14560,
      araToplam: 87360,
      tevkifat: 7280,
      faturaTutari: 80080,
    });
  });

  it("birden fazla satırı toplar", () => {
    const totals = calculateTimesheetTotals([
      { seferSayisi: 10, birimFiyatSnapshot: 100, kdvOraniSnapshot: 20 },
      { seferSayisi: 5, birimFiyatSnapshot: 200, kdvOraniSnapshot: 20 },
    ]);
    expect(totals.toplam).toBe(2000);
    expect(totals.faturaTutari).toBe(2000 + 400 - 200);
  });

  it("boş listede sıfır döner (varsayılan KDV %20)", () => {
    expect(calculateTimesheetTotals([]).faturaTutari).toBe(0);
  });
});

describe("getDaysInMonth", () => {
  it("ay uzunluklarını ve artık yılı doğru verir", () => {
    expect(getDaysInMonth(2026, 6)).toBe(30);
    expect(getDaysInMonth(2026, 2)).toBe(28);
    expect(getDaysInMonth(2028, 2)).toBe(29);
    expect(getDaysInMonth(2026, 12)).toBe(31);
  });
});
