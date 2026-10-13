import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { canEditFactoryPrice, canGenerateFactoryReport, canManageUsers } from "@/lib/auth";
import { NextResponse } from "next/server";

/**
 * Get session for API routes. Returns 401 JSON if not authenticated.
 * SUPPLIER ve FACTORY (portal) rolleri varsayılan olarak reddedilir (403): yalnızca kendi
 * portal API'lerini ve açıkça izin verilen endpoint'leri kullanabilirler.
 */
export async function requireAuth(options: { allowSupplier?: boolean; allowFactory?: boolean } = {}) {
  const session = await getServerSession(authOptions);
  if (!session?.user) {
    return { session: null, error: NextResponse.json({ error: "Yetkisiz erişim" }, { status: 401 }) };
  }
  if (session.user.role === "SUPPLIER" && !options.allowSupplier) {
    return { session: null, error: NextResponse.json({ error: "Bu işlem için yetkiniz yok" }, { status: 403 }) };
  }
  if (session.user.role === "FACTORY" && !options.allowFactory) {
    return { session: null, error: NextResponse.json({ error: "Bu işlem için yetkiniz yok" }, { status: 403 }) };
  }
  return { session, error: null };
}

/**
 * Get the organizationId filter for multi-tenant Prisma queries.
 * Fail-closed: organizationId yoksa hata fırlatır. Bir user'ın organizationId'si
 * null ise sistem her query'de hata vermeli, yoksa cross-tenant veri sızar.
 */
export function getOrgFilter(session: { user: { organizationId?: string | null } }) {
  if (!session.user.organizationId) {
    throw new OrgRequiredError();
  }
  return { organizationId: session.user.organizationId };
}

/**
 * Get organizationId value (for create operations). Fail-closed.
 */
export function getOrgId(session: { user: { organizationId?: string | null } }): string {
  if (!session.user.organizationId) {
    throw new OrgRequiredError();
  }
  return session.user.organizationId;
}

/**
 * Org filter'a fail-closed davranan sentinel. Endpoint'lerde 403 yanıtına çevirilir.
 */
export class OrgRequiredError extends Error {
  constructor() {
    super("Bu kullanıcının organizasyon kaydı yok. Lütfen sistem yöneticisi ile iletişime geçin.");
    this.name = "OrgRequiredError";
  }
}

/**
 * Auth gerektiren endpoint'lerde org filter hatasını 403'e çevir.
 */
export function handleOrgError(error: unknown): NextResponse | null {
  if (error instanceof OrgRequiredError) {
    return NextResponse.json({ error: error.message }, { status: 403 });
  }
  return null;
}

/**
 * Require ADMIN or MANAGER for factory report generation.
 */
export async function requireFactoryReportAuth() {
  const { session, error } = await requireAuth();
  if (error) return { session: null, error };
  if (!canGenerateFactoryReport(session!.user.role)) {
    return {
      session: null,
      error: NextResponse.json({ error: "Bu raporu oluşturma yetkiniz yok" }, { status: 403 }),
    };
  }
  return { session, error: null };
}

/**
 * Require ADMIN for editing factory price.
 */
export async function requireFactoryPriceEditAuth() {
  const { session, error } = await requireAuth();
  if (error) return { session: null, error };
  if (!canEditFactoryPrice(session!.user.role)) {
    return {
      session: null,
      error: NextResponse.json({ error: "Fabrika fiyatı düzenleme yetkiniz yok" }, { status: 403 }),
    };
  }
  return { session, error: null };
}

/**
 * Require ADMIN for user management.
 */
export async function requireAdminAuth() {
  const { session, error } = await requireAuth();
  if (error) return { session: null, error };
  if (!canManageUsers(session!.user.role)) {
    return {
      session: null,
      error: NextResponse.json({ error: "Kullanıcı yönetimi yetkiniz yok" }, { status: 403 }),
    };
  }
  return { session, error: null };
}
