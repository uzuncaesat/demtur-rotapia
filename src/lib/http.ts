// HTTP yanıt yardımcıları

/**
 * Güvenli Content-Disposition başlığı: tırnak/CRLF içeren ham dosya adı başlığa girmez.
 * ASCII yedek ad + RFC 5987 (filename*) ile Türkçe karakterler korunur.
 */
export function contentDisposition(type: "inline" | "attachment", fileName: string): string {
  const cleaned = fileName.replace(/[\r\n"\\/]/g, "_").trim() || "dosya";
  const ascii = cleaned.normalize("NFD").replace(/[^\x20-\x7E]/g, "").trim() || "dosya";
  return `${type}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(cleaned)}`;
}

/** Yüklenen dosyanın gerçekten PDF olup olmadığını içeriğinden (magic bytes) kontrol eder */
export function isPdfBuffer(buffer: Buffer): boolean {
  return buffer.subarray(0, 5).toString("latin1") === "%PDF-";
}
