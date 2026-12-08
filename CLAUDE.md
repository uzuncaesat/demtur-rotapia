# CLAUDE.md — Rotapia · Demtur kurulumu

> **Bu repo Demtur'a (HollyDem Tur) özel Rotapia kopyasıdır** (github.com/uzuncaesat/demtur-rotapia; 2026-12-08'de ana repodaki `demtur` dalından ayrıldı, commit geçmişi korundu).
> - Ana ürün: github.com/uzuncaesat/ServisYonetimSistemi (yerelde `Desktop/UzhanServisUygulaması`). İki repo otomatik senkron değildir; ana üründeki genel düzeltmeler gerekirse buraya elle alınır (cherry-pick).
> - **Tur modülü yalnızca bu repoda** (kullanıcı kararı, ana Rotapia'ya alınmayacak): `/turlar`, `/api/tours/*`, `/api/reports/tour-passengers`, `src/lib/tur.ts`, `src/lib/tour-data.ts`, `src/components/tur/`, `prisma/demo-tur-seed.ts`. Bayrak: `NEXT_PUBLIC_FEATURE_TUR=true`. Plan: `docs/plans/2026-12-08-tur-modulu.md`.
> - **Marka: HollyDem Tur** (2026-12-08). Ad/alt satır/renk sabitleri `src/lib/brand.ts`; logo `src/components/brand/logo.tsx` (`BrandLogo` beyaz PNG, `BrandMark` kare güneş ikonu), dosyalar `public/brand/`. Renkler Tailwind'de `marka-*` (turkuaz) ve `gunes-*` (sarı); uyarı anlamındaki turuncular (iade, eksik isim, kilit) bilerek turuncu kaldı. `NEXT_PUBLIC_MARKA_*` ortam değişkenleri artık kullanılmıyor.
> - Demtur satış belgeleri `docs/demtur/` (git'e girmez, yalnızca yerelde).
> - Vercel: `rotapia-demo` projesi 2026-12-08'den beri **bu repoya** bağlı. Production dalı `main` → https://rotapia-demo.vercel.app (demo DB; `main`'e her push build sırasında demo DB'ye migration uygular). Diğer dallar Preview olarak deploy edilir ve aynı demo DB'yi kullanır. Eski adres (`rotapia-demo-git-demtur-…`) artık güncellenmez.
> - Demo veritabanı ayarları `.env.demo.local` dosyasında (kullanıcı kopyalar; Claude `.env*` dosyalarını okuyamaz, onlarla komut çalıştıramaz — ilgili komutları kullanıcıya verir).

## 1. Proje Özeti
Personel / servis taşımacılığı firmaları için yönetim sistemi. Firma; fabrikalara (müşteri) servis hizmeti verir, işi kendi araçlarıyla veya tedarikçilerden kiraladığı araçlarla yapar.
- Proje (fabrika işi) → güzergahlar → araç atamaları → **aylık puantaj** (gün × güzergah sefer sayısı)
- Tedarikçi, araç (kiralık `RENTED` / özmal `OWNED`), şoför, evrak (PDF, bitiş tarihi takibi)
- Ek iş / mesai (onay akışlı), özmal araçlar için yakıt ve gider takibi, SMS
- İki fiyat: **birimFiyat** (tedarikçiye ödenen) ve **fabrikaFiyati** (fabrikadan alınan; yalnızca ADMIN görür)
- PDF hakediş raporları (tedarikçi / fabrika / araç bazlı), tedarikçi portalı (`/tedarikci`, SUPPLIER rolü)
- **Dağıtım modeli (KARAR, 2026-10-11): müşteri başına ayrı kurulum.** Her müşteri firma için ayrı Neon veritabanı + ayrı Vercel projesi + müşteriye özel `PRICE_ENCRYPTION_KEY` (satış argümanı: "size özel veritabanı, fiyatlarınız başka kimseyle aynı yerde durmaz"). Ortak veritabanlı çok kiracılı SaaS **hedeflenmiyor**; `organizationId` katmanı ek güvenlik olarak kalır (her kurulumda tek organizasyon). Ayrıntı: `docs/internal/customer-provisioning.md`.

## 2. Teknoloji Yığını
- Next.js **14.2.35** (App Router, sürüm sabitlenmiş), React 18, TypeScript 5 (strict)
- Prisma **5** + PostgreSQL (Neon; `directUrl` migration için)
- NextAuth 4 — Credentials provider, JWT session, bcryptjs
- TanStack Query 5, React Hook Form + Zod 3
- Tailwind 3 + shadcn/ui (Radix), lucide-react, framer-motion, next-themes, recharts
- pdfmake (sunucuda, `fonts/` altındaki Roboto ile), date-fns, date-holidays
- Vercel Blob (private store), Vercel Cron, Upstash Redis (rate limit, opsiyonel), Resend (e-posta)
- SMS (Netgsm / İletimerkezi) — **taslak**, aktif kullanılmıyor. Stripe/abonelik/public kayıt **kaldırıldı** (müşteri başına kurulum; faturalama sözleşmeyle).

## 3. Mimari
- Tek Next.js uygulaması: sayfalar `src/app`, backend `src/app/api/**/route.ts` (ayrı servis yok).
- Sayfalar çoğunlukla `"use client"`; veriyi `fetch("/api/...")` + `useQuery`/`useMutation` ile çeker. Mutasyon sonrası ilgili `queryKey`'ler invalidate edilir (örn. `["suppliers"]`, `["dashboard-stats"]`).
- `src/middleware.ts`: login zorunluluğu (sayfa → `/login` redirect, API → 401), SUPPLIER rolünü `/tedarikci/*`'a kilitler, diğer rolleri oradan uzak tutar. Public kayıt yok: eski `/register` ve `/kayit` → `/login`.
- **Multi-tenancy:** çoğu modelde `organizationId`. API'de `getOrgFilter(session)` / `getOrgId(session)` (`src/lib/api-auth.ts`) — **fail-closed**: org yoksa `OrgRequiredError` fırlatır. `Timesheet`, `Route`, `Document` vb. org'a dolaylı (project/vehicle/driver üzerinden) bağlı.
- **Fiyat şifreleme:** fiyat alanları DB'de AES-256-GCM şifreli string (`v1:iv:tag:data`). Yazarken `src/lib/price-repository.ts`, okurken `src/lib/price-sanitize.ts` (`map*ForClient` → çöz + yetkisiz rolde fabrika fiyatını null'la; raporda `resolve*Price`). Legacy düz sayı string'leri de okunur. Anahtar: `PRICE_ENCRYPTION_KEY`.
- **Fiyat snapshot:** puantaj girişi oluşturulurken güzergahın fiyatları `TimesheetEntry.*Snapshot` alanlarına kopyalanır; güzergah fiyatı sonradan değişse de eski puantaj etkilenmez.
- Puantaj hesabı (`calculateTimesheetTotals`, `src/lib/utils.ts`): Toplam = Σ sefer × birim fiyat; KDV = Toplam × oran; Tevkifat (5/10) = KDV × 0.5; Fatura = Toplam + KDV − Tevkifat.
- Depolama (`src/lib/storage.ts`): `BLOB_READ_WRITE_TOKEN` varsa Vercel Blob (private), yoksa yerel `uploads/`.

## 4. Klasör Yapısı
```
prisma/            schema.prisma, migrations/, seed.ts, ensure-admin.ts
scripts/           migrate-deploy.js (build'de), kurulum-hazirla.ts + kurulum-tamamla.ts (yeni müşteri), ensure-admin.js (artık kullanılmıyor), price key / encrypt
fonts/             pdfmake için Roboto TTF (silme)
docs/              SECURITY_AUDIT.md, internal/customer-provisioning.md
src/middleware.ts  auth + rol yönlendirme
src/app/(auth)/    login (animasyonlu cam kart; kayıt tarafı yalnızca bilgi mesajı)
src/app/(dashboard)/  ana panel; Türkçe route adları: araclar, soforler, tedarikciler, projeler,
                   guzergahlar, puantaj, ek-is, yakit, giderler, raporlar, sms, bildirimler, kullanicilar, ayarlar
src/app/tedarikci/ tedarikçi portalı (SUPPLIER)  — dikkat: /tedarikciler ≠ /tedarikci
src/app/api/       REST endpoint'leri (kaynak başına klasör, [id] alt klasörü)
src/components/ui/ shadcn bileşenleri; layout/ (shell, sidebar, page-header, back-button)
src/lib/           auth, api-auth, prisma, price-*, storage, email, notifications, rate-limit, sms/, validations/
src/types/         ortak tipler, next-auth.d.ts (UserRole)
```

## 5. Önemli Dosyalar
- `src/lib/api-auth.ts` — `requireAuth`, `requireAdminAuth`, `requireFactoryPriceEditAuth`, `requireFactoryReportAuth`, `getOrgFilter`, `getOrgId`, `handleOrgError`
- `src/lib/auth.ts` — NextAuth ayarları + rol yardımcıları (`canViewFactoryPrice` vb.)
- `src/middleware.ts`
- `prisma/schema.prisma`
- `src/lib/price-crypto.ts`, `price-repository.ts`, `price-sanitize.ts`
- `src/lib/validations/*` — Zod şemaları (`index.ts` hepsini re-export eder)
- `src/app/api/reports/supplier/route.ts` — PDF rapor üretimi (~830 satır)
- `src/app/(dashboard)/puantaj/[id]/page.tsx` — Excel benzeri puantaj tablosu

## 6. Komutlar
```bash
npm install
npm run dev              # geliştirme sunucusu (localhost:3000)
npm run build            # prisma generate + migrate deploy + next build  (DB'ye dokunur!)
npm run start
npm run lint             # next lint
npm run db:generate      # prisma generate
npm run db:migrate       # prisma migrate dev (yeni migration)
npm run db:push
npm run db:seed          # demo veri (PRICE_ENCRYPTION_KEY gerekir)
npm run db:studio
npm run db:ensure-admin  # elle çalıştırılır; varsayılan zayıf şifre kullanır, dikkat
npm run price:key        # yeni PRICE_ENCRYPTION_KEY üret
npm run kurulum:hazirla -- --firma "Ad" --kod kod   # yeni müşteri: gizli değerler → .env.<kod>.local
npx tsx --env-file=.env.<kod>.local scripts/kurulum-tamamla.ts --admin-email .. --admin-ad ".."  # firma + ilk ADMIN
npx tsx --env-file=.env.demo.local prisma/demo-seed.ts --onay   # demo kurulumu sıfırla/doldur
npm run db:encrypt-prices  # mevcut düz fiyatları şifrele (bir kez)
npm run typecheck       # tip kontrolü (tsc --noEmit)
npm test                # Vitest birim testleri (src/**/*.test.ts)
npm run test:watch
```
Testler yalnızca saf fonksiyonları kapsar (`margin`, `audit`, `price-crypto`, `utils`, `excel`). `test/setup.ts` DB adresini kapalı porta yönlendirir — testlerde gerçek DB'ye bağlanılamaz. GitHub Actions (`.github/workflows/ci.yml`) her push'ta typecheck + test çalıştırır. Not: `npm run build` migration'ı hedef DB'ye uygular — yerel kontrol için `npx tsc --noEmit` / `npm run lint` tercih et.

## 7. Ortam ve Konfigürasyon
Şablon: `.env.example`. Değerleri asla commit etme / loglama.
- `DATABASE_URL`, `DIRECT_DATABASE_URL` — Postgres (direct boşsa `migrate-deploy.js` pooler URL'den türetir)
- `NEXTAUTH_URL`, `NEXTAUTH_SECRET` — zorunlu
- `PRICE_ENCRYPTION_KEY` — 32 byte (64 hex / base64); yoksa fiyat okuma/yazma patlar. Anahtar değişirse mevcut veri okunamaz.
- `ADMIN_PASSWORD`, `MANAGER_PASSWORD` — ensure-admin / seed (boşsa zayıf varsayılan kullanılır)
- `BLOB_READ_WRITE_TOKEN` — Vercel Blob
- `RESEND_API_KEY`, `RESEND_FROM_EMAIL` — e-posta
- `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` — rate limit (yoksa devre dışı)
- `CRON_SECRET` — `/api/cron/check-documents` (vercel.json: her gün 08:00)
- Taslak: `SMS_PROVIDER` (`CONSOLE` varsayılan), `NETGSM_*`, `ILETIMERKEZI_*`
- `.cursor/rules/vercel-deployment.mdc`: production'da `NEXTAUTH_SECRET` yoksa NO_SECRET hatası; env değişikliğinden sonra mutlaka redeploy.

## 8. Kod Konvansiyonları
- **Dil:** Domain alan adları, UI metinleri, hata mesajları ve yorumlar **Türkçe** (`firmaAdi`, `plaka`, `seferSayisi`, `birimFiyat`, `tarih`). Teknik/genel tanımlayıcılar İngilizce (`createdAt`, `organizationId`, `status`). Sayfa URL'leri Türkçe slug (`/araclar/[id]/duzenle`, `/yeni`).
- Import alias: `@/` → `src/`. Dosya adları kebab-case, bileşenler PascalCase.
- Enum benzeri değerler Prisma'da `String` + yorumda listelenir (örn. `role`: ADMIN|MANAGER|USER|SUPPLIER, `ownership`: RENTED|OWNED).
- **Yeni API endpoint'i** (`src/app/api/<kaynak>/route.ts`, `[id]/route.ts`):
  1. `try { ... } catch` içinde; ilk satır `const { session, error } = await requireAuth(); if (error) return error;`
  2. Okuma/yazmada `where: { ...getOrgFilter(session!) }`, create'te `organizationId: getOrgId(session!)`; `[id]` işlemlerinde kaydın aynı org'a ait olduğunu doğrula (dolaylı modellerde ilişki üzerinden).
  3. Body'yi `src/lib/validations` altındaki Zod şemasıyla `parse` et; Zod hatası → 400 `{ error: "Geçersiz veri", details }`.
  4. Prisma `P2025` → 404. Diğer → `console.error("<Kaynak> <METHOD> error:", e)` + 500 `{ error: "<Türkçe mesaj>" }`.
  5. `[id]` ve body'den gelen ID'ler için `src/lib/org-access.ts` yardımcılarıyla (`findOrgRoute`, `findOrgTimesheet`, `belongsToOrg`…) sahiplik kontrolü yap, yoksa 404. `catch`'te önce `handleOrgError(error)`.
  6. Dinamik veri döndüren GET'lerde `export const dynamic = "force-dynamic";`
- **Fiyat alanına dokunan her kod:** yazarken `encrypt*` (price-repository), istemciye dönerken `map*ForClient(…, session)`, hesaplamada `resolve*Price`. Şifreli string'i asla doğrudan istemciye dönme; `fabrikaFiyati`'yi ADMIN dışına açma.
- **Yeni sayfa:** `"use client"`, dosya içinde `fetchX` fonksiyonları + `useQuery`/`useMutation`, `PageHeader`, shadcn `Table`, `TableSkeleton`, `EmptyState`, silmede `AlertDialog`, geri bildirim `useToast`. `useSearchParams` kullanıyorsan `Suspense` ile sar.
- Para/tarih gösterimi: `formatCurrency` / `formatDate` (`tr-TR`, TRY) — `src/lib/utils.ts`. Sınıf birleştirme `cn()`.
- Şema değişikliği: `schema.prisma` + `npm run db:migrate` ile migration üret; migration klasör adı `YYYYMMDDHHMMSS_aciklama`.

## 9. Veritabanı / API
- Ana modeller: `Organization`, `User`, `Setting`, `Notification`, `Supplier`, `Driver`, `Vehicle` (plaka **global unique**, `driverId` unique → 1 araç 1 şoför), `ProjectVehicle` (M2M), `Route`, `VehicleRoute`, `Document` (polimorfik: VEHICLE|DRIVER), `Timesheet` (unique: proje+araç+yıl+ay), `TimesheetEntry` (unique: puantaj+tarih+güzergah), `ExtraWork` (PENDING_APPROVAL→APPROVED), `VehicleExpense`, `FuelEntry`, `SmsLog`.
- Şifreli (String) fiyat alanları: `Route.birimFiyat/fabrikaFiyati`, `TimesheetEntry.birimFiyatSnapshot/fabrikaFiyatSnapshot`, `ExtraWork.fiyat/fabrikaFiyati`, `FuelEntry.birimFiyat`. (`toplamTutar`, `VehicleExpense.tutar` şifresiz Float.)
- Roller: ADMIN (fabrika fiyatı, fabrika raporu, kullanıcı yönetimi), MANAGER ve USER **şu an fiilen aynı yetkide**, SUPPLIER (yalnız portal + `supplier-portal` API'leri, kendi `supplierId`'si).
- Auth dışı bırakılan yollar (middleware): `/login`, `/api/auth`, `/api/cron/` (CRON_SECRET), statik dosya uzantıları.
- Kullanıcıları firma ADMIN'i Kullanıcılar sayfasından açar (şifre sıfırlama/kilit açma da orada). `User.verificationCode`/`emailVerified` alanları eski kayıt akışından kaldı; `verificationCode` dolu + doğrulanmamış kullanıcı giriş yapamaz.

## 10. Dikkat Edilmesi Gerekenler
- `npm run build` her çalıştığında `prisma migrate deploy` çalıştırır → yanlış `DATABASE_URL` ile build almak gerçek DB'yi değiştirir. (`ensure-admin` build'den çıkarıldı.)
- Canlı DB'de `ensure-admin`'in önceden oluşturduğu `admin@uzhanerp.com` (ADMIN) / `yonetici@uzhanerp.com` (MANAGER) hesapları var; varsayılan şifre (`ADMIN_PASSWORD`/`MANAGER_PASSWORD` yoksa) zayıf olabilir. Script bu hesapları **organizationId olmadan** oluşturur; fail-closed `getOrgFilter` ile bu hesaplar org verisine erişemez. Ne yapılacağı kararlaştırılmadı — sormadan değiştirme.
- `PRICE_ENCRYPTION_KEY` kaybı/değişimi = tüm fiyatların okunamaması. Anahtarı asla repoya/loga yazma, rotasyon script'i yok.
- `fonts/` silinirse PDF raporları çalışmaz. pdfmake `serverComponentsExternalPackages`'ta.
- `/tedarikci` (portal) ile `/tedarikciler` (yönetim listesi) farklı; middleware bu ayrıma dayanır.
- `src/app/(dashboard)/projeler/[projectId]/` boş klasör, `prisma/dev.db` eski SQLite dosyası — kalıntı olabilirler; kullanıcıya sormadan silme.
- `eslint.config.mjs` flat config, ama ESLint 8 + `next lint` kullanılıyor; lint çıktısına güvenmeden önce çalıştığını doğrula.
- Windows ortamı (CRLF uyarıları normal).

## 11. Mevcut Durum ve Yapılacaklar
- **Canlıda (2026-10-11):** fiyat şifreleme, güvenlik 1. ve 2. faz (org izolasyonu, SUPPLIER iç API'lere kapalı, giriş kilidi 5 deneme/15 dk, şifre politikası ≥10 + harf + rakam, PDF magic byte, CSP), araç belge uyarıları, kâr analizi (`/kar-analizi`), Excel dışa aktarma, puantaj kilitleme/ay kapatma, işlem geçmişi (`/islem-gecmisi`), yönetici şifre sıfırlama/kilit açma, Vitest + GitHub Actions CI.
- **Fiyat kuralı:** güncel güzergah fiyatı geçerlidir. Güzergah fiyatı değişince kilitsiz puantajlardaki kayıtlı (snapshot) fiyatlar otomatik güncellenir; kilitli aylar sabit kalır. Ekran, PDF, Excel ve kâr analizi aynı kaynağı (snapshot) kullanır. Nisan 2026'da 2 puantaj bilinçli olarak eski fiyatta bırakıldı (kullanıcı kararı); kapatılmış aylar "Ayı kapat" ile kilitlenmeli.
- **Bekleyen:** Next.js 15'e geçiş (14.x artık yama almıyor; App Router + i18n yok, kritik açıkların çoğu bu kurulumu etkilemiyor). JWT oturumları şifre sıfırlamada iptal edilmiyor (30 gün geçerli). Yakıt/gider/SMS işlem geçmişine dahil değil. API/DB entegrasyon testleri için ayrı test DB'si gerekir. SMS taslak. `Organization.plan/trialEndsAt/maxVehicles` kolonları kullanılmıyor (şemada kaldı).
- **Bilinen küçükler:** `requireFactoryReportAuth` yorumu "ADMIN veya MANAGER" diyor, kod yalnızca ADMIN. Kullanıcılar sayfasındaki rol seçicide "Tedarikçi" seçeneği var ama API reddediyor. Bazı eski `[id]` endpoint'leri (drivers, vehicles, suppliers, projects) `if (session.user.organizationId && …)` kalıbıyla kontrol ediyor — `org-access` kalıbına taşınabilir. `Document` modelinde doğrudan `organizationId` yok; `Vehicle.plaka` global unique.
- **Kullanıcı organizasyonu:** organizationId JWT'ye girişte yazılır; DB'de değişirse kullanıcı yeniden giriş yapmalı.

## 12. Çalışma Kuralları
- Yanıtlar **Türkçe**.
- Büyük veya birden çok dosyaya yayılan değişikliklerden önce kısa bir plan sun, onay al. Mimari kararları (dağıtım modeli, roller, admin hesabı) kullanıcıyla birlikte ver.
- Mevcut stili ve kalıpları koru (Bölüm 8); gereksiz bağımlılık ekleme, istenmeyen refactor yapma.
- Fiyat ve tenant izolasyonuna dokunan her değişiklikte şifreleme + `getOrgFilter` kurallarını kontrol et.
- Değişiklik sonrası en az `npm run typecheck` ve `npm test` ile doğrula; parayla ilgili yeni saf mantık eklenirse test yaz; ne doğrulandığını/doğrulanmadığını açıkça söyle.
- **Git ve ortamlar (staging kurulunca geçerli):** Değişiklikler önce `staging` dalına push edilir → Vercel Preview deploy'u (staging Neon branch'i, köşede STAGING rozeti) → doğrulanınca `main`'e alınır (= canlı). Migration'lar önce staging DB'de çalışır. Yerel `.env` staging DB'yi göstermeli, canlıyı değil. Commit mesajları Conventional Commits + Türkçe, ASCII. Migration'sız değişiklikler `tsc` + `next build` + test sonrası staging'e sormadan push edilebilir; `main`'e alma ve migration içerenler için kullanıcıya sor.
- **Canlıda gerçek operasyon verisi var** (Vercel: servis-yonetim-sistemi-zqg6.vercel.app). Migration içeren değişiklikleri `main`'e göndermeden önce mutlaka sor (build canlı DB'ye migration uygular).
- `.env` ve gizli değerleri okuma/yazdırma; migration'ı canlı DB'ye uygulamadan önce sor.
