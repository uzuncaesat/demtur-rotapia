import { describe, expect, it } from "vitest";
import { contentDisposition, isPdfBuffer } from "./http";

describe("contentDisposition", () => {
  it("CRLF ve tırnak içeren dosya adını başlığa ham olarak koymaz", () => {
    const header = contentDisposition("attachment", 'kötü"\r\nSet-Cookie: x=1.pdf');
    expect(header).not.toMatch(/[\r\n]/);
    expect(header.match(/"/g)).toHaveLength(2); // yalnızca filename="..." tırnakları
  });

  it("Türkçe adı filename* ile korur, ASCII yedek verir", () => {
    const header = contentDisposition("inline", "Ruhsat Şubat.pdf");
    expect(header).toContain('inline; filename="Ruhsat Subat.pdf"');
    expect(header).toContain("filename*=UTF-8''Ruhsat%20%C5%9Eubat.pdf");
  });
});

describe("isPdfBuffer", () => {
  it("içerikten PDF tanır, uzantı/MIME'a bakmaz", () => {
    expect(isPdfBuffer(Buffer.from("%PDF-1.7\n..."))).toBe(true);
    expect(isPdfBuffer(Buffer.from("<html><script>alert(1)</script>"))).toBe(false);
    expect(isPdfBuffer(Buffer.alloc(0))).toBe(false);
  });
});
