import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { passwordSchema } from "@/lib/validations/password";
import { requireAdminAuth, getOrgFilter, getOrgId } from "@/lib/api-auth";
import { logAudit } from "@/lib/audit";

export const dynamic = "force-dynamic";

// FACTORY: fabrika portalı kullanıcısı (yalnızca bağlandığı projeleri görür)
const ALLOWED_ROLES = ["USER", "MANAGER", "ADMIN", "FACTORY"] as const;

const createUserSchema = z
  .object({
    name: z.string().min(2, "İsim en az 2 karakter olmalıdır"),
    email: z.string().email("Geçerli bir e-posta adresi giriniz"),
    password: passwordSchema,
    role: z.enum(ALLOWED_ROLES, {
      errorMap: () => ({ message: "Geçersiz rol." }),
    }),
    projectIds: z.array(z.string().min(1)).max(100).optional(),
  })
  .refine((d) => d.role !== "FACTORY" || (d.projectIds?.length ?? 0) > 0, {
    message: "Fabrika kullanıcısı için en az bir proje seçin",
    path: ["projectIds"],
  });

// GET - Tüm kullanıcıları listele (sadece ADMIN)
export async function GET() {
  try {
    const auth = await requireAdminAuth();
    if (auth.error) return auth.error;

    const users = await prisma.user.findMany({
      where: getOrgFilter(auth.session!),
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        createdAt: true,
        lockedUntil: true,
        factoryAccess: { select: { project: { select: { id: true, ad: true } } } },
      },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json(users);
  } catch (error) {
    console.error("Users GET error:", error);
    return NextResponse.json(
      { error: "Kullanıcılar alınamadı" },
      { status: 500 }
    );
  }
}

// POST - Yeni kullanıcı oluştur (sadece ADMIN)
export async function POST(req: NextRequest) {
  try {
    const auth = await requireAdminAuth();
    if (auth.error) return auth.error;

    let organizationId: string | undefined;
    try {
      organizationId = getOrgId(auth.session!) ?? undefined;
    } catch {
      organizationId = undefined;
    }
    if (!organizationId) {
      return NextResponse.json(
        { error: "Organizasyon kaydı bulunamadı. Sistem yöneticisi ile iletişime geçin." },
        { status: 403 }
      );
    }

    const body = await req.json();
    const data = createUserSchema.parse(body);

    const existingUser = await prisma.user.findUnique({
      where: { email: data.email },
    });
    if (existingUser) {
      return NextResponse.json(
        { error: "Bu e-posta adresi zaten kullanılıyor" },
        { status: 400 }
      );
    }

    // Fabrika kullanıcısının projeleri bu organizasyona ait olmalı
    let projectIds: string[] = [];
    if (data.role === "FACTORY") {
      const projects = await prisma.project.findMany({
        where: { id: { in: data.projectIds ?? [] }, organizationId },
        select: { id: true },
      });
      projectIds = projects.map((p) => p.id);
      if (projectIds.length === 0) {
        return NextResponse.json({ error: "Seçilen projeler bulunamadı" }, { status: 400 });
      }
    }

    const hashedPassword = await bcrypt.hash(data.password, 10);

    const user = await prisma.user.create({
      data: {
        name: data.name,
        email: data.email,
        password: hashedPassword,
        role: data.role,
        emailVerified: true,
        organizationId,
        ...(projectIds.length ? { factoryAccess: { create: projectIds.map((projectId) => ({ projectId })) } } : {}),
      },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        createdAt: true,
      },
    });

    await logAudit(auth.session, {
      action: "CREATE",
      entity: "USER",
      entityId: user.id,
      summary: `${user.name} (${user.email}) kullanıcısı ${user.role} rolüyle eklendi`,
    });

    return NextResponse.json(user, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: error.errors[0].message },
        { status: 400 }
      );
    }
    console.error("Users POST error:", error);
    return NextResponse.json(
      { error: "Kullanıcı oluşturulamadı" },
      { status: 500 }
    );
  }
}
