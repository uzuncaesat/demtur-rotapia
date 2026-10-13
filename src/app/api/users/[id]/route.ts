import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdminAuth, getOrgId, handleOrgError } from "@/lib/api-auth";
import { findOrgUser } from "@/lib/org-access";
import { logAudit } from "@/lib/audit";

export const dynamic = "force-dynamic";

const ALLOWED_ROLES = ["USER", "MANAGER", "ADMIN"] as const;

// PATCH - Kullanıcı rolünü güncelle (sadece ADMIN)
export async function PATCH(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const auth = await requireAdminAuth();
    if (auth.error) return auth.error;

    const id = params.id;
    const orgId = getOrgId(auth.session!);
    const targetUser = await findOrgUser(id, orgId);
    if (!targetUser) {
      return NextResponse.json(
        { error: "Kullanıcı bulunamadı" },
        { status: 404 }
      );
    }

    const body = await req.json();
    const { role } = body;

    // Fabrika kullanıcısı: rol değişmez, yalnızca bağlı projeler güncellenir
    if (targetUser.role === "FACTORY" || role === "FACTORY") {
      if (targetUser.role !== "FACTORY" || (role && role !== "FACTORY")) {
        return NextResponse.json(
          { error: "Fabrika kullanıcısının rolü değiştirilemez; gerekirse yeni hesap açın." },
          { status: 400 }
        );
      }
      const ids: unknown = body.projectIds;
      if (!Array.isArray(ids) || ids.length === 0 || ids.some((x) => typeof x !== "string")) {
        return NextResponse.json({ error: "En az bir proje seçin" }, { status: 400 });
      }
      const projects = await prisma.project.findMany({
        where: { id: { in: ids as string[] }, organizationId: orgId },
        select: { id: true, ad: true },
      });
      if (projects.length === 0) {
        return NextResponse.json({ error: "Seçilen projeler bulunamadı" }, { status: 400 });
      }
      await prisma.$transaction([
        prisma.factoryAccess.deleteMany({ where: { userId: targetUser.id } }),
        prisma.factoryAccess.createMany({ data: projects.map((p) => ({ userId: targetUser.id, projectId: p.id })) }),
      ]);
      await logAudit(auth.session, {
        action: "UPDATE",
        entity: "USER",
        entityId: targetUser.id,
        summary: `${targetUser.email} fabrika kullanıcısının projeleri güncellendi: ${projects.map((p) => p.ad).join(", ")}`,
      });
      return NextResponse.json({ success: true });
    }

    if (!role || !ALLOWED_ROLES.includes(role)) {
      return NextResponse.json(
        { error: "Geçersiz rol. USER, MANAGER veya ADMIN olmalı." },
        { status: 400 }
      );
    }

    // Son ADMIN'ı rolünden düşürmeyi engelle
    if (role !== "ADMIN") {
      if (targetUser.role === "ADMIN") {
        const adminCount = await prisma.user.count({
          where: { role: "ADMIN", organizationId: orgId },
        });
        if (adminCount <= 1) {
          return NextResponse.json(
            { error: "Son admin kullanıcıyı düşüremezsiniz. En az bir ADMIN kalmalı." },
            { status: 400 }
          );
        }
      }
    }

    const user = await prisma.user.update({
      where: { id },
      data: { role },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
      },
    });

    if (targetUser.role !== user.role) {
      await logAudit(auth.session, {
        action: "UPDATE",
        entity: "USER",
        entityId: user.id,
        summary: `${user.email} kullanıcısının rolü değiştirildi`,
        changes: { role: { from: targetUser.role, to: user.role } },
      });
    }

    return NextResponse.json(user);
  } catch (error) {
    const orgError = handleOrgError(error);
    if (orgError) return orgError;
    console.error("Users PATCH error:", error);
    return NextResponse.json(
      { error: "Kullanıcı güncellenemedi" },
      { status: 500 }
    );
  }
}

// DELETE - Kullanıcı sil (sadece ADMIN)
export async function DELETE(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const auth = await requireAdminAuth();
    if (auth.error) return auth.error;

    const id = params.id;
    const orgId = getOrgId(auth.session!);

    const targetUser = await findOrgUser(id, orgId);

    if (!targetUser) {
      return NextResponse.json(
        { error: "Kullanıcı bulunamadı" },
        { status: 404 }
      );
    }

    // Kendini silmeyi engelle
    if (auth.session!.user.id === id) {
      return NextResponse.json(
        { error: "Kendi hesabınızı silemezsiniz" },
        { status: 400 }
      );
    }

    // Son ADMIN'ı silmeyi engelle
    if (targetUser.role === "ADMIN") {
      const adminCount = await prisma.user.count({
        where: { role: "ADMIN", organizationId: orgId },
      });
      if (adminCount <= 1) {
        return NextResponse.json(
          { error: "Son admin kullanıcıyı silemezsiniz. En az bir ADMIN kalmalı." },
          { status: 400 }
        );
      }
    }

    await prisma.user.delete({
      where: { id },
    });

    await logAudit(auth.session, {
      action: "DELETE",
      entity: "USER",
      entityId: id,
      summary: `${targetUser.email} kullanıcısı silindi`,
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    const orgError = handleOrgError(error);
    if (orgError) return orgError;
    console.error("Users DELETE error:", error);
    return NextResponse.json(
      { error: "Kullanıcı silinemedi" },
      { status: 500 }
    );
  }
}
