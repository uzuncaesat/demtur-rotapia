#!/usr/bin/env npx tsx
/**
 * Gece yedeği: Vercel Blob'daki tüm evrak dosyalarını bir klasöre indirir.
 * Vercel Blob'un kendi yedeği/silinen dosyayı geri getirme özelliği yoktur.
 *
 * Kullanım: BLOB_READ_WRITE_TOKEN=... npx tsx scripts/yedek-blob.ts <hedef-klasör>
 * Çıktı: dosyalar Blob'daki yollarıyla (driver/<id>/<dosya>.pdf) + manifest.json
 * (Document.storagePath = eski Blob URL'si; geri yüklemede manifest ile eşleştirilir).
 */
import { mkdirSync, writeFileSync } from "fs";
import path from "path";
import { get, list } from "@vercel/blob";

async function streamToBuffer(stream: ReadableStream<Uint8Array>) {
  const chunks: Uint8Array[] = [];
  const reader = stream.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) chunks.push(value);
  }
  return Buffer.concat(chunks);
}

async function main() {
  const outDir = process.argv[2];
  const token = process.env.BLOB_READ_WRITE_TOKEN;
  if (!outDir) throw new Error("Kullanım: npx tsx scripts/yedek-blob.ts <hedef-klasör>");
  if (!token) throw new Error("BLOB_READ_WRITE_TOKEN yok");

  const manifest: { pathname: string; url: string; size: number; uploadedAt: string }[] = [];
  let cursor: string | undefined;
  let bytes = 0;

  do {
    const page = await list({ token, cursor, limit: 1000 });
    for (const blob of page.blobs) {
      // Yol dışına yazmayı engelle
      const target = path.resolve(outDir, blob.pathname);
      if (!target.startsWith(path.resolve(outDir) + path.sep)) {
        throw new Error(`Geçersiz dosya yolu: ${blob.pathname}`);
      }
      const result = await get(blob.url, { access: "private", token });
      if (!result?.stream) throw new Error(`İndirilemedi: ${blob.pathname}`);
      const data = await streamToBuffer(result.stream);
      mkdirSync(path.dirname(target), { recursive: true });
      writeFileSync(target, data);
      bytes += data.length;
      manifest.push({
        pathname: blob.pathname,
        url: blob.url,
        size: blob.size,
        uploadedAt: new Date(blob.uploadedAt).toISOString(),
      });
    }
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);

  mkdirSync(outDir, { recursive: true });
  writeFileSync(path.join(outDir, "manifest.json"), JSON.stringify(manifest, null, 2));
  console.log(`Evrak yedeği: ${manifest.length} dosya, ${(bytes / 1024 / 1024).toFixed(1)} MB`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
});
