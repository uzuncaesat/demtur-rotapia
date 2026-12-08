export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { z, ZodError } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAuth, getOrgId, handleOrgError } from "@/lib/api-auth";
import { sendEmail } from "@/lib/email";
import { logAudit } from "@/lib/audit";
import { GET as buildSupplierReport } from "../route";
import { BRAND_NAME } from "@/lib/brand";

const MONTHS = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];

const sendSchema = z.object({
  supplierId: z.string().min(1),
  yil: z.coerce.number().int().min(2000).max(2100),
  ay: z.coerce.number().int().min(1).max(12),
});

function escapeHtml(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

// POST - Tedarikçi hakediş raporunu (PDF) tedarikçinin kayıtlı e-postasına gönderir.
// PDF, indirilen raporla birebir aynıdır (aynı rapor kodu, aynı oturumla üretilir).
export async function POST(req: NextRequest) {
  try {
    const { session, error } = await requireAuth();
    if (error) return error;

    if (!process.env.RESEND_API_KEY) {
      return NextResponse.json({ error: "Bu kurulumda e-posta gönderimi ayarlı değil." }, { status: 503 });
    }

    const { supplierId, yil, ay } = sendSchema.parse(await req.json());
    const supplier = await prisma.supplier.findFirst({
      where: { id: supplierId, organizationId: getOrgId(session!) },
      select: { id: true, firmaAdi: true, email: true },
    });
    if (!supplier) return NextResponse.json({ error: "Tedarikçi bulunamadı" }, { status: 404 });
    const to = supplier.email?.trim();
    if (!to || !z.string().email().safeParse(to).success) {
      return NextResponse.json(
        { error: "Tedarikçinin geçerli bir e-posta adresi yok. Tedarikçi kartına e-posta ekleyin." },
        { status: 400 }
      );
    }

    // Raporu mevcut rapor koduyla üret (yetki ve org kontrolleri orada da yapılır)
    const reportUrl = new URL("/api/reports/supplier", req.url);
    reportUrl.search = new URLSearchParams({
      reportType: "supplier",
      supplierId: supplier.id,
      yil: String(yil),
      ay: String(ay),
    }).toString();
    const reportRes = await buildSupplierReport(new NextRequest(reportUrl, { headers: req.headers }));
    if (!reportRes.ok || reportRes.headers.get("content-type") !== "application/pdf") {
      const body = await reportRes.json().catch(() => null);
      return NextResponse.json({ error: body?.error || "Rapor oluşturulamadı" }, { status: reportRes.status || 500 });
    }
    const pdf = Buffer.from(await reportRes.arrayBuffer());
    const reportNo =
      reportRes.headers.get("content-disposition")?.match(/filename="([^"]+)\.pdf"/)?.[1] ??
      `TED-${yil}-${String(ay).padStart(2, "0")}`;

    const donem = `${MONTHS[ay - 1]} ${yil}`;
    // İmza: Ayarlar'daki firma unvanı, yoksa organizasyon adı
    const org = await prisma.organization.findUnique({
      where: { id: getOrgId(session!) },
      select: { name: true, settings: { where: { key: "kvkk.unvan" }, select: { value: true } } },
    });
    const firma = org?.settings[0]?.value?.trim() || org?.name || BRAND_NAME;
    const sent = await sendEmail({
      to,
      replyTo: session!.user.email ?? undefined,
      subject: `${donem} hakediş raporu – ${supplier.firmaAdi}`,
      html: `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 560px; margin: 0 auto; padding: 20px; color: #1f2937;">
          <p style="margin: 0 0 14px; font-size: 14px;">Merhaba ${escapeHtml(supplier.firmaAdi)},</p>
          <p style="margin: 0 0 14px; font-size: 14px;"><strong>${donem}</strong> dönemine ait hakediş raporunuz ektedir (${escapeHtml(reportNo)}.pdf).</p>
          <p style="margin: 0 0 14px; font-size: 14px;">Raporla ilgili sorularınız için bu e-postayı yanıtlayabilirsiniz.</p>
          <p style="margin: 18px 0 0; font-size: 13px; color: #6b7280;">${escapeHtml(firma)}</p>
          <p style="margin: 24px 0 0; font-size: 11px; color: #9ca3af;">Bu e-posta ${BRAND_NAME} üzerinden gönderilmiştir.</p>
        </div>`,
      text: `Merhaba ${supplier.firmaAdi},\n\n${donem} dönemine ait hakediş raporunuz ektedir (${reportNo}.pdf).\nSorularınız için bu e-postayı yanıtlayabilirsiniz.`,
      attachments: [{ filename: `${reportNo}.pdf`, content: pdf }],
    });

    if (!sent.success) {
      console.error("Supplier report email failed:", sent.error);
      return NextResponse.json({ error: "E-posta gönderilemedi. Lütfen daha sonra tekrar deneyin." }, { status: 502 });
    }

    await logAudit(session, {
      action: "CREATE",
      entity: "SUPPLIER",
      entityId: supplier.id,
      summary: `${supplier.firmaAdi} tedarikçisine ${donem} hakediş raporu e-postayla gönderildi (${to})`,
    });

    return NextResponse.json({ success: true, to, reportNo });
  } catch (error) {
    const orgError = handleOrgError(error);
    if (orgError) return orgError;
    if (error instanceof ZodError) {
      return NextResponse.json({ error: "Geçersiz veri", details: error.errors }, { status: 400 });
    }
    console.error("Supplier report send error:", error);
    return NextResponse.json({ error: "Rapor gönderilemedi" }, { status: 500 });
  }
}
