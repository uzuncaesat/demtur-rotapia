"use client";

import { Fragment, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, ChevronRight, MoreHorizontal, Phone, Plus, Undo2, Wallet } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useToast } from "@/components/ui/use-toast";
import { ODEME_YONTEMLERI, type RezervasyonDurumu } from "@/lib/tur";
import type { TurDetay } from "@/lib/tour-data";
import { cn, formatCurrency } from "@/lib/utils";
import { ODEME_DURUM, apiIstek, gunYaz } from "./tur-ortak";

type Rez = TurDetay["reservations"][number];
const YONTEM_ADI: Record<string, string> = { NAKIT: "Nakit", HAVALE: "Havale / EFT", KART: "Kart" };
const bugun = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Istanbul" }).format(new Date());
const sayi = (s: string) => Number(s.replace(",", "."));

export function RezervasyonlarSekmesi({ tur }: { tur: TurDetay }) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [acik, setAcik] = useState<Set<string>>(new Set());
  const [form, setForm] = useState<{ rez: Rez | null } | null>(null);
  const [odeme, setOdeme] = useState<{ rez: Rez; tip: "ODEME" | "IADE" } | null>(null);
  const [silinecek, setSilinecek] = useState<Rez | null>(null);

  const yenile = () => queryClient.invalidateQueries({ queryKey: ["tours"] });
  const hata = (baslik: string) => (e: Error) => toast({ title: baslik, description: e.message, variant: "destructive" });

  const durum = useMutation({
    mutationFn: ({ rez, durum }: { rez: Rez; durum: "AKTIF" | "IPTAL" }) =>
      apiIstek(`/api/tours/${tur.id}/reservations/${rez.id}`, { method: "PATCH", json: { durum } }),
    onSuccess: (_d, v) => {
      yenile();
      toast({ title: v.durum === "IPTAL" ? "Rezervasyon iptal edildi" : "Rezervasyon geri alındı" });
    },
    onError: hata("İşlem yapılamadı"),
  });
  const sil = useMutation({
    mutationFn: (rez: Rez) => apiIstek(`/api/tours/${tur.id}/reservations/${rez.id}`, { method: "DELETE" }),
    onSuccess: () => {
      yenile();
      toast({ title: "Rezervasyon silindi" });
    },
    onError: hata("Silinemedi"),
  });
  const odemeSil = useMutation({
    mutationFn: ({ rez, pid }: { rez: Rez; pid: string }) => apiIstek(`/api/tours/${tur.id}/reservations/${rez.id}/payments/${pid}`, { method: "DELETE" }),
    onSuccess: () => {
      yenile();
      toast({ title: "Kayıt silindi" });
    },
    onError: hata("Silinemedi"),
  });

  const ac = (id: string) =>
    setAcik((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const aracAdi = (id: string | null) => tur.vehicles.find((v) => v.id === id)?.plaka ?? null;
  const cokArac = tur.vehicles.length > 1;
  const iptalTur = tur.durum === "IPTAL";
  const sutun = cokArac ? 9 : 8;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          {tur.ozet.satilan} / {tur.kontenjan} koltuk satıldı · {tur.ozet.bosKoltuk} boş
          {tur.ozet.iadeBekleyen > 0 ? <span className="text-orange-400"> · {formatCurrency(tur.ozet.iadeBekleyen)} iade bekliyor</span> : null}
        </p>
        <Button onClick={() => setForm({ rez: null })} disabled={iptalTur}>
          <Plus className="h-4 w-4" /> Rezervasyon ekle
        </Button>
      </div>

      {!tur.reservations.length ? (
        <EmptyState icon={Wallet} title="Henüz rezervasyon yok" description="Rezervasyon ekledikçe ödeme ve yolcu listesi burada oluşur." />
      ) : (
        <Card>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-8" />
                    <TableHead>İletişim</TableHead>
                    <TableHead>Kişi</TableHead>
                    {cokArac ? <TableHead>Araç</TableHead> : null}
                    <TableHead className="text-right">Tutar</TableHead>
                    <TableHead className="text-right">Ödenen</TableHead>
                    <TableHead className="text-right">Kalan</TableHead>
                    <TableHead>Durum</TableHead>
                    <TableHead className="w-10" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {tur.reservations.map((r) => {
                    const d = ODEME_DURUM[r.odemeDurumu as RezervasyonDurumu];
                    const eksik = r.kisiSayisi - r.yolcular.length;
                    return (
                      <Fragment key={r.id}>
                        <TableRow className={cn("cursor-pointer", r.durum === "IPTAL" && "opacity-60")} onClick={() => ac(r.id)}>
                          <TableCell>{acik.has(r.id) ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}</TableCell>
                          <TableCell>
                            <span className="font-medium">{r.iletisimAd}</span>
                            {r.telefon ? (
                              <a href={`tel:${r.telefon.replace(/\s/g, "")}`} onClick={(e) => e.stopPropagation()} className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
                                <Phone className="h-3 w-3" /> {r.telefon}
                              </a>
                            ) : null}
                          </TableCell>
                          <TableCell className="tabular-nums">
                            {r.kisiSayisi}
                            {eksik > 0 && r.durum !== "IPTAL" ? <span className="block text-[11px] text-orange-400">{eksik} isim eksik</span> : null}
                          </TableCell>
                          {cokArac ? <TableCell className="font-mono text-sm">{aracAdi(r.tourVehicleId) ?? <span className="font-sans text-muted-foreground">—</span>}</TableCell> : null}
                          <TableCell className="text-right tabular-nums">{formatCurrency(r.tutar)}</TableCell>
                          <TableCell className="text-right tabular-nums">{formatCurrency(r.odenen)}</TableCell>
                          <TableCell className={cn("text-right tabular-nums", r.kalan > 0 && "text-red-400")}>{formatCurrency(r.kalan)}</TableCell>
                          <TableCell>
                            <Badge variant={d.variant}>{d.ad}</Badge>
                          </TableCell>
                          <TableCell onClick={(e) => e.stopPropagation()}>
                            <DropdownMenu modal={false}>
                              <DropdownMenuTrigger asChild>
                                <Button variant="ghost" size="icon" aria-label="İşlemler">
                                  <MoreHorizontal className="h-4 w-4" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
                                {r.durum !== "IPTAL" ? <DropdownMenuItem onClick={() => setOdeme({ rez: r, tip: "ODEME" })}>Ödeme al</DropdownMenuItem> : null}
                                {r.odenen > 0 ? <DropdownMenuItem onClick={() => setOdeme({ rez: r, tip: "IADE" })}>İade yap</DropdownMenuItem> : null}
                                <DropdownMenuItem onClick={() => setForm({ rez: r })}>Düzenle / isimler</DropdownMenuItem>
                                <DropdownMenuSeparator />
                                {r.durum === "IPTAL" ? (
                                  <DropdownMenuItem disabled={iptalTur} onClick={() => durum.mutate({ rez: r, durum: "AKTIF" })}>
                                    Geri al
                                  </DropdownMenuItem>
                                ) : (
                                  <DropdownMenuItem onClick={() => durum.mutate({ rez: r, durum: "IPTAL" })}>İptal et</DropdownMenuItem>
                                )}
                                {r.payments.length === 0 ? (
                                  <DropdownMenuItem className="text-destructive" onClick={() => setSilinecek(r)}>
                                    Sil
                                  </DropdownMenuItem>
                                ) : null}
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </TableCell>
                        </TableRow>
                        {acik.has(r.id) ? (
                          <TableRow className="hover:bg-transparent">
                            <TableCell />
                            <TableCell colSpan={sutun - 1}>
                              <div className="grid gap-4 py-2 md:grid-cols-2">
                                <div className="text-sm">
                                  <p className="mb-1 font-semibold">Yolcular</p>
                                  <ol className="list-decimal pl-5">
                                    {Array.from({ length: r.kisiSayisi }).map((_, i) => (
                                      <li key={i} className={cn(!r.yolcular[i] && "text-orange-400")}>
                                        {r.yolcular[i] ?? "İsim bekleniyor"}
                                      </li>
                                    ))}
                                  </ol>
                                  {r.kalkisNoktasi ? <p className="mt-2 text-muted-foreground">Biniş: {r.kalkisNoktasi}</p> : null}
                                  {r.notlar ? <p className="mt-1 whitespace-pre-line text-muted-foreground">Not: {r.notlar}</p> : null}
                                </div>
                                <div className="text-sm">
                                  <p className="mb-1 font-semibold">Ödemeler</p>
                                  {r.payments.length ? (
                                    <ul className="flex flex-col gap-1">
                                      {r.payments.map((p) => (
                                        <li key={p.id} className="flex items-center justify-between gap-2 rounded-lg border border-white/10 px-2 py-1">
                                          <span>
                                            <span className={cn("font-medium tabular-nums", p.tip === "IADE" && "text-orange-400")}>
                                              {p.tip === "IADE" ? "−" : "+"}
                                              {formatCurrency(p.tutar)}
                                            </span>{" "}
                                            <span className="text-muted-foreground">
                                              {YONTEM_ADI[p.yontem] ?? p.yontem} · {gunYaz(p.tarih)}
                                              {p.aciklama ? ` · ${p.aciklama}` : ""}
                                              {p.kaydeden ? ` · ${p.kaydeden}` : ""}
                                            </span>
                                          </span>
                                          <Button
                                            variant="ghost"
                                            size="sm"
                                            className="h-7 text-xs"
                                            onClick={() => {
                                              if (window.confirm("Bu ödeme kaydı silinsin mi? (İşlem geçmişinde kalır)")) odemeSil.mutate({ rez: r, pid: p.id });
                                            }}
                                          >
                                            Sil
                                          </Button>
                                        </li>
                                      ))}
                                    </ul>
                                  ) : (
                                    <p className="text-muted-foreground">Ödeme yok.</p>
                                  )}
                                </div>
                              </div>
                            </TableCell>
                          </TableRow>
                        ) : null}
                      </Fragment>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      )}

      {form ? <RezervasyonPenceresi tur={tur} rez={form.rez} onKapat={() => setForm(null)} /> : null}
      {odeme ? <OdemePenceresi turId={tur.id} rez={odeme.rez} tip={odeme.tip} onKapat={() => setOdeme(null)} /> : null}

      <AlertDialog open={!!silinecek} onOpenChange={(a) => !a && setSilinecek(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Rezervasyon silinsin mi?</AlertDialogTitle>
            <AlertDialogDescription>
              {silinecek?.iletisimAd} ({silinecek?.kisiSayisi} kişi) rezervasyonu ve yolcu isimleri silinir. Yanlış girilmediyse “İptal et” tercih edin.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Vazgeç</AlertDialogCancel>
            <AlertDialogAction onClick={() => silinecek && sil.mutate(silinecek)}>Sil</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function RezervasyonPenceresi({ tur, rez, onKapat }: { tur: TurDetay; rez: Rez | null; onKapat: () => void }) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [iletisimAd, setIletisimAd] = useState(rez?.iletisimAd ?? "");
  const [telefon, setTelefon] = useState(rez?.telefon ?? "");
  const [kisi, setKisi] = useState(String(rez?.kisiSayisi ?? 1));
  const [tutar, setTutar] = useState(String(rez?.tutar ?? tur.kisiBasiFiyat));
  const [tutarElle, setTutarElle] = useState(!!rez);
  const [kalkisNoktasi, setKalkisNoktasi] = useState(rez?.kalkisNoktasi ?? "");
  const [notlar, setNotlar] = useState(rez?.notlar ?? "");
  const [arac, setArac] = useState(rez?.tourVehicleId ?? "");
  const [isimler, setIsimler] = useState((rez?.yolcular ?? []).join("\n"));
  const [ilkOdeme, setIlkOdeme] = useState("");
  const [yontem, setYontem] = useState("NAKIT");

  const kisiSayisi = Math.max(0, Number(kisi) || 0);
  const isimListesi = isimler.split("\n").map((x) => x.trim()).filter(Boolean);

  const kaydet = useMutation({
    mutationFn: async () => {
      const govde = {
        iletisimAd,
        telefon,
        kisiSayisi,
        tutar: sayi(tutar),
        kalkisNoktasi,
        notlar,
        tourVehicleId: arac || null,
        yolcular: isimListesi,
      };
      if (rez) return apiIstek(`/api/tours/${tur.id}/reservations/${rez.id}`, { method: "PATCH", json: govde });
      const { id } = await apiIstek<{ id: string }>(`/api/tours/${tur.id}/reservations`, { method: "POST", json: govde });
      if (sayi(ilkOdeme) > 0) {
        await apiIstek(`/api/tours/${tur.id}/reservations/${id}/payments`, {
          method: "POST",
          json: { tip: "ODEME", tutar: sayi(ilkOdeme), yontem, tarih: bugun(), aciklama: "Rezervasyonda alınan" },
        }).catch((e: Error) => {
          throw new Error(`Rezervasyon kaydedildi ama ödeme kaydedilemedi: ${e.message}`);
        });
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["tours"] });
      toast({ title: rez ? "Rezervasyon güncellendi" : "Rezervasyon eklendi" });
      onKapat();
    },
    onError: (e: Error) => {
      queryClient.invalidateQueries({ queryKey: ["tours"] });
      toast({ title: "Kaydedilemedi", description: e.message, variant: "destructive" });
    },
  });

  return (
    <Dialog open onOpenChange={(a) => !a && onKapat()}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{rez ? "Rezervasyonu düzenle" : "Yeni rezervasyon"}</DialogTitle>
        </DialogHeader>
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            kaydet.mutate();
          }}
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="r-ad">Ad soyad (iletişim) *</Label>
              <Input id="r-ad" required maxLength={120} value={iletisimAd} onChange={(e) => setIletisimAd(e.target.value)} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="r-tel">Telefon</Label>
              <Input id="r-tel" type="tel" maxLength={30} value={telefon} onChange={(e) => setTelefon(e.target.value)} placeholder="05xx xxx xx xx" />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="r-kisi">Kişi sayısı *</Label>
              <Input
                id="r-kisi"
                required
                inputMode="numeric"
                value={kisi}
                onChange={(e) => {
                  const v = e.target.value.replace(/\D/g, "");
                  setKisi(v);
                  if (!tutarElle) setTutar(String((Number(v) || 0) * tur.kisiBasiFiyat));
                }}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="r-tutar">Toplam tutar (₺) *</Label>
              <Input
                id="r-tutar"
                required
                inputMode="decimal"
                value={tutar}
                onChange={(e) => {
                  setTutar(e.target.value.replace(/[^\d.,]/g, ""));
                  setTutarElle(true);
                }}
              />
              <span className="text-[11px] text-muted-foreground">Kişi başı {formatCurrency(tur.kisiBasiFiyat)}; indirim için değiştirebilirsiniz.</span>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="r-binis">Biniş noktası</Label>
              <Input id="r-binis" maxLength={200} value={kalkisNoktasi} onChange={(e) => setKalkisNoktasi(e.target.value)} placeholder={tur.kalkisYeri ?? ""} />
            </div>
            {tur.vehicles.length > 1 ? (
              <div className="flex flex-col gap-1.5">
                <Label>Araç</Label>
                <Select value={arac || "yok"} onValueChange={(v) => setArac(v === "yok" ? "" : v)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="yok">Sonra belirlenecek</SelectItem>
                    {tur.vehicles.map((v) => (
                      <SelectItem key={v.id} value={v.id}>
                        {v.plaka} ({v.yolcuSayisi}/{v.kisiSayisi ?? "?"})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : null}
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="r-isim">
              Yolcu isimleri (her satıra bir kişi) · {isimListesi.length}/{kisiSayisi}
            </Label>
            <Textarea id="r-isim" rows={Math.min(8, Math.max(3, kisiSayisi))} value={isimler} onChange={(e) => setIsimler(e.target.value)} placeholder={"Sonradan da girebilirsiniz.\nAyşe Yılmaz\nMehmet Yılmaz"} />
            {isimListesi.length > kisiSayisi ? <span className="text-xs text-destructive">İsim sayısı kişi sayısından fazla.</span> : null}
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="r-not">Not</Label>
            <Textarea id="r-not" rows={2} maxLength={1000} value={notlar} onChange={(e) => setNotlar(e.target.value)} />
          </div>

          {!rez ? (
            <div className="grid gap-3 rounded-xl border border-white/10 p-3 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="r-odeme">Alınan ödeme / kapora (₺)</Label>
                <Input id="r-odeme" inputMode="decimal" value={ilkOdeme} onChange={(e) => setIlkOdeme(e.target.value.replace(/[^\d.,]/g, ""))} placeholder="0" />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label>Yöntem</Label>
                <Select value={yontem} onValueChange={setYontem}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ODEME_YONTEMLERI.map((y) => (
                      <SelectItem key={y} value={y}>
                        {YONTEM_ADI[y]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          ) : null}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onKapat}>
              Vazgeç
            </Button>
            <Button type="submit" disabled={kaydet.isPending || isimListesi.length > kisiSayisi}>
              {kaydet.isPending ? "Kaydediliyor…" : "Kaydet"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function OdemePenceresi({ turId, rez, tip, onKapat }: { turId: string; rez: Rez; tip: "ODEME" | "IADE"; onKapat: () => void }) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const varsayilan = tip === "IADE" ? rez.odenen : rez.kalan;
  const [tutar, setTutar] = useState(varsayilan > 0 ? String(varsayilan) : "");
  const [yontem, setYontem] = useState("NAKIT");
  const [tarih, setTarih] = useState(bugun());
  const [aciklama, setAciklama] = useState("");

  const kaydet = useMutation({
    mutationFn: () => apiIstek(`/api/tours/${turId}/reservations/${rez.id}/payments`, { method: "POST", json: { tip, tutar: sayi(tutar), yontem, tarih, aciklama } }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["tours"] });
      toast({ title: tip === "IADE" ? "İade kaydedildi" : "Ödeme kaydedildi" });
      onKapat();
    },
    onError: (e: Error) => toast({ title: "Kaydedilemedi", description: e.message, variant: "destructive" }),
  });

  return (
    <Dialog open onOpenChange={(a) => !a && onKapat()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {tip === "IADE" ? <Undo2 className="h-5 w-5 text-orange-400" /> : <Wallet className="h-5 w-5 text-emerald-400" />}
            {tip === "IADE" ? "İade" : "Ödeme al"} · {rez.iletisimAd}
          </DialogTitle>
        </DialogHeader>
        <p className="text-sm text-muted-foreground">
          Tutar {formatCurrency(rez.tutar)} · ödenen {formatCurrency(rez.odenen)} · kalan {formatCurrency(rez.kalan)}
        </p>
        <form
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            kaydet.mutate();
          }}
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="o-tutar">Tutar (₺) *</Label>
              <Input id="o-tutar" required inputMode="decimal" value={tutar} onChange={(e) => setTutar(e.target.value.replace(/[^\d.,]/g, ""))} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="o-tarih">Tarih *</Label>
              <Input id="o-tarih" type="date" required value={tarih} onChange={(e) => setTarih(e.target.value)} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>Yöntem</Label>
              <Select value={yontem} onValueChange={setYontem}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ODEME_YONTEMLERI.map((y) => (
                    <SelectItem key={y} value={y}>
                      {YONTEM_ADI[y]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="o-aciklama">Açıklama</Label>
              <Input id="o-aciklama" maxLength={300} value={aciklama} onChange={(e) => setAciklama(e.target.value)} />
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onKapat}>
              Vazgeç
            </Button>
            <Button type="submit" disabled={kaydet.isPending}>
              {kaydet.isPending ? "Kaydediliyor…" : "Kaydet"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
