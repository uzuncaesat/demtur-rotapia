"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Ban, Bus, Phone, Plus, Trash2, UserRound } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/components/ui/use-toast";
import type { Uyari } from "@/lib/tur";
import type { AracAdayi, TurDetay } from "@/lib/tour-data";
import { cn, formatCurrency } from "@/lib/utils";
import { apiIstek } from "./tur-ortak";

type Atama = TurDetay["vehicles"][number];
type Aday = Omit<AracAdayi, "puan">;
type AdayYaniti = { adaylar: Aday[]; soforler: { id: string; adSoyad: string }[] };

const sayi = (s: string) => Number(s.replace(",", "."));

function UyariSatiri({ u }: { u: Uyari }) {
  const Ikon = u.seviye === "ENGEL" ? Ban : AlertTriangle;
  return (
    <span
      className={cn(
        "flex items-start gap-1.5 text-xs",
        u.seviye === "ENGEL" && "text-red-400",
        u.seviye === "KIRMIZI" && "text-rose-400",
        u.seviye === "SARI" && "text-amber-300"
      )}
    >
      <Ikon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
      {u.mesaj}
    </span>
  );
}

export function AraclarSekmesi({ tur }: { tur: TurDetay }) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [ekle, setEkle] = useState(false);
  const [duzenle, setDuzenle] = useState<Atama | null>(null);

  const kaldir = useMutation({
    mutationFn: (a: Atama) => apiIstek(`/api/tours/${tur.id}/vehicles/${a.id}`, { method: "DELETE" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["tours"] });
      toast({ title: "Araç turdan çıkarıldı" });
    },
    onError: (e: Error) => toast({ title: "İşlem yapılamadı", description: e.message, variant: "destructive" }),
  });

  const kapasite = tur.vehicles.reduce((s, v) => s + (v.kisiSayisi ?? 0), 0);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          {tur.vehicles.length ? `${tur.vehicles.length} araç · toplam ${kapasite} koltuk · ${tur.ozet.satilan} yolcu` : "Henüz araç atanmadı."}
          {tur.vehicles.length && kapasite < tur.ozet.satilan ? <span className="text-amber-300"> · kapasite yetmiyor</span> : null}
        </p>
        <Button onClick={() => setEkle(true)} disabled={tur.durum === "IPTAL"}>
          <Plus className="h-4 w-4" /> Araç ekle
        </Button>
      </div>

      {!tur.vehicles.length ? (
        <EmptyState icon={Bus} title="Araç atanmadı" description="Araç eklerken çakışma, evrak ve servis durumu otomatik kontrol edilir." />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {tur.vehicles.map((v) => (
            <Card key={v.id}>
              <CardContent className="flex flex-col gap-3 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-mono text-lg font-semibold">{v.plaka}</p>
                    <p className="text-xs text-muted-foreground">
                      {v.ownership === "OWNED" ? "Özmal" : `Kiralık${v.tedarikci ? ` · ${v.tedarikci}` : ""}`} · {v.kisiSayisi ?? "?"} koltuk
                    </p>
                  </div>
                  <Badge variant={v.kisiSayisi != null && v.yolcuSayisi > v.kisiSayisi ? "warning" : "default"}>
                    {v.yolcuSayisi}/{v.kisiSayisi ?? "?"} yolcu
                  </Badge>
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                  <span className="flex items-center gap-1.5">
                    <UserRound className="h-4 w-4 text-muted-foreground" />
                    {v.sofor ?? <span className="text-amber-300">Şoför yok</span>}
                  </span>
                  {v.soforTelefon ? (
                    <a href={`tel:${v.soforTelefon.replace(/\s/g, "")}`} className="flex items-center gap-1 text-muted-foreground hover:text-foreground">
                      <Phone className="h-3.5 w-3.5" /> {v.soforTelefon}
                    </a>
                  ) : null}
                  {tur.kiraGorunur ? <span className="text-muted-foreground">Kira: {v.kiraBedeli != null ? formatCurrency(v.kiraBedeli) : "—"}</span> : null}
                </div>
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" onClick={() => setDuzenle(v)}>
                    {tur.kiraGorunur ? "Şoför / kira" : "Şoför değiştir"}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      if (window.confirm(`${v.plaka} turdan çıkarılsın mı?`)) kaldir.mutate(v);
                    }}
                  >
                    <Trash2 className="h-4 w-4" /> Çıkar
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {ekle ? <AracEklePenceresi tur={tur} onKapat={() => setEkle(false)} /> : null}
      {duzenle ? <AtamaPenceresi tur={tur} atama={duzenle} onKapat={() => setDuzenle(null)} /> : null}
    </div>
  );
}

function AracEklePenceresi({ tur, onKapat }: { tur: TurDetay; onKapat: () => void }) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { data, isLoading, isError } = useQuery({
    queryKey: ["tours", tur.id, "vehicle-candidates"],
    queryFn: () => apiIstek<AdayYaniti>(`/api/tours/${tur.id}/vehicles`),
  });
  const [secili, setSecili] = useState<Aday | null>(null);
  const [sofor, setSofor] = useState("");
  const [kira, setKira] = useState("");
  const [onay, setOnay] = useState(false);
  const [hepsi, setHepsi] = useState(false);

  const sec = (a: Aday) => {
    setSecili(a);
    setSofor(a.driverId ?? "");
    setOnay(false);
  };

  const ata = useMutation({
    mutationFn: () =>
      apiIstek(`/api/tours/${tur.id}/vehicles`, {
        method: "POST",
        json: { vehicleId: secili!.vehicleId, driverId: sofor || null, kiraBedeli: tur.kiraGorunur && kira ? sayi(kira) : null, onay },
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["tours"] });
      toast({ title: `${secili!.plaka} tura atandı` });
      onKapat();
    },
    onError: (e: Error) => toast({ title: "Atanamadı", description: e.message, variant: "destructive" }),
  });

  const adaylar = data?.adaylar ?? [];
  const gorunen = hepsi ? adaylar : adaylar.slice(0, 8);
  const kirmizi = secili?.uyarilar.some((u) => u.seviye === "KIRMIZI") ?? false;
  const baskaSofor = secili && sofor !== (secili.driverId ?? "");

  return (
    <Dialog open onOpenChange={(a) => !a && onKapat()}>
      <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Araç ekle</DialogTitle>
        </DialogHeader>
        <p className="text-xs text-muted-foreground">
          Uygunluğa göre sıralı: çakışması ve evrak sorunu olmayan, özmal ve kapasitesi ihtiyaca yakın araçlar önce. Kırmızı uyarılar onayla geçilir, aynı tarihte başka
          turda olan araç atanamaz.
        </p>

        {isLoading ? (
          <div className="grid gap-2 sm:grid-cols-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-20 rounded-xl" />
            ))}
          </div>
        ) : isError ? (
          <p className="text-sm text-destructive">Araçlar yüklenemedi.</p>
        ) : !adaylar.length ? (
          <p className="text-sm text-muted-foreground">Atanabilecek araç yok.</p>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2">
            {gorunen.map((a) => {
              const engel = a.uyarilar.some((u) => u.seviye === "ENGEL");
              return (
                <button
                  key={a.vehicleId}
                  type="button"
                  disabled={engel}
                  onClick={() => sec(a)}
                  className={cn(
                    "flex flex-col gap-1.5 rounded-xl border px-3 py-2.5 text-left text-sm transition-colors",
                    secili?.vehicleId === a.vehicleId ? "border-orange-400/70 bg-orange-500/10" : "border-white/10 bg-white/[0.03] hover:bg-white/[0.06]",
                    engel && "cursor-not-allowed opacity-50 hover:bg-white/[0.03]"
                  )}
                >
                  <span className="flex items-center justify-between gap-2">
                    <span className="font-mono font-semibold">{a.plaka}</span>
                    <span className="flex items-center gap-1.5">
                      <span className="text-xs tabular-nums">{a.kisiSayisi ?? "?"} kişi</span>
                      {a.ownership === "OWNED" ? <Badge variant="success">Özmal</Badge> : <Badge>Kiralık</Badge>}
                    </span>
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {a.sofor ?? "Şoför atanmamış"}
                    {a.tedarikci ? ` · ${a.tedarikci}` : ""}
                  </span>
                  {a.uyarilar.length ? (
                    <span className="flex flex-col gap-0.5">
                      {a.uyarilar.map((u, i) => (
                        <UyariSatiri key={i} u={u} />
                      ))}
                    </span>
                  ) : (
                    <span className="text-xs text-emerald-400">Uygun</span>
                  )}
                </button>
              );
            })}
          </div>
        )}
        {adaylar.length > 8 && !hepsi ? (
          <Button variant="ghost" size="sm" className="self-start" onClick={() => setHepsi(true)}>
            Tüm araçları göster ({adaylar.length})
          </Button>
        ) : null}

        {secili ? (
          <div className="flex flex-col gap-3 rounded-xl border border-white/10 p-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <Label>Şoför</Label>
                <Select value={sofor || "yok"} onValueChange={(v) => setSofor(v === "yok" ? "" : v)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="yok">Şoför yok</SelectItem>
                    {(data?.soforler ?? []).map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.adSoyad}
                        {s.id === secili.driverId ? " (aracın şoförü)" : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {baskaSofor ? <span className="text-[11px] text-muted-foreground">Seçilen şoförün belgeleri kaydederken kontrol edilir.</span> : null}
              </div>
              {tur.kiraGorunur ? (
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="a-kira">Kira bedeli (₺){secili.ownership === "RENTED" ? "" : " — özmal araçta boş bırakın"}</Label>
                  <Input id="a-kira" inputMode="decimal" value={kira} onChange={(e) => setKira(e.target.value.replace(/[^\d.,]/g, ""))} placeholder="Tedarikçiye ödenecek tutar" />
                </div>
              ) : null}
            </div>
            {kirmizi ? (
              <label className="flex items-start gap-2 text-sm text-rose-300">
                <Checkbox checked={onay} onCheckedChange={(v) => setOnay(v === true)} className="mt-0.5" />
                Evrak uyarılarını gördüm, aracı yine de atıyorum.
              </label>
            ) : null}
          </div>
        ) : null}

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onKapat}>
            Vazgeç
          </Button>
          <Button disabled={!secili || (kirmizi && !onay) || ata.isPending} onClick={() => ata.mutate()}>
            {ata.isPending ? "Atanıyor…" : secili ? `${secili.plaka} aracını ata` : "Araç seçin"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function AtamaPenceresi({ tur, atama, onKapat }: { tur: TurDetay; atama: Atama; onKapat: () => void }) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { data: soforler } = useQuery({
    queryKey: ["drivers", "tur-secim"],
    queryFn: () => apiIstek<{ id: string; adSoyad: string }[]>("/api/drivers"),
  });
  const [sofor, setSofor] = useState(atama.driverId ?? "");
  const [kira, setKira] = useState(atama.kiraBedeli != null ? String(atama.kiraBedeli) : "");

  const kaydet = useMutation({
    mutationFn: () =>
      apiIstek<{ uyarilar: Uyari[] }>(`/api/tours/${tur.id}/vehicles/${atama.id}`, {
        method: "PATCH",
        json: { driverId: sofor || null, ...(tur.kiraGorunur ? { kiraBedeli: kira ? sayi(kira) : null } : {}) },
      }),
    onSuccess: ({ uyarilar }) => {
      queryClient.invalidateQueries({ queryKey: ["tours"] });
      const kirmizi = uyarilar.filter((u) => u.seviye === "KIRMIZI");
      toast(
        kirmizi.length
          ? { title: "Kaydedildi, dikkat", description: kirmizi.map((u) => u.mesaj).join("; "), variant: "destructive" }
          : { title: "Atama güncellendi" }
      );
      onKapat();
    },
    onError: (e: Error) => toast({ title: "Kaydedilemedi", description: e.message, variant: "destructive" }),
  });

  return (
    <Dialog open onOpenChange={(a) => !a && onKapat()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{atama.plaka}</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <Label>Şoför</Label>
            <Select value={sofor || "yok"} onValueChange={(v) => setSofor(v === "yok" ? "" : v)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="yok">Şoför yok</SelectItem>
                {(Array.isArray(soforler) ? soforler : []).map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.adSoyad}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {tur.kiraGorunur ? (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="d-kira">Kira bedeli (₺)</Label>
              <Input id="d-kira" inputMode="decimal" value={kira} onChange={(e) => setKira(e.target.value.replace(/[^\d.,]/g, ""))} />
            </div>
          ) : null}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onKapat}>
            Vazgeç
          </Button>
          <Button disabled={kaydet.isPending} onClick={() => kaydet.mutate()}>
            Kaydet
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
