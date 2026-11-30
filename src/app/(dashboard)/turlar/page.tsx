"use client";

import { useMemo, useState } from "react";
import { notFound } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Bus, CalendarDays, Info, Plus, Sparkles } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useToast } from "@/components/ui/use-toast";
import { TUR_ENABLED } from "@/lib/features";
import { cn, formatCurrency } from "@/lib/utils";
import {
  bosAraclar,
  ornekTurlar,
  seferliAraclar,
  sonrakiCumartesiler,
  turOzet,
  yolcuDurumu,
  type AracAday,
  type OrnekTur,
  type SeferKaydi,
  type TurDurumu,
} from "@/lib/tur-onizleme";

// Tur modülü önizlemesi: turlar ve yolcular örnektir, hiçbir şey kaydedilmez.
// Boştaki araç önerisi ise sistemdeki gerçek araç ve puantaj kayıtlarından hesaplanır (yalnızca okuma).

type AracApi = {
  id: string;
  plaka: string;
  kisiSayisi: number | null;
  ownership: string;
  driver?: { adSoyad?: string | null } | null;
};
type PuantajApi = { vehicle: { id: string }; entries: { tarih: string; seferSayisi: number }[] };

async function fetchAraclar(): Promise<AracAday[]> {
  const res = await fetch("/api/vehicles");
  if (!res.ok) throw new Error("Araçlar alınamadı");
  const j = await res.json();
  const liste: AracApi[] = Array.isArray(j) ? j : (Object.values(j).find(Array.isArray) as AracApi[]) ?? [];
  return liste.map((a) => ({ id: a.id, plaka: a.plaka, kisiSayisi: a.kisiSayisi, ownership: a.ownership, sofor: a.driver?.adSoyad ?? null }));
}

/** Son 4 haftanın sefer kayıtları (bu ay + geçen ay puantajları) */
async function fetchSeferKayitlari(): Promise<SeferKaydi[]> {
  const b = new Date();
  const aylar = [
    { yil: b.getFullYear(), ay: b.getMonth() + 1 },
    b.getMonth() === 0 ? { yil: b.getFullYear() - 1, ay: 12 } : { yil: b.getFullYear(), ay: b.getMonth() },
  ];
  const sonuc: SeferKaydi[] = [];
  for (const { yil, ay } of aylar) {
    const res = await fetch(`/api/timesheets?yil=${yil}&ay=${ay}`);
    if (!res.ok) throw new Error("Puantajlar alınamadı");
    const j = await res.json();
    const liste: PuantajApi[] = Array.isArray(j) ? j : (Object.values(j).find(Array.isArray) as PuantajApi[]) ?? [];
    for (const ts of liste) for (const e of ts.entries ?? []) sonuc.push({ vehicleId: ts.vehicle.id, tarih: e.tarih, seferSayisi: e.seferSayisi });
  }
  return sonuc;
}

const DURUM: Record<TurDurumu, { ad: string; variant: "success" | "warning" | "default" | "primary" }> = {
  SATISTA: { ad: "Satışta", variant: "success" },
  DOLDU: { ad: "Doldu", variant: "primary" },
  TASLAK: { ad: "Taslak", variant: "default" },
  TAMAMLANDI: { ad: "Tamamlandı", variant: "default" },
};
const YOLCU = { ODENDI: { ad: "Ödendi", variant: "success" }, KAPORA: { ad: "Kapora", variant: "warning" }, BEKLIYOR: { ad: "Bekliyor", variant: "destructive" } } as const;

const gunYaz = (d: Date) =>
  `${d.toLocaleDateString("tr-TR", { weekday: "short" })} ${d.toLocaleDateString("tr-TR", { day: "numeric", month: "long" })}`;
const tarihInput = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

function Doluluk({ satilan, kontenjan }: { satilan: number; kontenjan: number }) {
  const oran = kontenjan ? Math.min(1, satilan / kontenjan) : 0;
  return (
    <div className="flex items-center gap-2">
      <div className="h-1.5 w-20 overflow-hidden rounded-full bg-white/10">
        <div className="h-full rounded-full bg-gradient-to-r from-orange-400 to-rose-500" style={{ width: `${oran * 100}%` }} />
      </div>
      <span className="tabular-nums text-sm">{satilan}/{kontenjan}</span>
    </div>
  );
}

function AracOnerisi({ tarih, gereken, turlar, secili, onSec }: {
  tarih: Date; gereken: number; turlar: OrnekTur[]; secili?: string; onSec?: (a: AracAday) => void;
}) {
  const araclar = useQuery({ queryKey: ["vehicles", "tur-onizleme"], queryFn: fetchAraclar });
  const kayitlar = useQuery({ queryKey: ["timesheets", "tur-onizleme"], queryFn: fetchSeferKayitlari });
  const bugun = useMemo(() => new Date(), []);
  if (araclar.isLoading || kayitlar.isLoading) return <p className="text-sm text-muted-foreground">Araçlar kontrol ediliyor…</p>;
  if (araclar.isError || kayitlar.isError) return <p className="text-sm text-destructive">Araç bilgisi alınamadı.</p>;
  const mesgul = seferliAraclar(kayitlar.data ?? [], tarih, bugun);
  const turda = new Set(turlar.filter((t) => tarihInput(t.tarih) === tarihInput(tarih)).map((t) => t.plaka));
  const bos = bosAraclar(araclar.data ?? [], mesgul, turda, gereken);
  if (!bos.length) return <p className="text-sm text-muted-foreground">Bu tarihte kapasitesi yeten boş araç yok.</p>;
  return (
    <div className="flex flex-col gap-2">
      <p className="text-xs text-muted-foreground">
        {bos.length} araç uygun · {mesgul.size} araç o gün serviste. Özmal araçlar önce listelenir.
      </p>
      <div className="grid gap-2 sm:grid-cols-2">
        {bos.slice(0, 6).map((a) => (
          <button
            key={a.id}
            type="button"
            onClick={() => onSec?.(a)}
            className={cn(
              "flex items-center justify-between gap-3 rounded-xl border px-3 py-2.5 text-left text-sm transition-colors",
              secili === a.id ? "border-orange-400/70 bg-orange-500/10" : "border-white/10 bg-white/[0.03] hover:bg-white/[0.06]",
              !onSec && "cursor-default"
            )}
          >
            <span className="flex flex-col">
              <span className="font-mono font-semibold">{a.plaka}</span>
              <span className="text-xs text-muted-foreground">{a.sofor ?? "Şoför atanmamış"}</span>
            </span>
            <span className="flex flex-col items-end gap-1">
              <span className="tabular-nums text-xs">{a.kisiSayisi ?? "?"} kişi</span>
              {a.ownership === "OWNED" ? <Badge variant="success">Özmal</Badge> : <Badge>Kiralık</Badge>}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

function TurDetay({ tur }: { tur: OrnekTur }) {
  const o = turOzet(tur);
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted-foreground">
        <span>{gunYaz(tur.tarih)} · {tur.sure}</span>
        <span>Kalkış {tur.kalkisSaati} · {tur.kalkisYeri}</span>
        <span><span className="font-mono">{tur.plaka}</span> · {tur.sofor}</span>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        {[
          ["Doluluk", `${o.satilan}/${tur.kontenjan}`],
          ["Tahsilat", formatCurrency(o.tahsilat)],
          ["Alacak", formatCurrency(o.alacak)],
          ["Gider", formatCurrency(o.gider)],
          ["Tahmini kâr", formatCurrency(o.kar)],
        ].map(([ad, deger], i) => (
          <div key={ad} className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
            <p className="text-[11px] text-muted-foreground">{ad}</p>
            <p className={cn("text-base font-semibold tabular-nums", i === 4 && (o.kar >= 0 ? "text-emerald-400" : "text-red-400"))}>{deger}</p>
          </div>
        ))}
      </div>
      <Tabs defaultValue="yolcular">
        <TabsList>
          <TabsTrigger value="yolcular">Yolcular ({tur.yolcular.length})</TabsTrigger>
          <TabsTrigger value="giderler">Giderler</TabsTrigger>
          <TabsTrigger value="program">Program</TabsTrigger>
        </TabsList>
        <TabsContent value="yolcular">
          {tur.yolcular.length ? (
            <div className="max-h-64 overflow-auto">
              <Table>
                <TableHeader><TableRow><TableHead>Yolcu</TableHead><TableHead>Kişi</TableHead><TableHead className="text-right">Tutar</TableHead><TableHead className="text-right">Ödenen</TableHead><TableHead>Durum</TableHead></TableRow></TableHeader>
                <TableBody>
                  {tur.yolcular.map((y, i) => {
                    const d = YOLCU[yolcuDurumu(y)];
                    return (
                      <TableRow key={i}>
                        <TableCell>{y.ad}</TableCell>
                        <TableCell className="tabular-nums">{y.kisi}</TableCell>
                        <TableCell className="text-right tabular-nums">{formatCurrency(y.tutar)}</TableCell>
                        <TableCell className="text-right tabular-nums">{formatCurrency(Math.min(y.odenen, y.tutar))}</TableCell>
                        <TableCell><Badge variant={d.variant}>{d.ad}</Badge></TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          ) : (
            <p className="py-6 text-center text-sm text-muted-foreground">Henüz yolcu yok; tur taslak aşamasında.</p>
          )}
        </TabsContent>
        <TabsContent value="giderler">
          <Table>
            <TableBody>
              {tur.giderler.map((g) => (
                <TableRow key={g.kalem}><TableCell>{g.kalem}</TableCell><TableCell className="text-right tabular-nums">{formatCurrency(g.tutar)}</TableCell></TableRow>
              ))}
              <TableRow><TableCell className="font-semibold">Toplam</TableCell><TableCell className="text-right font-semibold tabular-nums">{formatCurrency(o.gider)}</TableCell></TableRow>
            </TableBody>
          </Table>
        </TabsContent>
        <TabsContent value="program" className="flex flex-col gap-4">
          <ul className="flex flex-col gap-1.5 text-sm">
            {tur.program.map(([s, a]) => (
              <li key={s + a} className="grid grid-cols-[64px_1fr] gap-3"><span className="font-semibold tabular-nums text-orange-300">{s}</span><span>{a}</span></li>
            ))}
          </ul>
          <div className="grid gap-4 text-sm sm:grid-cols-2">
            <div><p className="font-semibold">Fiyata dahil</p><ul className="mt-1 list-disc pl-5 text-muted-foreground">{tur.dahil.map((x) => <li key={x}>{x}</li>)}</ul></div>
            <div><p className="font-semibold">Dahil değil</p><ul className="mt-1 list-disc pl-5 text-muted-foreground">{tur.haric.map((x) => <li key={x}>{x}</li>)}</ul></div>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}

export default function TurlarPage() {
  if (!TUR_ENABLED) notFound();
  return <TurlarIcerik />;
}

function TurlarIcerik() {
  const { toast } = useToast();
  const turlar = useMemo(() => ornekTurlar(new Date()), []);
  const [secili, setSecili] = useState<OrnekTur | null>(null);
  const [yeniAcik, setYeniAcik] = useState(false);
  const ilkCumartesi = useMemo(() => sonrakiCumartesiler(new Date(), 1)[0], []);
  const [yeniTarih, setYeniTarih] = useState(tarihInput(ilkCumartesi));
  const [yeniKontenjan, setYeniKontenjan] = useState("27");
  const [yeniArac, setYeniArac] = useState<AracAday | null>(null);

  const toplam = turlar.map(turOzet).reduce(
    (s, o) => ({ satilan: s.satilan + o.satilan, kontenjan: s.kontenjan, tahsilat: s.tahsilat + o.tahsilat, kar: s.kar + o.kar }),
    { satilan: 0, kontenjan: turlar.reduce((s, t) => s + t.kontenjan, 0), tahsilat: 0, kar: 0 }
  );
  const yeniTarihDate = (() => { const [y, m, d] = yeniTarih.split("-").map(Number); return y ? new Date(y, m - 1, d) : ilkCumartesi; })();

  return (
    <div>
      <PageHeader
        title="Turlar"
        description="Tur planlama, yolcu ve tahsilat takibi, tur kârı."
        action={<Button onClick={() => { setYeniArac(null); setYeniAcik(true); }}><Plus className="h-4 w-4" /> Yeni tur</Button>}
      />

      <div className="mb-5 flex items-start gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/[0.07] px-4 py-3 text-sm">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
        <p><span className="font-semibold text-amber-300">Önizleme.</span> Turlar ve yolcular örnektir, bu sürümde kayıt yapılmaz. Boştaki araç önerisi ise sistemdeki gerçek araç ve puantaj kayıtlarından hesaplanır.</p>
      </div>

      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          ["Yaklaşan tur", String(turlar.length)],
          ["Satılan koltuk", `${toplam.satilan} / ${toplam.kontenjan}`],
          ["Tahsil edilen", formatCurrency(toplam.tahsilat)],
          ["Tahmini tur kârı", formatCurrency(toplam.kar)],
        ].map(([ad, deger], i) => (
          <Card key={ad}><CardContent className="p-4">
            <p className="text-xs text-muted-foreground">{ad}</p>
            <p className={cn("mt-1 text-2xl font-semibold tabular-nums", i === 3 && "text-emerald-400")}>{deger}</p>
          </CardContent></Card>
        ))}
      </div>

      <Card className="mb-5">
        <CardContent className="flex flex-col gap-3 p-4">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <Sparkles className="h-4 w-4 text-orange-400" />
            {gunYaz(ilkCumartesi)} için boştaki araçlar
          </div>
          <AracOnerisi tarih={ilkCumartesi} gereken={14} turlar={turlar} />
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Tur</TableHead><TableHead>Tarih</TableHead><TableHead>Araç</TableHead><TableHead>Şoför</TableHead>
                  <TableHead>Doluluk</TableHead><TableHead className="text-right">Tahsilat</TableHead><TableHead className="text-right">Gider</TableHead>
                  <TableHead className="text-right">Tahmini kâr</TableHead><TableHead>Durum</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {turlar.map((t) => {
                  const o = turOzet(t);
                  return (
                    <TableRow key={t.id} className="cursor-pointer" onClick={() => setSecili(t)}>
                      <TableCell className="font-medium">{t.ad}<span className="block text-xs text-muted-foreground">{t.sure}</span></TableCell>
                      <TableCell className="whitespace-nowrap">{gunYaz(t.tarih)}</TableCell>
                      <TableCell className="font-mono text-sm">{t.plaka}</TableCell>
                      <TableCell>{t.sofor}</TableCell>
                      <TableCell><Doluluk satilan={o.satilan} kontenjan={t.kontenjan} /></TableCell>
                      <TableCell className="text-right tabular-nums">{formatCurrency(o.tahsilat)}</TableCell>
                      <TableCell className="text-right tabular-nums">{formatCurrency(o.gider)}</TableCell>
                      <TableCell className={cn("text-right font-semibold tabular-nums", o.kar >= 0 ? "text-emerald-400" : "text-red-400")}>{formatCurrency(o.kar)}</TableCell>
                      <TableCell><Badge variant={DURUM[t.durum].variant}>{DURUM[t.durum].ad}</Badge></TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <Dialog open={!!secili} onOpenChange={(a) => !a && setSecili(null)}>
        <DialogContent className="max-w-3xl">
          <DialogHeader><DialogTitle className="flex items-center gap-2"><Bus className="h-5 w-5 text-orange-400" />{secili?.ad}</DialogTitle></DialogHeader>
          {secili ? <TurDetay tur={secili} /> : null}
        </DialogContent>
      </Dialog>

      <Dialog open={yeniAcik} onOpenChange={setYeniAcik}>
        <DialogContent className="max-w-2xl">
          <DialogHeader><DialogTitle>Yeni tur</DialogTitle></DialogHeader>
          <form
            className="flex flex-col gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              setYeniAcik(false);
              toast({ title: "Önizleme sürümü", description: "Bu sürümde tur kaydedilmez; kayıt tur modülünün ilk sürümüyle gelecek." });
            }}
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5 sm:col-span-2"><Label htmlFor="tur-ad">Tur adı</Label><Input id="tur-ad" placeholder="Örn. Sapanca Gölü ve Maşukiye" /></div>
              <div className="flex flex-col gap-1.5"><Label htmlFor="tur-tarih"><CalendarDays className="mr-1 inline h-3.5 w-3.5" />Tarih</Label>
                <Input id="tur-tarih" type="date" min={tarihInput(new Date())} value={yeniTarih} onChange={(e) => { setYeniTarih(e.target.value); setYeniArac(null); }} /></div>
              <div className="flex flex-col gap-1.5"><Label htmlFor="tur-saat">Kalkış saati</Label><Input id="tur-saat" type="time" defaultValue="07:30" /></div>
              <div className="flex flex-col gap-1.5"><Label htmlFor="tur-yer">Kalkış yeri</Label><Input id="tur-yer" placeholder="Örn. İzmit Otogar" /></div>
              <div className="flex flex-col gap-1.5"><Label htmlFor="tur-fiyat">Kişi başı fiyat (₺)</Label><Input id="tur-fiyat" inputMode="numeric" placeholder="1250" /></div>
              <div className="flex flex-col gap-1.5"><Label htmlFor="tur-kontenjan">Kontenjan</Label>
                <Input id="tur-kontenjan" inputMode="numeric" value={yeniKontenjan} onChange={(e) => { setYeniKontenjan(e.target.value.replace(/\D/g, "")); setYeniArac(null); }} /></div>
            </div>
            <div className="flex flex-col gap-2 rounded-xl border border-white/10 p-3">
              <p className="flex items-center gap-2 text-sm font-semibold"><Sparkles className="h-4 w-4 text-orange-400" />Önerilen araçlar · {gunYaz(yeniTarihDate)}</p>
              <AracOnerisi tarih={yeniTarihDate} gereken={Number(yeniKontenjan) || 1} turlar={turlar} secili={yeniArac?.id} onSec={setYeniArac} />
              {yeniArac ? <p className="text-sm text-muted-foreground">Seçilen: <span className="font-mono text-foreground">{yeniArac.plaka}</span>{yeniArac.sofor ? ` · şoför ${yeniArac.sofor}` : ""}</p> : null}
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setYeniAcik(false)}>Vazgeç</Button>
              <Button type="submit">Taslak olarak kaydet</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
