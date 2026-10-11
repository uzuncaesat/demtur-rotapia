export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { requireAdminAuth, getOrgId, handleOrgError } from "@/lib/api-auth";
import { findOrgUser } from "@/lib/org-access";
import { passwordSchema } from "@/lib/validations/password";
import { logAudit } from "@/lib/audit";

// POST - Yönetici işlemleri (sadece ADMIN):
//   { action: "reset-password", password }  → şifreyi değiştirir, kilidi açar
//   { action: "unlock" }                    → giriş kilidini kaldırır
export async function POST(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const auth = await requireAdminAuth();
    if (auth.error) return auth.error;

    const target = await findOrgUser(params.id, getOrgId(auth.session!));
    if (!target) {
      return NextResponse.json({ error: "Kullanıcı bulunamadı" }, { status: 404 });
    }

    const body = await req.json().catch(() => null);
    const action = body?.action;

    if (action === "unlock") {
      await prisma.user.update({
        where: { id: target.id },
        data: { failedLoginAttempts: 0, lockedUntil: null },
      });
      await logAudit(auth.session, {
        action: "UPDATE",
        entity: "USER",
        entityId: target.id,
        summary: `${target.email} kullanıcısının giriş kilidi açıldı`,
      });
      return NextResponse.json({ success: true });
    }

    if (action === "reset-password") {
      const parsed = passwordSchema.safeParse(body?.password);
      if (!parsed.success) {
        return NextResponse.json({ error: parsed.error.errors[0].message }, { status: 400 });
      }
      await prisma.user.update({
        where: { id: target.id },
        data: {
          password: await bcrypt.hash(parsed.data, 10),
          failedLoginAttempts: 0,
          lockedUntil: null,
        },
      });
      // Şifrenin kendisi log'a yazılmaz
      await logAudit(auth.session, {
        action: "UPDATE",
        entity: "USER",
        entityId: target.id,
        summary: `${target.email} kullanıcısının şifresi yönetici tarafından sıfırlandı`,
      });
      return NextResponse.json({ success: true });
    }

    return NextResponse.json({ error: "Geçersiz işlem" }, { status: 400 });
  } catch (error) {
    const orgError = handleOrgError(error);
    if (orgError) return orgError;
    console.error("User security POST error:", error);
    return NextResponse.json({ error: "İşlem başarısız" }, { status: 500 });
  }
}
