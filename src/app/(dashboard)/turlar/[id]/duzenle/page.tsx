"use client";

import { notFound } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { PageHeader } from "@/components/layout/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { TurFormu } from "@/components/tur/tur-formu";
import { apiIstek } from "@/components/tur/tur-ortak";
import { TUR_ENABLED } from "@/lib/features";
import type { TurDurumu } from "@/lib/tur";
import type { TurDetay } from "@/lib/tour-data";

export default function TurDuzenlePage({ params }: { params: { id: string } }) {
  if (!TUR_ENABLED) notFound();
  return <Icerik id={params.id} />;
}

function Icerik({ id }: { id: string }) {
  const { data: t, isLoading, isError } = useQuery({ queryKey: ["tours", id], queryFn: () => apiIstek<TurDetay>(`/api/tours/${id}`) });

  return (
    <div>
      <PageHeader
        title="Turu düzenle"
        breadcrumbs={[{ label: "Turlar", href: "/turlar" }, { label: t?.ad ?? "Tur", href: `/turlar/${id}` }, { label: "Düzenle" }]}
      />
      {isLoading ? (
        <Skeleton className="h-96 w-full rounded-2xl" />
      ) : isError || !t ? (
        <p className="text-destructive">Tur yüklenemedi.</p>
      ) : (
        <TurFormu
          turId={id}
          baslangicDegeri={{
            ad: t.ad,
            baslangic: t.baslangic,
            bitis: t.bitis ?? "",
            sure: t.sure,
            kalkisYeri: t.kalkisYeri ?? "",
            kalkisSaati: t.kalkisSaati ?? "",
            kontenjan: String(t.kontenjan),
            kisiBasiFiyat: String(t.kisiBasiFiyat),
            durum: t.durum as TurDurumu,
            program: t.program.length ? t.program : [{ baslik: "", metin: "" }],
            dahil: t.dahil.join("\n"),
            haric: t.haric.join("\n"),
            notlar: t.notlar ?? "",
          }}
        />
      )}
    </div>
  );
}
