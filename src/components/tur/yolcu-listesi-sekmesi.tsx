"use client";

import { FileDown, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { yolcuListesi } from "@/lib/tur";
import type { TurDetay } from "@/lib/tour-data";

export function YolcuListesiSekmesi({ tur }: { tur: TurDetay }) {
  const gruplar = yolcuListesi(
    tur.reservations.map((r) => ({ ...r, passengers: r.yolcular.map((adSoyad, sira) => ({ adSoyad, sira })) })),
    tur.vehicles.map((v) => ({ id: v.id, plaka: v.plaka, sofor: v.sofor }))
  ).filter((g) => g.satirlar.length);
  const eksik = gruplar.reduce((s, g) => s + g.eksikIsim, 0);

  if (!gruplar.length) return <EmptyState icon={Users} title="Liste boş" description="Aktif rezervasyon eklendiğinde yolcu listesi oluşur." />;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          {tur.ozet.satilan} yolcu
          {eksik ? <span className="text-orange-400"> · {eksik} kişinin ismi girilmedi (PDF’te “isim bekleniyor” yazar)</span> : " · tüm isimler girildi"}
        </p>
        <Button asChild>
          <a href={`/api/reports/tour-passengers?turId=${tur.id}`} download>
            <FileDown className="h-4 w-4" /> PDF indir
          </a>
        </Button>
      </div>
      {gruplar.map((g) => (
        <Card key={g.arac?.id ?? "yok"}>
          <CardContent className="p-0">
            <p className="border-b border-white/10 px-4 py-2.5 text-sm font-semibold">
              {g.arac ? (
                <>
                  <span className="font-mono">{g.arac.plaka}</span>
                  {g.arac.sofor ? <span className="font-normal text-muted-foreground"> · {g.arac.sofor}</span> : null}
                </>
              ) : (
                <span className="text-amber-300">Araç atanmamış</span>
              )}
              <span className="font-normal text-muted-foreground"> · {g.satirlar.length} yolcu</span>
            </p>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-10 text-right">#</TableHead>
                    <TableHead>Ad soyad</TableHead>
                    <TableHead>Rezervasyon</TableHead>
                    <TableHead>Telefon</TableHead>
                    <TableHead>Biniş</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {g.satirlar.map((s) => (
                    <TableRow key={s.sira}>
                      <TableCell className="text-right tabular-nums">{s.sira}</TableCell>
                      <TableCell>{s.adSoyad ?? <span className="italic text-orange-400">İsim bekleniyor</span>}</TableCell>
                      <TableCell className="text-muted-foreground">{s.iletisimAd}</TableCell>
                      <TableCell className="text-muted-foreground">{s.telefon ?? ""}</TableCell>
                      <TableCell className="text-muted-foreground">{s.kalkisNoktasi ?? ""}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
