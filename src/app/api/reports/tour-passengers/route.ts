export const dynamic = "force-dynamic";

import path from "path";
import { NextRequest, NextResponse } from "next/server";
import PdfPrinter from "pdfmake";
import type { Content, TableCell, TDocumentDefinitions } from "pdfmake/interfaces";
import { prisma } from "@/lib/prisma";
import { requireAuth, getOrgId } from "@/lib/api-auth";
import { contentDisposition } from "@/lib/http";
import { gunGoster, yolcuListesi } from "@/lib/tur";
import { turHataYaniti, turKapali, turYukle } from "@/lib/tour-data";

const fonts = {
  Roboto: {
    normal: path.join(process.cwd(), "fonts", "Roboto-Regular.ttf"),
    bold: path.join(process.cwd(), "fonts", "Roboto-Bold.ttf"),
    italics: path.join(process.cwd(), "fonts", "Roboto-Italic.ttf"),
    bolditalics: path.join(process.cwd(), "fonts", "Roboto-BoldItalic.ttf"),
  },
};

// GET ?turId= — araç bazında yolcu listesi (şoföre / rehbere verilir). Ödeme bilgisi içermez.
export async function GET(req: NextRequest) {
  const kapali = turKapali();
  if (kapali) return kapali;
  try {
    const { session, error } = await requireAuth();
    if (error) return error;
    const organizationId = getOrgId(session!);
    const turId = new URL(req.url).searchParams.get("turId");
    if (!turId) return NextResponse.json({ error: "Tur seçilmedi" }, { status: 400 });

    const [tur, org] = await Promise.all([
      turYukle(turId, organizationId),
      prisma.organization.findUnique({ where: { id: organizationId }, select: { name: true } }),
    ]);
    if (!tur) return NextResponse.json({ error: "Tur bulunamadı" }, { status: 404 });

    const gruplar = yolcuListesi(
      tur.reservations,
      tur.vehicles.map((v) => ({ id: v.id, plaka: v.vehicle.plaka, sofor: v.driver?.adSoyad ?? null }))
    );
    const soforTel = new Map(tur.vehicles.map((v) => [v.id, v.driver?.telefon ?? null]));
    const tarih = tur.bitis && tur.bitis.getTime() !== tur.baslangic.getTime() ? `${gunGoster(tur.baslangic)} – ${gunGoster(tur.bitis)}` : gunGoster(tur.baslangic);
    const bilgi = [tarih, tur.sure, tur.kalkisSaati && `Kalkış ${tur.kalkisSaati}`, tur.kalkisYeri].filter(Boolean).join("  ·  ");

    const icerik: Content[] = [
      { text: org?.name ?? "", style: "firma" },
      { text: tur.ad, style: "baslik" },
      { text: bilgi, style: "alt", margin: [0, 2, 0, 10] },
    ];

    if (!gruplar.some((g) => g.satirlar.length)) {
      icerik.push({ text: "Bu turda aktif rezervasyon yok.", italics: true });
    }

    gruplar.forEach((g, i) => {
      if (!g.satirlar.length) return;
      const aracBasligi = g.arac
        ? `${g.arac.plaka}${g.arac.sofor ? `  ·  Şoför: ${g.arac.sofor}` : ""}${soforTel.get(g.arac.id) ? ` (${soforTel.get(g.arac.id)})` : ""}`
        : "Araç atanmamış";
      icerik.push({
        text: [
          { text: aracBasligi, bold: true },
          { text: `   ${g.satirlar.length} yolcu${g.eksikIsim ? `, ${g.eksikIsim} isim bekleniyor` : ""}`, color: g.eksikIsim ? "#c2410c" : "#555555" },
        ],
        margin: [0, i ? 14 : 0, 0, 6],
      });
      const govde: TableCell[][] = [
        [
          { text: "#", style: "th" },
          { text: "Ad soyad", style: "th" },
          { text: "Rezervasyon / telefon", style: "th" },
          { text: "Biniş", style: "th" },
          { text: "İmza", style: "th" },
        ],
        ...g.satirlar.map((s) => [
          { text: String(s.sira), alignment: "right" as const },
          s.adSoyad ? { text: s.adSoyad } : { text: "İsim bekleniyor", italics: true, color: "#c2410c" },
          { text: [s.iletisimAd, s.telefon].filter(Boolean).join("  ·  "), color: "#444444" },
          { text: s.kalkisNoktasi ?? "", color: "#444444" },
          { text: "" },
        ]),
      ];
      icerik.push({
        table: { headerRows: 1, widths: [18, "*", "*", 90, 60], body: govde, dontBreakRows: true },
        layout: {
          hLineWidth: () => 0.5,
          vLineWidth: () => 0.5,
          hLineColor: () => "#bbbbbb",
          vLineColor: () => "#bbbbbb",
          fillColor: (row: number) => (row === 0 ? "#eeeeee" : null),
          paddingTop: () => 4,
          paddingBottom: () => 4,
        },
      });
    });

    const olusturma = new Intl.DateTimeFormat("tr-TR", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Istanbul" }).format(new Date());
    const doc: TDocumentDefinitions = {
      content: icerik,
      defaultStyle: { font: "Roboto", fontSize: 9 },
      styles: {
        firma: { fontSize: 9, color: "#666666" },
        baslik: { fontSize: 15, bold: true },
        alt: { fontSize: 9, color: "#444444" },
        th: { bold: true, fontSize: 8.5 },
      },
      footer: (sayfa: number, toplam: number) => ({
        columns: [
          { text: `Yolcu listesi · ${olusturma} · Kişisel veri içerir, tur sonrası imha edin.`, fontSize: 7, color: "#888888" },
          { text: `${sayfa} / ${toplam}`, alignment: "right", fontSize: 7, color: "#888888" },
        ],
        margin: [36, 10, 36, 0],
      }),
      pageSize: "A4",
      pageMargins: [36, 36, 36, 40],
      info: { title: `${tur.ad} yolcu listesi` },
    };

    const pdf = new PdfPrinter(fonts).createPdfKitDocument(doc);
    const parcalar: Buffer[] = [];
    const tampon = await new Promise<Buffer>((resolve, reject) => {
      pdf.on("data", (c: Buffer) => parcalar.push(c));
      pdf.on("end", () => resolve(Buffer.concat(parcalar)));
      pdf.on("error", reject);
      pdf.end();
    });

    return new NextResponse(new Uint8Array(tampon), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": contentDisposition("attachment", `${tur.ad} yolcu listesi ${tur.baslangic.toISOString().slice(0, 10)}.pdf`),
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return turHataYaniti(error, "Tour passengers PDF", "Yolcu listesi oluşturulamadı");
  }
}
