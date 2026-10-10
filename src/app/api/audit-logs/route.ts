export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdminAuth, getOrgId, handleOrgError } from "@/lib/api-auth";
import { decryptAuditChanges, type AuditChanges } from "@/lib/audit";

const PAGE_SIZE = 50;

// ID taşıyan alanlar: görüntülerken isme çevrilir
const ID_FIELDS = {
  supplierId: "supplier",
  vehicleId: "vehicle",
  projectId: "project",
  driverId: "driver",
} as const;

// GET - İşlem geçmişi (sadece ADMIN). ?entity=&entityId=&cursor=
export async function GET(req: NextRequest) {
  try {
    const { session, error } = await requireAdminAuth();
    if (error) return error;

    const organizationId = getOrgId(session!);
    const { searchParams } = new URL(req.url);
    const entity = searchParams.get("entity");
    const entityId = searchParams.get("entityId");
    const cursor = searchParams.get("cursor");

    const logs = await prisma.auditLog.findMany({
      where: {
        organizationId,
        ...(entity ? { entity } : {}),
        ...(entityId ? { entityId } : {}),
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: PAGE_SIZE + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    });

    const hasMore = logs.length > PAGE_SIZE;
    const page = logs.slice(0, PAGE_SIZE).map((log) => ({
      ...log,
      changes: decryptAuditChanges(log.changes),
    }));

    // Değişikliklerdeki ID'leri isimlere çevir (yalnızca bu organizasyonun kayıtları)
    const ids: Record<keyof typeof ID_FIELDS, Set<string>> = {
      supplierId: new Set(),
      vehicleId: new Set(),
      projectId: new Set(),
      driverId: new Set(),
    };
    for (const log of page) {
      for (const [field, value] of Object.entries(log.changes ?? {})) {
        if (field in ID_FIELDS) {
          for (const v of [value.from, value.to]) {
            if (typeof v === "string") ids[field as keyof typeof ID_FIELDS].add(v);
          }
        }
      }
    }
    const [suppliers, vehicles, projects, drivers] = await Promise.all([
      prisma.supplier.findMany({ where: { id: { in: Array.from(ids.supplierId) }, organizationId }, select: { id: true, firmaAdi: true } }),
      prisma.vehicle.findMany({ where: { id: { in: Array.from(ids.vehicleId) }, organizationId }, select: { id: true, plaka: true } }),
      prisma.project.findMany({ where: { id: { in: Array.from(ids.projectId) }, organizationId }, select: { id: true, ad: true } }),
      prisma.driver.findMany({ where: { id: { in: Array.from(ids.driverId) }, organizationId }, select: { id: true, adSoyad: true } }),
    ]);
    const names = new Map<string, string>([
      ...suppliers.map((s) => [s.id, s.firmaAdi] as [string, string]),
      ...vehicles.map((v) => [v.id, v.plaka] as [string, string]),
      ...projects.map((p) => [p.id, p.ad] as [string, string]),
      ...drivers.map((d) => [d.id, d.adSoyad] as [string, string]),
    ]);
    const resolve = (v: unknown) => (typeof v === "string" ? names.get(v) ?? "(silinmiş kayıt)" : v);

    const result = page.map((log) => {
      if (!log.changes) return log;
      const changes: AuditChanges = {};
      for (const [field, value] of Object.entries(log.changes)) {
        changes[field] = field in ID_FIELDS ? { from: resolve(value.from), to: resolve(value.to) } : value;
      }
      return { ...log, changes };
    });

    return NextResponse.json({
      logs: result,
      nextCursor: hasMore ? page[page.length - 1].id : null,
    });
  } catch (error) {
    const orgError = handleOrgError(error);
    if (orgError) return orgError;
    console.error("Audit logs GET error:", error);
    return NextResponse.json({ error: "İşlem geçmişi alınamadı" }, { status: 500 });
  }
}
