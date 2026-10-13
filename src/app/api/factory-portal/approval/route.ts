export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { z, ZodError } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/api-auth";
import { getFactoryProjectIds } from "@/lib/factory-portal";
import { createBulkNotifications } from "@/lib/notifications";
import { logAudit } from "@/lib/audit";

const MONTHS = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];

const approvalSchema = z
  .object({
    projectId: z.string().min(1),
    yil: z.coerce.number().int().min(2000).max(2100),
    ay: z.coerce.number().int().min(1).max(12),
    durum: z.enum(["ONAY", "ITIRAZ"]),
    not: z.string().trim().max(1000).optional().nullable(),
  })
  .refine((d) => d.durum !== "ITIRAZ" || (d.not && d.not.length >= 3), {
    message: "İtiraz için kısa bir açıklama yazın",
    path: ["not"],
  });

// POST - Fabrika kullanıcısı ayın puantajını onaylar ya da itiraz eder (yalnızca kayıt; ay kilitlenmez).
export async function POST(req: NextRequest) {
  try {
    const { session, error } = await requireAuth({ allowFactory: true });
    if (error) return error;
    if (session!.user.role !== "FACTORY") {
      return NextResponse.json({ error: "Bu işlem fabrika kullanıcıları içindir" }, { status: 403 });
    }

    const data = approvalSchema.parse(await req.json());
    const own = await getFactoryProjectIds(session!.user.id);
    const project = own.includes(data.projectId)
      ? await prisma.project.findFirst({
          where: { id: data.projectId, organizationId: session!.user.organizationId ?? "__yok__" },
          select: { id: true, ad: true, organizationId: true },
        })
      : null;
    if (!project) return NextResponse.json({ error: "Proje bulunamadı" }, { status: 404 });

    const userName = session!.user.name || session!.user.email;
    const approval = await prisma.factoryApproval.upsert({
      where: { projectId_yil_ay: { projectId: project.id, yil: data.yil, ay: data.ay } },
      create: {
        projectId: project.id,
        yil: data.yil,
        ay: data.ay,
        durum: data.durum,
        not: data.not || null,
        userId: session!.user.id,
        userName,
      },
      update: { durum: data.durum, not: data.not || null, userId: session!.user.id, userName },
    });

    const donem = `${MONTHS[data.ay - 1]} ${data.yil}`;
    const baslik = data.durum === "ONAY" ? `Fabrika onayı: ${project.ad}` : `Fabrika itirazı: ${project.ad}`;
    const mesaj =
      data.durum === "ONAY"
        ? `${userName}, ${donem} puantajını onayladı.`
        : `${userName}, ${donem} puantajına itiraz etti: ${data.not}`;

    // Yöneticilere bildirim
    const admins = await prisma.user.findMany({
      where: { organizationId: project.organizationId, role: "ADMIN" },
      select: { id: true },
    });
    if (admins.length) await createBulkNotifications(admins.map((a) => a.id), "GENERAL", baslik, mesaj);

    await logAudit(session, {
      action: data.durum === "ONAY" ? "APPROVE" : "UPDATE",
      entity: "PROJECT",
      entityId: project.id,
      summary: mesaj,
    });

    return NextResponse.json(approval);
  } catch (error) {
    if (error instanceof ZodError) {
      return NextResponse.json({ error: error.errors[0]?.message ?? "Geçersiz veri" }, { status: 400 });
    }
    console.error("Factory approval POST error:", error);
    return NextResponse.json({ error: "Kaydedilemedi" }, { status: 500 });
  }
}
