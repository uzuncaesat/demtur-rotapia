export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth, getOrgId, handleOrgError } from "@/lib/api-auth";
import { logAudit, type AuditEntity } from "@/lib/audit";
import { xlsxResponse } from "@/lib/excel";
import { encryptRoutePrices } from "@/lib/price-repository";
import { matchKey, plakaKey } from "@/lib/import/parse";
import {
  IMPORT_DEFS,
  isImportTip,
  validateRows,
  type DriverImport,
  type ImportContext,
  type ImportTip,
  type RouteImport,
  type SupplierImport,
  type VehicleImport,
} from "@/lib/import/definitions";
import { buildImportTemplate, IMPORT_MAX_BYTES, ImportFileError, readImportFile } from "@/lib/import/xlsx";

// Excel'den toplu aktarma (yalnızca ADMIN).
//   GET  /api/import/<tip>            → boş şablon (.xlsx)
//   POST /api/import/<tip>            → önizleme: satır satır durum (yeni / atla / hata), hiçbir şey kaydetmez
//   POST /api/import/<tip>?onay=1     → "yeni" satırları tek işlemde kaydeder (hata/atla satırları atlanır)
//   tip: tedarikci | sofor | arac | guzergah ; gövde: multipart, alan adı "dosya"

async function requireImportAuth() {
  const { session, error } = await requireAuth();
  if (error) return { session: null, error };
  if (session!.user.role !== "ADMIN") {
    return {
      session: null,
      error: NextResponse.json({ error: "Toplu aktarma yalnızca yöneticiye açıktır" }, { status: 403 }),
    };
  }
  return { session, error: null };
}

export async function GET(_req: NextRequest, { params }: { params: { tip: string } }) {
  try {
    const { error } = await requireImportAuth();
    if (error) return error;
    if (!isImportTip(params.tip)) {
      return NextResponse.json({ error: "Geçersiz aktarma türü" }, { status: 404 });
    }
    const buffer = await buildImportTemplate(params.tip);
    return xlsxResponse(buffer, `hollydem-tur-sablon-${IMPORT_DEFS[params.tip].baslik}.xlsx`);
  } catch (error) {
    console.error("Import template GET error:", error);
    return NextResponse.json({ error: "Şablon oluşturulamadı" }, { status: 500 });
  }
}

async function loadContext(organizationId: string, tip: ImportTip): Promise<ImportContext> {
  const ctx: ImportContext = {
    suppliers: new Map(),
    drivers: new Map(),
    plakalar: new Set(),
    projects: new Map(),
    routes: new Set(),
  };
  if (tip === "tedarikci" || tip === "arac") {
    const suppliers = await prisma.supplier.findMany({ where: { organizationId }, select: { id: true, firmaAdi: true } });
    suppliers.forEach((s) => ctx.suppliers.set(matchKey(s.firmaAdi), s.id));
  }
  if (tip === "sofor" || tip === "arac") {
    const drivers = await prisma.driver.findMany({
      where: { organizationId },
      select: { id: true, adSoyad: true, vehicle: { select: { id: true } } },
    });
    drivers.forEach((d) => ctx.drivers.set(matchKey(d.adSoyad), { id: d.id, hasVehicle: Boolean(d.vehicle) }));
  }
  if (tip === "arac") {
    // Plaka sistem genelinde benzersiz (tüm organizasyonlar)
    const vehicles = await prisma.vehicle.findMany({ select: { plaka: true } });
    vehicles.forEach((v) => ctx.plakalar.add(plakaKey(v.plaka)));
  }
  if (tip === "guzergah") {
    const projects = await prisma.project.findMany({
      where: { organizationId },
      select: { id: true, ad: true, aktif: true, routes: { select: { ad: true } } },
    });
    for (const p of projects) {
      ctx.projects.set(matchKey(p.ad), { id: p.id, aktif: p.aktif });
      p.routes.forEach((r) => ctx.routes.add(`${p.id}|${matchKey(r.ad)}`));
    }
  }
  return ctx;
}

const AUDIT_ENTITY: Record<ImportTip, AuditEntity> = {
  tedarikci: "SUPPLIER",
  sofor: "DRIVER",
  arac: "VEHICLE",
  guzergah: "ROUTE",
};

export async function POST(req: NextRequest, { params }: { params: { tip: string } }) {
  try {
    const { session, error } = await requireImportAuth();
    if (error) return error;
    if (!isImportTip(params.tip)) {
      return NextResponse.json({ error: "Geçersiz aktarma türü" }, { status: 404 });
    }
    const tip = params.tip;
    const organizationId = getOrgId(session!);
    const commit = new URL(req.url).searchParams.get("onay") === "1";

    const form = await req.formData().catch(() => null);
    const file = form?.get("dosya");
    if (!(file instanceof File) || file.size === 0) {
      return NextResponse.json({ error: "Excel dosyası seçilmedi" }, { status: 400 });
    }
    if (file.size > IMPORT_MAX_BYTES) {
      return NextResponse.json({ error: "Dosya 4 MB'tan büyük olamaz" }, { status: 400 });
    }
    const buffer = await file.arrayBuffer();
    const magic = new Uint8Array(buffer.slice(0, 2));
    if (magic[0] !== 0x50 || magic[1] !== 0x4b) {
      return NextResponse.json({ error: "Yalnızca .xlsx (Excel) dosyası yüklenebilir" }, { status: 400 });
    }

    const rawRows = await readImportFile(tip, buffer);
    const ctx = await loadContext(organizationId, tip);
    const results = validateRows(tip, rawRows, ctx);
    const counts = {
      yeni: results.filter((r) => r.durum === "yeni").length,
      atla: results.filter((r) => r.durum === "atla").length,
      hata: results.filter((r) => r.durum === "hata").length,
    };

    if (!commit) {
      // Önizleme: veri içeriği (fiyatlar dahil) istemciye geri gönderilmez, yalnızca durum
      return NextResponse.json({
        tip,
        counts,
        rows: results.map(({ satir, durum, ozet, mesajlar }) => ({ satir, durum, ozet, mesajlar })),
      });
    }

    const valid = results.filter((r) => r.durum === "yeni").map((r) => r.data!);
    if (valid.length === 0) {
      return NextResponse.json({ error: "Aktarılacak geçerli satır yok" }, { status: 400 });
    }

    let createdDrivers = 0;
    await prisma.$transaction(
      async (tx) => {
        if (tip === "tedarikci") {
          await tx.supplier.createMany({
            data: (valid as SupplierImport[]).map((d) => ({ ...d, organizationId })),
          });
        } else if (tip === "sofor") {
          await tx.driver.createMany({
            data: (valid as DriverImport[]).map((d) => ({ ...d, organizationId })),
          });
        } else if (tip === "arac") {
          for (const v of valid as VehicleImport[]) {
            let driverId: string | null = null;
            if (v.driver && "id" in v.driver) driverId = v.driver.id;
            else if (v.driver) {
              const d = await tx.driver.create({ data: { adSoyad: v.driver.yeniAd, organizationId } });
              driverId = d.id;
              createdDrivers++;
            }
            const { driver: _driver, ...vehicle } = v;
            await tx.vehicle.create({
              data: {
                ...vehicle,
                supplierId: v.ownership === "OWNED" ? null : v.supplierId,
                driverId,
                organizationId,
              },
            });
          }
        } else {
          await tx.route.createMany({
            data: (valid as RouteImport[]).map((r) => ({
              ...r,
              ...encryptRoutePrices({ birimFiyat: r.birimFiyat, fabrikaFiyati: r.fabrikaFiyati }),
            })),
          });
        }
      },
      { timeout: 60_000 }
    );

    const def = IMPORT_DEFS[tip];
    await logAudit(session, {
      action: "CREATE",
      entity: AUDIT_ENTITY[tip],
      entityId: "excel-aktarma",
      summary:
        `Excel'den ${valid.length} ${def.tekil} aktarıldı` +
        (counts.atla ? `, ${counts.atla} mevcut kayıt atlandı` : "") +
        (counts.hata ? `, ${counts.hata} hatalı satır aktarılmadı` : "") +
        (createdDrivers ? ` (${createdDrivers} yeni şoför eklendi)` : ""),
    });

    return NextResponse.json({ tip, counts, olusturulan: valid.length, yeniSofor: createdDrivers });
  } catch (error) {
    if (error instanceof ImportFileError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    const orgError = handleOrgError(error);
    if (orgError) return orgError;
    if (error && typeof error === "object" && "code" in error && error.code === "P2002") {
      return NextResponse.json(
        { error: "Bu sırada aynı kayıt başka biri tarafından eklenmiş olabilir. Lütfen dosyayı tekrar kontrol edin." },
        { status: 409 }
      );
    }
    console.error("Import POST error:", error);
    return NextResponse.json({ error: "Aktarma başarısız; hiçbir kayıt eklenmedi" }, { status: 500 });
  }
}
