export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { ZodError } from "zod";
import { prisma } from "@/lib/prisma";
import { requireFactoryPriceEditAuth, getOrgId, handleOrgError } from "@/lib/api-auth";
import { decryptPrice } from "@/lib/price-crypto";
import { encryptRoutePrices } from "@/lib/price-repository";
import { applyPriceChange, bulkPriceSchema } from "@/lib/bulk-price";
import { diffFields, logAudit } from "@/lib/audit";

// POST - Toplu güzergah fiyat güncellemesi (yalnızca ADMIN: fabrika fiyatına da dokunabilir).
//   onizleme: true  → eski/yeni fiyatlar + etkilenecek açık (kapatılmamış) aylar; hiçbir şey kaydetmez
//   onizleme: false → fiyatları günceller; açık puantajlardaki kayıtlı fiyatlar da yeni fiyata çekilir
//                     (mevcut kural), kapatılmış aylar değişmez.
export async function POST(req: NextRequest) {
  try {
    const { session, error } = await requireFactoryPriceEditAuth();
    if (error) return error;
    const organizationId = getOrgId(session!);

    const input = bulkPriceSchema.parse(await req.json());

    const routes = await prisma.route.findMany({
      where: { projectId: { in: input.projectIds }, project: { organizationId } },
      select: {
        id: true,
        ad: true,
        birimFiyat: true,
        fabrikaFiyati: true,
        kdvOrani: true,
        project: { select: { ad: true } },
      },
      orderBy: [{ project: { ad: "asc" } }, { ad: "asc" }],
    });
    if (routes.length === 0) {
      return NextResponse.json({ error: "Seçilen projelerde güzergah yok" }, { status: 400 });
    }

    const tedarikci = input.hedef !== "fabrika";
    const fabrika = input.hedef !== "tedarikci";
    const rows = routes.map((r) => {
      const eskiBirim = decryptPrice(r.birimFiyat) ?? 0;
      const eskiFabrika = decryptPrice(r.fabrikaFiyati);
      return {
        routeId: r.id,
        proje: r.project.ad,
        ad: r.ad,
        eskiBirim,
        yeniBirim: tedarikci ? applyPriceChange(eskiBirim, input.tip, input.deger, input.yuvarlama) : eskiBirim,
        eskiFabrika,
        // Fabrika fiyatı tanımsız güzergahta tanımsız kalır
        yeniFabrika:
          fabrika && eskiFabrika != null
            ? applyPriceChange(eskiFabrika, input.tip, input.deger, input.yuvarlama)
            : eskiFabrika,
      };
    });
    const changed = rows.filter((r) => r.yeniBirim !== r.eskiBirim || r.yeniFabrika !== r.eskiFabrika);

    // Yeni fiyattan etkilenecek kapatılmamış aylar
    const openTimesheets = await prisma.timesheet.findMany({
      where: {
        lockedAt: null,
        project: { organizationId },
        entries: { some: { routeId: { in: changed.map((r) => r.routeId) } } },
      },
      select: { yil: true, ay: true },
    });
    const acikAylar = Array.from(
      openTimesheets
        .reduce((m, t) => {
          const key = t.yil * 100 + t.ay;
          m.set(key, { yil: t.yil, ay: t.ay, puantaj: (m.get(key)?.puantaj ?? 0) + 1 });
          return m;
        }, new Map<number, { yil: number; ay: number; puantaj: number }>())
        .values()
    ).sort((a, b) => a.yil * 100 + a.ay - (b.yil * 100 + b.ay));

    if (input.onizleme) {
      return NextResponse.json({ rows, degisen: changed.length, acikAylar });
    }
    if (changed.length === 0) {
      return NextResponse.json({ error: "Değişecek fiyat yok" }, { status: 400 });
    }

    let syncedEntries = 0;
    await prisma.$transaction(
      async (tx) => {
        for (const r of changed) {
          const prices = encryptRoutePrices({ birimFiyat: r.yeniBirim, fabrikaFiyati: r.yeniFabrika });
          const route = await tx.route.update({
            where: { id: r.routeId },
            data: { birimFiyat: prices.birimFiyat, fabrikaFiyati: prices.fabrikaFiyati },
            select: { birimFiyat: true, fabrikaFiyati: true, kdvOrani: true },
          });
          const sync = await tx.timesheetEntry.updateMany({
            where: { routeId: r.routeId, timesheet: { lockedAt: null } },
            data: {
              birimFiyatSnapshot: route.birimFiyat,
              fabrikaFiyatSnapshot: route.fabrikaFiyati,
              kdvOraniSnapshot: route.kdvOrani,
            },
          });
          syncedEntries += sync.count;
        }
      },
      { timeout: 60_000 }
    );

    const degisim = input.tip === "yuzde" ? `%${input.deger}` : `${input.deger} ₺`;
    const hedefAd = { tedarikci: "tedarikçi", fabrika: "fabrika", ikisi: "tedarikçi ve fabrika" }[input.hedef];
    for (const r of changed) {
      await logAudit(session, {
        action: "UPDATE",
        entity: "ROUTE",
        entityId: r.routeId,
        summary: `"${r.ad}" güzergahı toplu fiyat güncellemesi (${hedefAd} ${degisim})`,
        changes: diffFields(
          { birimFiyat: r.eskiBirim, fabrikaFiyati: r.eskiFabrika },
          { birimFiyat: r.yeniBirim, fabrikaFiyati: r.yeniFabrika },
          ["birimFiyat", "fabrikaFiyati"]
        ),
      });
    }

    return NextResponse.json({ guncellenen: changed.length, syncedEntries, acikAylar });
  } catch (error) {
    const orgError = handleOrgError(error);
    if (orgError) return orgError;
    if (error instanceof ZodError) {
      return NextResponse.json({ error: error.errors[0]?.message ?? "Geçersiz veri", details: error.errors }, { status: 400 });
    }
    console.error("Bulk price POST error:", error);
    return NextResponse.json({ error: "Fiyatlar güncellenemedi; hiçbir değişiklik yapılmadı" }, { status: 500 });
  }
}
