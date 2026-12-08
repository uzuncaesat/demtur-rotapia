export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { createBulkNotifications, notifySupplier } from "@/lib/notifications";
import { sendEmail, documentExpiryEmailHtml } from "@/lib/email";
import { BRAND_NAME } from "@/lib/brand";

// Araç kaydındaki belge bitiş tarihi alanları
const VEHICLE_DATE_FIELDS = [
  { field: "ruhsatBitis", label: "Ruhsat" },
  { field: "sigortaBitis", label: "Trafik Sigortası" },
  { field: "muayeneBitis", label: "Muayene" },
  { field: "koltukSigortasiBitis", label: "Koltuk Sigortası" },
  { field: "calismaRuhsatiBitis", label: "Çalışma Ruhsatı" },
] as const;

interface ExpiryAlert {
  organizationId: string;
  supplierId: string | null;
  itemTitle: string; // e-postada görünen belge adı
  itemSuffix: string; // mesajda: "<ad> <ek> süresi …"
  ownerInfo: string;
  days: number;
  validTo: Date;
}

// Organizasyonun Admin/Manager'larına (ve kiralık araçsa tedarikçiye) bildirim + kritikse e-posta
async function sendExpiryAlert(alert: ExpiryAlert): Promise<number> {
  const { organizationId, supplierId, itemTitle, itemSuffix, ownerInfo, days } = alert;
  const title = `Evrak Süresi Uyarısı - ${days} gün kaldı`;
  const message = `${itemTitle} ${itemSuffix} süresi ${days} gün içinde dolacak. ${ownerInfo}`;
  const validToStr = new Intl.DateTimeFormat("tr-TR").format(alert.validTo);
  const isCritical = days <= 7;
  const emailHtml = isCritical
    ? documentExpiryEmailHtml(itemTitle, ownerInfo, days, validToStr)
    : "";
  let created = 0;

  const adminsAndManagers = await prisma.user.findMany({
    where: { organizationId, role: { in: ["ADMIN", "MANAGER"] } },
    select: { id: true, email: true },
  });

  if (adminsAndManagers.length > 0) {
    await createBulkNotifications(
      adminsAndManagers.map((u) => u.id),
      "DOCUMENT_EXPIRY",
      title,
      message
    );
    created += adminsAndManagers.length;

    if (isCritical) {
      for (const user of adminsAndManagers) {
        await sendEmail({ to: user.email, subject: `[${BRAND_NAME}] ${title}`, html: emailHtml });
      }
    }
  }

  if (supplierId) {
    await notifySupplier(supplierId, "DOCUMENT_EXPIRY", title, message);
    created++;

    if (isCritical) {
      const supplierUsers = await prisma.user.findMany({
        where: { supplierId, role: "SUPPLIER" },
        select: { email: true },
      });
      for (const su of supplierUsers) {
        await sendEmail({ to: su.email, subject: `[${BRAND_NAME}] ${title}`, html: emailHtml });
      }
    }
  }

  return created;
}

// Vercel Cron veya harici cron ile çağrılacak
// Günde 1 kez çalışması yeterli
export async function GET(req: NextRequest) {
  try {
    // Cron secret zorunlu (Vercel Cron "Authorization: Bearer <CRON_SECRET>" gönderir)
    const authHeader = req.headers.get("authorization");
    const cronSecret = process.env.CRON_SECRET;
    if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
      return NextResponse.json({ error: "Yetkisiz" }, { status: 401 });
    }

    const now = new Date();
    const alertDays = [30, 15, 7, 1]; // Bildirim gönderilecek gün eşikleri

    let notificationsCreated = 0;

    for (const days of alertDays) {
      const targetDate = new Date(now);
      targetDate.setDate(targetDate.getDate() + days);

      // O gün süresi dolacak kayıtlar
      const startOfDay = new Date(targetDate);
      startOfDay.setHours(0, 0, 0, 0);
      const endOfDay = new Date(targetDate);
      endOfDay.setHours(23, 59, 59, 999);
      const dayRange = { gte: startOfDay, lte: endOfDay };

      // 1) Yüklenen evraklar (araç / şoför)
      const expiringDocs = await prisma.document.findMany({
        where: { validTo: dayRange },
        select: {
          title: true,
          docType: true,
          validTo: true,
          ownerType: true,
          vehicle: {
            select: { plaka: true, supplierId: true, organizationId: true },
          },
          driver: {
            select: { adSoyad: true, organizationId: true },
          },
        },
      });

      for (const doc of expiringDocs) {
        const organizationId = doc.vehicle?.organizationId ?? doc.driver?.organizationId;
        if (!organizationId || !doc.validTo) continue;

        const ownerInfo =
          doc.ownerType === "VEHICLE" && doc.vehicle
            ? `Araç: ${doc.vehicle.plaka}`
            : doc.ownerType === "DRIVER" && doc.driver
            ? `Şoför: ${doc.driver.adSoyad}`
            : "Bilinmiyor";

        notificationsCreated += await sendExpiryAlert({
          organizationId,
          supplierId: doc.ownerType === "VEHICLE" ? doc.vehicle?.supplierId ?? null : null,
          itemTitle: `${doc.title} (${doc.docType})`,
          itemSuffix: "evrakının",
          ownerInfo,
          days,
          validTo: doc.validTo,
        });
      }

      // 2) Araç kaydındaki belge tarihleri (ruhsat, sigorta, muayene…)
      const expiringVehicles = await prisma.vehicle.findMany({
        where: {
          OR: VEHICLE_DATE_FIELDS.map(({ field }) => ({ [field]: dayRange })),
        },
        select: {
          plaka: true,
          supplierId: true,
          organizationId: true,
          ruhsatBitis: true,
          sigortaBitis: true,
          muayeneBitis: true,
          koltukSigortasiBitis: true,
          calismaRuhsatiBitis: true,
        },
      });

      for (const vehicle of expiringVehicles) {
        if (!vehicle.organizationId) continue;

        for (const { field, label } of VEHICLE_DATE_FIELDS) {
          const date = vehicle[field];
          if (!date || date < startOfDay || date > endOfDay) continue;

          notificationsCreated += await sendExpiryAlert({
            organizationId: vehicle.organizationId,
            supplierId: vehicle.supplierId,
            itemTitle: label,
            itemSuffix: "belgesinin",
            ownerInfo: `Araç: ${vehicle.plaka}`,
            days,
            validTo: date,
          });
        }
      }
    }

    return NextResponse.json({
      success: true,
      notificationsCreated,
      checkedAt: now.toISOString(),
    });
  } catch (error) {
    console.error("Document check cron error:", error);
    return NextResponse.json({ error: "Sunucu hatası" }, { status: 500 });
  }
}
