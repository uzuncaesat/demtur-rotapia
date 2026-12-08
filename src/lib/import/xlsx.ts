// Toplu aktarma: Excel şablonu üretme ve yüklenen dosyayı satırlara çevirme (exceljs).
import ExcelJS from "exceljs";
import { IMPORT_DEFS, headerToKey, type ImportTip, type RawRow } from "./definitions";
import { BRAND_NAME } from "@/lib/brand";

export const IMPORT_MAX_ROWS = 1000;
export const IMPORT_MAX_BYTES = 4 * 1024 * 1024; // Vercel istek gövdesi sınırı ~4,5 MB
const DATA_SHEET = "Veri";

/** Boş şablon: "Veri" sayfasında yalnızca başlıklar, "Nasıl doldurulur" sayfasında açıklama + örnek */
export async function buildImportTemplate(tip: ImportTip): Promise<Buffer> {
  const def = IMPORT_DEFS[tip];
  const wb = new ExcelJS.Workbook();
  wb.creator = BRAND_NAME;
  wb.created = new Date();

  const ws = wb.addWorksheet(DATA_SHEET, { views: [{ state: "frozen", ySplit: 1 }] });
  ws.columns = def.columns.map((c) => ({
    header: c.required ? `${c.header} *` : c.header,
    key: c.key,
    width: c.width ?? Math.max(16, c.header.length + 4),
  }));
  const header = ws.getRow(1);
  header.font = { bold: true, color: { argb: "FFFFFFFF" } };
  header.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF7C3AED" } };
  header.alignment = { vertical: "middle" };
  header.height = 22;
  // Kolay doldurma: metin sütunlarında baştaki sıfırlar (vergi no, telefon) kaybolmasın
  def.columns.forEach((c, i) => {
    if (["vergiNo", "telefon"].includes(c.key)) ws.getColumn(i + 1).numFmt = "@";
  });

  const help = wb.addWorksheet("Nasıl doldurulur");
  help.columns = [
    { header: "Sütun", key: "sutun", width: 26 },
    { header: "Zorunlu", key: "zorunlu", width: 10 },
    { header: "Açıklama", key: "aciklama", width: 60 },
    { header: "Örnek", key: "ornek", width: 30 },
  ];
  help.getRow(1).font = { bold: true };
  for (const c of def.columns) {
    help.addRow({ sutun: c.header, zorunlu: c.required ? "Evet" : "", aciklama: c.note ?? "", ornek: c.example });
  }
  help.addRow({});
  help.addRow({ sutun: "Notlar", aciklama: `Verileri "${DATA_SHEET}" sayfasına, 2. satırdan itibaren girin; başlıkları değiştirmeyin.` });
  help.addRow({ aciklama: "Sistemde zaten olan kayıtlar atlanır (mevcut kayıt değişmez)." });
  help.addRow({ aciklama: `En fazla ${IMPORT_MAX_ROWS} satır. Büyük/küçük harf ve Türkçe karakter farkı önemsizdir.` });

  return Buffer.from(await wb.xlsx.writeBuffer());
}

export class ImportFileError extends Error {}

/** Yüklenen .xlsx → ham satırlar (başlıklar şablonla eşleştirilir) */
export async function readImportFile(tip: ImportTip, buffer: ArrayBuffer): Promise<RawRow[]> {
  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(buffer);
  } catch {
    throw new ImportFileError("Dosya okunamadı. Lütfen şablondan oluşturulmuş bir .xlsx dosyası yükleyin.");
  }
  const ws = wb.getWorksheet(DATA_SHEET) ?? wb.worksheets[0];
  if (!ws) throw new ImportFileError("Dosyada sayfa bulunamadı.");

  const keyByCol = new Map<number, string>();
  ws.getRow(1).eachCell((cell, col) => {
    const key = headerToKey(tip, String(cell.text ?? ""));
    if (key) keyByCol.set(col, key);
  });
  const required = IMPORT_DEFS[tip].columns.filter((c) => c.required);
  const foundKeys = Array.from(keyByCol.values());
  const missing = required.filter((c) => !foundKeys.includes(c.key));
  if (missing.length) {
    throw new ImportFileError(
      `Başlık satırında zorunlu sütun bulunamadı: ${missing.map((c) => c.header).join(", ")}. ` +
        `"${IMPORT_DEFS[tip].baslik}" şablonunu kullandığınızdan emin olun.`
    );
  }

  const rows: RawRow[] = [];
  ws.eachRow({ includeEmpty: false }, (row, satir) => {
    if (satir === 1) return;
    const values: Record<string, unknown> = {};
    keyByCol.forEach((key, col) => {
      values[key] = row.getCell(col).value;
    });
    rows.push({ satir, values });
  });
  if (rows.length > IMPORT_MAX_ROWS) {
    throw new ImportFileError(`Dosyada ${rows.length} satır var; tek seferde en fazla ${IMPORT_MAX_ROWS} satır aktarılabilir.`);
  }
  return rows;
}
