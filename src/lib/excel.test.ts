import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import { buildWorkbook } from "./excel";

type Row = { ad: string; fiyat: number; not: string };

async function load(buffer: Buffer) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer as unknown as ArrayBuffer);
  return wb;
}

describe("buildWorkbook", () => {
  it("başlık, sütunlar, satırlar ve alt toplamı doğru hücrelere yazar", async () => {
    const buffer = await buildWorkbook([
      {
        name: "Puantaj",
        title: "Puantaj - Haziran 2026",
        columns: [
          { header: "Güzergah", value: (r: Row) => r.ad },
          { header: "Fiyat", value: (r: Row) => r.fiyat, type: "currency" },
          { header: "Not", value: (r: Row) => r.not },
        ],
        rows: [{ ad: "YARIMCA KÖRFEZ", fiyat: 1400, not: "=1+1" }],
        footerValueColumn: 2,
        footer: [{ label: "Toplam", value: 72800 }],
      },
    ]);
    const ws = (await load(buffer)).worksheets[0];

    expect(ws.getCell("A1").value).toBe("Puantaj - Haziran 2026");
    expect(ws.getRow(3).values).toEqual([undefined, "Güzergah", "Fiyat", "Not"]);
    expect(ws.getCell("A4").value).toBe("YARIMCA KÖRFEZ");
    expect(ws.getCell("B4").value).toBe(1400); // sayı olarak (metin değil)
    expect(ws.getCell("B4").numFmt).toContain("₺");
    // "=" ile başlayan metin formül olarak değil, metin olarak saklanır
    expect(ws.getCell("C4").value).toBe("=1+1");
    expect(ws.getCell("C4").formula).toBeUndefined();
    expect(ws.getCell("A6").value).toBe("Toplam");
    expect(ws.getCell("B6").value).toBe(72800);
  });

  it("geçersiz karakterli ve uzun sayfa adlarını Excel kurallarına uydurur", async () => {
    const buffer = await buildWorkbook([
      { name: "Puantaj: Haziran/2026 [test] çok uzun bir sayfa adı", columns: [], rows: [] },
    ]);
    const name = (await load(buffer)).worksheets[0].name;
    expect(name.length).toBeLessThanOrEqual(31);
    expect(name).not.toMatch(/[:\\/?*[\]]/);
  });
});
