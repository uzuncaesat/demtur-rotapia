import ExcelJS from "exceljs";
import { NextResponse } from "next/server";

// Sunucu tarafında .xlsx üretimi (exceljs). Para hücreleri sayı olarak yazılır,
// Excel'de TL formatıyla görünür; böylece kullanıcı toplama/filtreleme yapabilir.

export type ExcelColumnType = "text" | "number" | "currency" | "percent";

export interface ExcelColumn<Row> {
  header: string;
  value: (row: Row) => string | number | null;
  type?: ExcelColumnType;
  width?: number;
}

export interface ExcelSheet<Row> {
  name: string;
  title?: string; // Tablonun üstünde kalın başlık satırı
  columns: ExcelColumn<Row>[];
  rows: Row[];
  footer?: Array<{ label: string; value: number; type?: ExcelColumnType }>;
  footerValueColumn?: number; // Alt toplam değerlerinin yazılacağı sütun (1 tabanlı); varsayılan son sütun
}

const NUM_FMT: Record<ExcelColumnType, string | undefined> = {
  text: undefined,
  number: "#,##0",
  currency: '#,##0.00 "₺"',
  percent: '0.0"%"',
};

// Excel sayfa adı: en fazla 31 karakter, : \ / ? * [ ] yasak
function safeSheetName(name: string) {
  return name.replace(/[:\\/?*[\]]/g, " ").slice(0, 31);
}

export async function buildWorkbook(sheets: ExcelSheet<any>[]): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "UZHAN ERP";
  workbook.created = new Date();

  for (const sheet of sheets) {
    const ws = workbook.addWorksheet(safeSheetName(sheet.name));
    let rowIndex = 1;

    if (sheet.title) {
      const titleRow = ws.getRow(rowIndex++);
      titleRow.getCell(1).value = sheet.title;
      titleRow.font = { bold: true, size: 13 };
      rowIndex++;
    }

    const headerRow = ws.getRow(rowIndex++);
    sheet.columns.forEach((col, i) => {
      const cell = headerRow.getCell(i + 1);
      cell.value = col.header;
      cell.font = { bold: true };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE2E8F0" } };
      cell.border = { bottom: { style: "thin" } };
      ws.getColumn(i + 1).width = col.width ?? Math.max(12, col.header.length + 2);
    });
    ws.views = [{ state: "frozen", ySplit: rowIndex - 1 }];

    for (const row of sheet.rows) {
      const excelRow = ws.getRow(rowIndex++);
      sheet.columns.forEach((col, i) => {
        const cell = excelRow.getCell(i + 1);
        // Metin hücreleri xlsx'te formül olarak çalıştırılmaz
        cell.value = col.value(row);
        const fmt = NUM_FMT[col.type ?? "text"];
        if (fmt) cell.numFmt = fmt;
      });
    }

    if (sheet.footer?.length) {
      rowIndex++;
      const valueCol = sheet.footerValueColumn ?? sheet.columns.length;
      const labelCol = Math.max(1, valueCol - 1);
      for (const item of sheet.footer) {
        const r = ws.getRow(rowIndex++);
        r.getCell(labelCol).value = item.label;
        r.getCell(labelCol).font = { bold: true };
        const cell = r.getCell(valueCol);
        cell.value = item.value;
        cell.font = { bold: true };
        const fmt = NUM_FMT[item.type ?? "currency"];
        if (fmt) cell.numFmt = fmt;
      }
    }
  }

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}

export function xlsxResponse(buffer: Buffer, fileName: string) {
  // Türkçe karakterli dosya adları için RFC 5987 + ASCII yedek
  const ascii = fileName.normalize("NFD").replace(/[^\x20-\x7E]/g, "").replace(/["\\]/g, "");
  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(fileName)}`,
      "Cache-Control": "no-store",
    },
  });
}
