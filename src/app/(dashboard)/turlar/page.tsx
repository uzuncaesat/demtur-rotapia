"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { notFound } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Bus, Plus } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { TableSkeleton } from "@/components/ui/table-skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Doluluk, TurDurumRozeti, apiIstek, tarihAraligi } from "@/components/tur/tur-ortak";
import { TUR_ENABLED } from "@/lib/features";
import { cn, formatCurrency } from "@/lib/utils";
import type { TurListeOgesi } from "@/lib/tour-data";
import { useState } from "react";

const fetchTurlar = (gecmis: boolean) => apiIstek<TurListeOgesi[]>(`/api/tours${gecmis ? "?gecmis=1" : ""}`);

export default function TurlarPage() {
  if (!TUR_ENABLED) notFound();
  return <TurlarIcerik />;
}

function TurlarIcerik() {
  const router = useRouter();
  const [sekme, setSekme] = useState<"yaklasan" | "gecmis">("yaklasan");
  const gecmis = sekme === "gecmis";
  const { data: turlar, isLoading, isError } = useQuery({ queryKey: ["tours", sekme], queryFn: () => fetchTurlar(gecmis) });

  const aktif = (turlar ?? []).filter((t) => t.durum !== "IPTAL");
  const toplam = aktif.reduce(
    (s, t) => ({
      satilan: s.satilan + t.ozet.satilan,
      kontenjan: s.kontenjan + t.kontenjan,
      tahsilat: s.tahsilat + t.ozet.tahsilat,
      alacak: s.alacak + t.ozet.alacak,
      kar: t.ozet.kar == null || s.kar == null ? null : s.kar + t.ozet.kar,
    }),
    { satilan: 0, kontenjan: 0, tahsilat: 0, alacak: 0, kar: 0 as number | null }
  );
  const karGorunur = (turlar ?? []).every((t) => t.ozet.kar != null);
  const sutun = karGorunur ? 9 : 8;

  return (
    <div>
      <PageHeader
        title="Turlar"
        description="Tur planlama, rezervasyon ve tahsilat takibi, araç ataması, tur kârı."
        action={
          <Button asChild>
            <Link href="/turlar/yeni">
              <Plus className="h-4 w-4" /> Yeni tur
            </Link>
          </Button>
        }
      />

      <Tabs value={sekme} onValueChange={(v) => setSekme(v as typeof sekme)} className="mb-4">
        <TabsList>
          <TabsTrigger value="yaklasan">Yaklaşan</TabsTrigger>
          <TabsTrigger value="gecmis">Geçmiş</TabsTrigger>
        </TabsList>
      </Tabs>

      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          [gecmis ? "Tur" : "Yaklaşan tur", String(aktif.length)],
          ["Satılan koltuk", `${toplam.satilan} / ${toplam.kontenjan}`],
          ["Tahsil edilen", formatCurrency(toplam.tahsilat)],
          karGorunur ? [gecmis ? "Tur kârı" : "Tahmini kâr", formatCurrency(toplam.kar ?? 0)] : ["Alacak", formatCurrency(toplam.alacak)],
        ].map(([ad, deger], i) => (
          <Card key={ad}>
            <CardContent className="p-4">
              <p className="text-xs text-muted-foreground">{ad}</p>
              <p className={cn("mt-1 text-2xl font-semibold tabular-nums", i === 3 && karGorunur && ((toplam.kar ?? 0) >= 0 ? "text-emerald-400" : "text-red-400"))}>
                {deger}
              </p>
            </CardContent>
          </Card>
        ))}
      </div>

      {!isLoading && !isError && !turlar?.length ? (
        <EmptyState
          icon={Bus}
          title={gecmis ? "Geçmiş tur yok" : "Yaklaşan tur yok"}
          description={gecmis ? "Biten turlar burada listelenir." : "İlk turu oluşturup rezervasyon almaya başlayın."}
          action={
            gecmis ? undefined : (
              <Button asChild>
                <Link href="/turlar/yeni">
                  <Plus className="h-4 w-4" /> Yeni tur
                </Link>
              </Button>
            )
          }
        />
      ) : (
        <Card>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Tur</TableHead>
                    <TableHead>Tarih</TableHead>
                    <TableHead>Araç / şoför</TableHead>
                    <TableHead>Doluluk</TableHead>
                    <TableHead className="text-right">Tahsilat</TableHead>
                    <TableHead className="text-right">Alacak</TableHead>
                    {karGorunur ? <TableHead className="text-right">Kâr</TableHead> : null}
                    <TableHead>Durum</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {isLoading ? (
                    <TableSkeleton columns={sutun} rows={4} />
                  ) : isError ? (
                    <TableRow>
                      <TableCell colSpan={sutun} className="py-8 text-center text-destructive">
                        Turlar yüklenemedi.
                      </TableCell>
                    </TableRow>
                  ) : (
                    turlar!.map((t) => (
                      <TableRow key={t.id} className={cn("cursor-pointer", t.durum === "IPTAL" && "opacity-60")} onClick={() => router.push(`/turlar/${t.id}`)}>
                        <TableCell className="font-medium">
                          <Link href={`/turlar/${t.id}`} className="hover:underline" onClick={(e) => e.stopPropagation()}>
                            {t.ad}
                          </Link>
                          <span className="block text-xs text-muted-foreground">{t.sure}</span>
                        </TableCell>
                        <TableCell className="whitespace-nowrap">{tarihAraligi(t.baslangic, t.bitis)}</TableCell>
                        <TableCell>
                          {t.araclar.length ? (
                            t.araclar.map((a) => (
                              <span key={a.plaka} className="block text-sm">
                                <span className="font-mono">{a.plaka}</span>
                                {a.sofor ? <span className="text-muted-foreground"> · {a.sofor}</span> : null}
                              </span>
                            ))
                          ) : (
                            <span className="text-sm text-muted-foreground">Atanmadı</span>
                          )}
                        </TableCell>
                        <TableCell>
                          <Doluluk satilan={t.ozet.satilan} kontenjan={t.kontenjan} />
                        </TableCell>
                        <TableCell className="text-right tabular-nums">{formatCurrency(t.ozet.tahsilat)}</TableCell>
                        <TableCell className="text-right tabular-nums">{formatCurrency(t.ozet.alacak)}</TableCell>
                        {karGorunur ? (
                          <TableCell className={cn("text-right font-semibold tabular-nums", (t.ozet.kar ?? 0) >= 0 ? "text-emerald-400" : "text-red-400")}>
                            {formatCurrency(t.ozet.kar ?? 0)}
                          </TableCell>
                        ) : null}
                        <TableCell>
                          <TurDurumRozeti durum={t.durum} />
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
