"use client";

import Link from "next/link";
import { notFound, useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Trash2 } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { useToast } from "@/components/ui/use-toast";
import { AraclarSekmesi } from "@/components/tur/araclar-sekmesi";
import { GiderlerSekmesi } from "@/components/tur/giderler-sekmesi";
import { YolcuListesiSekmesi } from "@/components/tur/yolcu-listesi-sekmesi";
import { RezervasyonlarSekmesi } from "@/components/tur/rezervasyonlar-sekmesi";
import { Ozetkutusu, TurDurumRozeti, apiIstek, tarihAraligi } from "@/components/tur/tur-ortak";
import { TUR_ENABLED } from "@/lib/features";
import { formatCurrency } from "@/lib/utils";
import type { TurDetay } from "@/lib/tour-data";

export default function TurDetayPage({ params }: { params: { id: string } }) {
  if (!TUR_ENABLED) notFound();
  return <Icerik id={params.id} />;
}

function Icerik({ id }: { id: string }) {
  const router = useRouter();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { data: t, isLoading, isError } = useQuery({ queryKey: ["tours", id], queryFn: () => apiIstek<TurDetay>(`/api/tours/${id}`) });

  const sil = useMutation({
    mutationFn: () => apiIstek(`/api/tours/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["tours"] });
      toast({ title: "Tur silindi" });
      router.push("/turlar");
    },
    onError: (e: Error) => toast({ title: "Silinemedi", description: e.message, variant: "destructive" }),
  });

  if (isLoading) return <Skeleton className="h-96 w-full rounded-2xl" />;
  if (isError || !t) return <p className="text-destructive">Tur bulunamadı.</p>;
  const o = t.ozet;

  return (
    <div>
      <PageHeader
        title={t.ad}
        description={[tarihAraligi(t.baslangic, t.bitis), t.sure, t.kalkisSaati && `Kalkış ${t.kalkisSaati}`, t.kalkisYeri].filter(Boolean).join(" · ")}
        breadcrumbs={[{ label: "Turlar", href: "/turlar" }, { label: t.ad }]}
        action={
          <div className="flex items-center gap-2">
            <TurDurumRozeti durum={t.durum} />
            <Button variant="outline" asChild>
              <Link href={`/turlar/${id}/duzenle`}>
                <Pencil className="h-4 w-4" /> Düzenle
              </Link>
            </Button>
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="outline" size="icon" aria-label="Turu sil">
                  <Trash2 className="h-4 w-4" />
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Tur silinsin mi?</AlertDialogTitle>
                  <AlertDialogDescription>
                    {t.ad} turu, rezervasyonları ve giderleriyle birlikte silinir. Ödeme alınmış turlar silinmez; onları “İptal” durumuna alın.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Vazgeç</AlertDialogCancel>
                  <AlertDialogAction onClick={() => sil.mutate()}>Sil</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        }
      />

      <div className="mb-5 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        <Ozetkutusu ad="Doluluk" deger={`${o.satilan}/${t.kontenjan}`} />
        <Ozetkutusu ad="Ciro" deger={formatCurrency(o.ciro)} />
        <Ozetkutusu ad="Tahsilat" deger={formatCurrency(o.tahsilat)} />
        <Ozetkutusu ad="Alacak" deger={formatCurrency(o.alacak)} ton={o.alacak > 0 ? "kotu" : undefined} />
        <Ozetkutusu ad="Gider" deger={formatCurrency(o.gider)} />
        {o.kar != null ? <Ozetkutusu ad="Kâr" deger={formatCurrency(o.kar)} ton={o.kar >= 0 ? "iyi" : "kotu"} /> : <Ozetkutusu ad="Kişi başı" deger={formatCurrency(t.kisiBasiFiyat)} />}
      </div>

      <Tabs defaultValue="yolcular">
        <TabsList className="mb-3 flex-wrap">
          <TabsTrigger value="yolcular">Yolcular ve ödemeler ({t.reservations.filter((r) => r.durum !== "IPTAL").length})</TabsTrigger>
          <TabsTrigger value="araclar">Araç ve şoför ({t.vehicles.length})</TabsTrigger>
          <TabsTrigger value="giderler">Giderler ve kâr</TabsTrigger>
          <TabsTrigger value="liste">Yolcu listesi</TabsTrigger>
          <TabsTrigger value="program">Program</TabsTrigger>
        </TabsList>

        <TabsContent value="liste">
          <YolcuListesiSekmesi tur={t} />
        </TabsContent>

        <TabsContent value="giderler">
          <GiderlerSekmesi tur={t} />
        </TabsContent>

        <TabsContent value="araclar">
          <AraclarSekmesi tur={t} />
        </TabsContent>

        <TabsContent value="yolcular">
          <RezervasyonlarSekmesi tur={t} />
        </TabsContent>

        <TabsContent value="program">
          <Card>
            <CardContent className="flex flex-col gap-5 p-5">
              {t.program.length ? (
                <ul className="flex flex-col gap-2 text-sm">
                  {t.program.map((g, i) => (
                    <li key={i} className="grid gap-1 sm:grid-cols-[160px_1fr] sm:gap-3">
                      <span className="font-semibold text-orange-300">{g.baslik}</span>
                      <span className="whitespace-pre-line">{g.metin}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted-foreground">Program girilmemiş.</p>
              )}
              <div className="grid gap-4 text-sm sm:grid-cols-2">
                <div>
                  <p className="font-semibold">Fiyata dahil</p>
                  <ul className="mt-1 list-disc pl-5 text-muted-foreground">{t.dahil.map((x) => <li key={x}>{x}</li>)}</ul>
                </div>
                <div>
                  <p className="font-semibold">Dahil değil</p>
                  <ul className="mt-1 list-disc pl-5 text-muted-foreground">{t.haric.map((x) => <li key={x}>{x}</li>)}</ul>
                </div>
              </div>
              {t.notlar ? <p className="whitespace-pre-line rounded-xl border border-white/10 bg-white/[0.03] p-3 text-sm">{t.notlar}</p> : null}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
