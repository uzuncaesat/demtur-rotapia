"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/components/ui/use-toast";
import { TUR_DURUMLARI, type TurDurumu } from "@/lib/tur";
import type { TourInput } from "@/lib/validations";
import { TUR_DURUM, apiIstek } from "./tur-ortak";

export type TurFormDegeri = {
  ad: string;
  baslangic: string;
  bitis: string;
  sure: string;
  kalkisYeri: string;
  kalkisSaati: string;
  kontenjan: string;
  kisiBasiFiyat: string;
  durum: TurDurumu;
  program: { baslik: string; metin: string }[];
  dahil: string;
  haric: string;
  notlar: string;
};

export const BOS_TUR: TurFormDegeri = {
  ad: "",
  baslangic: "",
  bitis: "",
  sure: "Günübirlik",
  kalkisYeri: "",
  kalkisSaati: "07:30",
  kontenjan: "27",
  kisiBasiFiyat: "",
  durum: "TASLAK",
  program: [{ baslik: "", metin: "" }],
  dahil: "",
  haric: "",
  notlar: "",
};

const satirla = (s: string) => s.split("\n").map((x) => x.trim()).filter(Boolean);

function govdeye(f: TurFormDegeri): TourInput {
  return {
    ad: f.ad,
    baslangic: f.baslangic,
    bitis: f.bitis || null,
    sure: f.sure,
    kalkisYeri: f.kalkisYeri,
    kalkisSaati: f.kalkisSaati,
    kontenjan: Number(f.kontenjan),
    kisiBasiFiyat: Number(f.kisiBasiFiyat.replace(",", ".")),
    durum: f.durum,
    program: f.program,
    dahil: satirla(f.dahil),
    haric: satirla(f.haric),
    notlar: f.notlar,
  };
}

export function TurFormu({ turId, baslangicDegeri }: { turId?: string; baslangicDegeri: TurFormDegeri }) {
  const router = useRouter();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [f, setF] = useState<TurFormDegeri>(baslangicDegeri);
  const set = <K extends keyof TurFormDegeri>(k: K, v: TurFormDegeri[K]) => setF((o) => ({ ...o, [k]: v }));

  const kaydet = useMutation({
    mutationFn: () =>
      apiIstek<{ id: string }>(turId ? `/api/tours/${turId}` : "/api/tours", { method: turId ? "PUT" : "POST", json: govdeye(f) }),
    onSuccess: ({ id }) => {
      queryClient.invalidateQueries({ queryKey: ["tours"] });
      toast({ title: turId ? "Tur güncellendi" : "Tur oluşturuldu" });
      router.push(`/turlar/${id}`);
    },
    onError: (e: Error) => toast({ title: "Kaydedilemedi", description: e.message, variant: "destructive" }),
  });

  const gunGuncelle = (i: number, alan: "baslik" | "metin", v: string) =>
    set(
      "program",
      f.program.map((g, j) => (j === i ? { ...g, [alan]: v } : g))
    );

  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        kaydet.mutate();
      }}
    >
      <Card>
        <CardHeader>
          <CardTitle>Tur bilgileri</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="flex flex-col gap-1.5 sm:col-span-2">
            <Label htmlFor="ad">Tur adı *</Label>
            <Input id="ad" required maxLength={140} value={f.ad} onChange={(e) => set("ad", e.target.value)} placeholder="Örn. Sapanca Gölü ve Maşukiye" />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label>Durum</Label>
            <Select value={f.durum} onValueChange={(v) => set("durum", v as TurDurumu)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {TUR_DURUMLARI.map((d) => (
                  <SelectItem key={d} value={d}>
                    {TUR_DURUM[d].ad}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="baslangic">Başlangıç tarihi *</Label>
            <Input id="baslangic" type="date" required value={f.baslangic} onChange={(e) => set("baslangic", e.target.value)} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="bitis">Bitiş tarihi (konaklamalı)</Label>
            <Input id="bitis" type="date" min={f.baslangic || undefined} value={f.bitis} onChange={(e) => set("bitis", e.target.value)} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="sure">Süre *</Label>
            <Input id="sure" required maxLength={60} value={f.sure} onChange={(e) => set("sure", e.target.value)} placeholder="Günübirlik / 1 Gece 2 Gün" />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="kalkisYeri">Kalkış yeri</Label>
            <Input id="kalkisYeri" maxLength={200} value={f.kalkisYeri} onChange={(e) => set("kalkisYeri", e.target.value)} placeholder="Örn. İzmit Otogar" />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="kalkisSaati">Kalkış saati</Label>
            <Input id="kalkisSaati" maxLength={40} value={f.kalkisSaati} onChange={(e) => set("kalkisSaati", e.target.value)} placeholder="07:30" />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="kontenjan">Kontenjan (kişi) *</Label>
            <Input id="kontenjan" required inputMode="numeric" value={f.kontenjan} onChange={(e) => set("kontenjan", e.target.value.replace(/\D/g, ""))} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="fiyat">Kişi başı fiyat (₺) *</Label>
            <Input id="fiyat" required inputMode="decimal" value={f.kisiBasiFiyat} onChange={(e) => set("kisiBasiFiyat", e.target.value.replace(/[^\d.,]/g, ""))} placeholder="1250" />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Program</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {f.program.map((g, i) => (
            <div key={i} className="grid gap-2 sm:grid-cols-[180px_1fr_auto]">
              <Input value={g.baslik} maxLength={80} onChange={(e) => gunGuncelle(i, "baslik", e.target.value)} placeholder={`${i + 1}. gün / 08:00`} aria-label="Başlık" />
              <Textarea rows={2} value={g.metin} maxLength={4000} onChange={(e) => gunGuncelle(i, "metin", e.target.value)} placeholder="Neler yapılacak" aria-label="Açıklama" />
              <Button type="button" variant="ghost" size="icon" aria-label="Satırı sil" onClick={() => set("program", f.program.filter((_, j) => j !== i))}>
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          ))}
          <Button type="button" variant="outline" className="self-start" disabled={f.program.length >= 30} onClick={() => set("program", [...f.program, { baslik: "", metin: "" }])}>
            <Plus className="h-4 w-4" /> Satır ekle
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Fiyata dahil olanlar ve notlar</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="dahil">Fiyata dahil (her satır bir madde)</Label>
            <Textarea id="dahil" rows={5} value={f.dahil} onChange={(e) => set("dahil", e.target.value)} placeholder={"Ulaşım\nRehberlik\nKahvaltı"} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="haric">Dahil değil (her satır bir madde)</Label>
            <Textarea id="haric" rows={5} value={f.haric} onChange={(e) => set("haric", e.target.value)} placeholder={"Öğle yemeği\nMüze girişleri"} />
          </div>
          <div className="flex flex-col gap-1.5 sm:col-span-2">
            <Label htmlFor="notlar">İç notlar</Label>
            <Textarea id="notlar" rows={3} maxLength={4000} value={f.notlar} onChange={(e) => set("notlar", e.target.value)} />
          </div>
        </CardContent>
      </Card>

      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={() => router.back()}>
          Vazgeç
        </Button>
        <Button type="submit" disabled={kaydet.isPending}>
          {kaydet.isPending ? "Kaydediliyor…" : turId ? "Kaydet" : "Turu oluştur"}
        </Button>
      </div>
    </form>
  );
}
