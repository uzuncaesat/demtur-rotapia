"use client";

import { notFound } from "next/navigation";
import { PageHeader } from "@/components/layout/page-header";
import { BOS_TUR, TurFormu } from "@/components/tur/tur-formu";
import { TUR_ENABLED } from "@/lib/features";

export default function YeniTurPage() {
  if (!TUR_ENABLED) notFound();
  return (
    <div>
      <PageHeader title="Yeni tur" breadcrumbs={[{ label: "Turlar", href: "/turlar" }, { label: "Yeni tur" }]} />
      <TurFormu baslangicDegeri={BOS_TUR} />
    </div>
  );
}
