import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { getToken } from "next-auth/jwt";
import { SMS_ENABLED } from "@/lib/features";

// Müşteri başına ayrı kurulum: public kayıt yok, hesapları firma yöneticisi açar.

// Giriş gerektirmeyen sayfalar
const publicPaths = ["/login", "/kvkk", "/api/password-reset"];

// Kaldırılan eski kayıt adresleri → giriş
const legacyRegistrationPaths = ["/register", "/kayit"];

// Auth kontrolünden muaf statik dosya uzantıları
const STATIC_FILE = /\.(?:ico|png|jpg|jpeg|gif|svg|webp|avif|woff2?|ttf|otf|css|js|map|txt|xml|webmanifest)$/i;

const matchesPath = (pathname: string, paths: string[]) =>
  paths.some((p) => pathname === p || pathname.startsWith(p + "/"));

export async function middleware(req: NextRequest) {
  const pathname = req.nextUrl.pathname;

  if (matchesPath(pathname, legacyRegistrationPaths)) {
    return NextResponse.redirect(new URL("/login", req.url));
  }

  // Kapalı modüller (taslak): sayfa → ana sayfa, API → 404
  if (!SMS_ENABLED && matchesPath(pathname, ["/sms", "/api/sms"])) {
    return pathname.startsWith("/api/")
      ? NextResponse.json({ error: "Bu modül etkin değil" }, { status: 404 })
      : NextResponse.redirect(new URL("/", req.url));
  }

  if (matchesPath(pathname, publicPaths)) {
    return NextResponse.next();
  }

  // NextAuth, cron (kendi CRON_SECRET kontrolü var) ve statik dosyalar
  if (
    pathname.startsWith("/api/auth") ||
    pathname.startsWith("/api/cron/") ||
    pathname.startsWith("/_next") ||
    (!pathname.startsWith("/api/") && STATIC_FILE.test(pathname))
  ) {
    return NextResponse.next();
  }

  // Giriş kontrolü
  // Çerez adı (https'te "__Secure-" önekli) isteğin protokolüne göre seçilir.
  // Varsayılan NEXTAUTH_URL'e bakar; değer "https://" ile başlamazsa giriş başarılı olsa da
  // middleware çerezi bulamaz ve kullanıcı sürekli /login'e döner.
  const token = await getToken({
    req,
    secret: process.env.NEXTAUTH_SECRET,
    secureCookie: req.nextUrl.protocol === "https:",
  });

  if (!token) {
    // API çağrıları için 401 JSON; sayfa istekleri için login'e yönlendir
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "Yetkisiz erişim" }, { status: 401 });
    }
    return NextResponse.redirect(new URL("/login", req.url));
  }

  // SUPPLIER rolü sadece /tedarikci (portal) sayfalarına erişebilir - /tedarikciler (liste) ayrı
  const isSupplier = token.role === "SUPPLIER";
  const isSupplierPath = pathname === "/tedarikci" || pathname.startsWith("/tedarikci/");
  const isApiPath = pathname.startsWith("/api/");

  if (isSupplier && !isSupplierPath && !isApiPath) {
    return NextResponse.redirect(new URL("/tedarikci", req.url));
  }

  // FACTORY rolü yalnızca /fabrika (fabrika portalı) sayfalarına erişebilir
  const isFactory = token.role === "FACTORY";
  const isFactoryPath = pathname === "/fabrika" || pathname.startsWith("/fabrika/");

  if (isFactory && !isFactoryPath && !isApiPath) {
    return NextResponse.redirect(new URL("/fabrika", req.url));
  }

  // Diğer roller portal sayfalarına erişemez (kendi rolleri dışında)
  if ((!isSupplier && isSupplierPath) || (!isFactory && isFactoryPath)) {
    return NextResponse.redirect(new URL(isSupplier ? "/tedarikci" : isFactory ? "/fabrika" : "/", req.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    /*
     * Match all request paths except:
     * - api/auth (NextAuth)
     * - _next/static (static files)
     * - _next/image (image optimization)
     * - favicon.ico
     */
    "/((?!api/auth|_next/static|_next/image|favicon.ico).*)",
  ],
};
