"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, Receipt, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useToast } from "@/components/ui/use-toast";
import { GIDER_ADI, GIDER_KATEGORILERI, type GiderKategorisi } from "@/lib/tur";
import type { TurDetay } from "@/lib/tour-data";
import { formatCurrency } from "@/lib/utils";
import { Ozetkutusu, apiIstek, gunYaz } from "./tur-ortak";

type Gider = TurDetay["expenses"][number];

export function GiderlerSekmesi({ tur }: { tur: TurDetay }) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [form, setForm] = useState<{ gider: Gider | null } | null>(null);

  const sil = useMutation({
    mutationFn: (g: Gider) => apiIstek(`/api/tours/${tur.id}/expenses/${g.id}`, { method: "DELETE" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["tours"] });
      toast({ title: "Gider silindi" });
    },
    onError: (e: Error) => toast({ title: "Silinemedi", description: e.message, variant: "destructive" }),
  });

  const o = tur.ozet;
  const kiralar = tur.kiraGorunur ? tur.vehicles.filter((v) => v.kiraBedeli != null) : [];
  const bos = !tur.expenses.length && !kiralar.length;

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        <Ozetkutusu ad="Ciro (satış)" deger={formatCurrency(o.ciro)} />
        <Ozetkutusu ad="Tahsil edilen" deger={formatCurrency(o.tahsilat)} />
        <Ozetkutusu ad="Alacak" deger={formatCurrency(o.alacak)} ton={o.alacak > 0 ? "kotu" : undefined} />
        {tur.kiraGorunur ? <Ozetkutusu ad="Araç kirası" deger={formatCurrency(o.aracKirasi ?? 0)} /> : null}
        <Ozetkutusu ad={tur.kiraGorunur ? "Toplam gider" : "Giderler"} deger={formatCurrency(o.gider)} />
        {o.kar != null ? <Ozetkutusu ad="Kâr" deger={formatCurrency(o.kar)} ton={o.kar >= 0 ? "iyi" : "kotu"} /> : null}
      </div>
      {!tur.kiraGorunur ? <p className="text-xs text-muted-foreground">Araç kirası ve kâr yalnızca yöneticiye gösterilir.</p> : null}

      <div className="flex justify-end">
        <Button onClick={() => setForm({ gider: null })}>
          <Plus className="h-4 w-4" /> Gider ekle
        </Button>
      </div>

      {bos ? (
        <EmptyState icon={Receipt} title="Gider girilmedi" description="Yakıt, otoyol, otel, rehber gibi tur masraflarını ekleyin." />
      ) : (
        <Card>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Tarih</TableHead>
                    <TableHead>Kalem</TableHead>
                    <TableHead>Açıklama</TableHead>
                    <TableHead className="text-right">Tutar</TableHead>
                    <TableHead className="w-24" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {kiralar.map((v) => (
                    <TableRow key={v.id}>
                      <TableCell className="text-muted-foreground">—</TableCell>
                      <TableCell>Araç kirası</TableCell>
                      <TableCell>
                        <span className="font-mono">{v.plaka}</span>
                        {v.tedarikci ? <span className="text-muted-foreground"> · {v.tedarikci}</span> : null}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{formatCurrency(v.kiraBedeli ?? 0)}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">Araç sekmesinden</TableCell>
                    </TableRow>
                  ))}
                  {tur.expenses.map((g) => (
                    <TableRow key={g.id}>
                      <TableCell className="whitespace-nowrap">{gunYaz(g.tarih)}</TableCell>
                      <TableCell>{GIDER_ADI[g.kategori as GiderKategorisi] ?? g.kategori}</TableCell>
                      <TableCell>{g.aciklama}</TableCell>
                      <TableCell className="text-right tabular-nums">{formatCurrency(g.tutar)}</TableCell>
                      <TableCell className="text-right">
                        <Button variant="ghost" size="icon" aria-label="Düzenle" onClick={() => setForm({ gider: g })}>
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label="Sil"
                          onClick={() => {
                            if (window.confirm(`"${g.aciklama}" gideri silinsin mi?`)) sil.mutate(g);
                          }}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
                <TableFooter>
                  <TableRow>
                    <TableCell colSpan={3} className="font-semibold">
                      Toplam
                    </TableCell>
                    <TableCell className="text-right font-semibold tabular-nums">{formatCurrency(o.gider)}</TableCell>
                    <TableCell />
                  </TableRow>
                </TableFooter>
              </Table>
            </div>
          </CardContent>
        </Card>
      )}

      {form ? <GiderPenceresi tur={tur} gider={form.gider} onKapat={() => setForm(null)} /> : null}
    </div>
  );
}

function GiderPenceresi({ tur, gider, onKapat }: { tur: TurDetay; gider: Gider | null; onKapat: () => void }) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [kategori, setKategori] = useState<GiderKategorisi>((gider?.kategori as GiderKategorisi) ?? "YAKIT");
  const [aciklama, setAciklama] = useState(gider?.aciklama ?? "");
  const [tutar, setTutar] = useState(gider ? String(gider.tutar) : "");
  const [tarih, setTarih] = useState(gider?.tarih ?? tur.baslangic);

  const kaydet = useMutation({
    mutationFn: () =>
      apiIstek(gider ? `/api/tours/${tur.id}/expenses/${gider.id}` : `/api/tours/${tur.id}/expenses`, {
        method: gider ? "PATCH" : "POST",
        json: { kategori, aciklama, tutar: Number(tutar.replace(",", ".")), tarih },
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["tours"] });
      toast({ title: gider ? "Gider güncellendi" : "Gider eklendi" });
      onKapat();
    },
    onError: (e: Error) => toast({ title: "Kaydedilemedi", description: e.message, variant: "destructive" }),
  });

  return (
    <Dialog open onOpenChange={(a) => !a && onKapat()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{gider ? "Gideri düzenle" : "Gider ekle"}</DialogTitle>
        </DialogHeader>
        <form
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            kaydet.mutate();
          }}
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label>Kalem</Label>
              <Select
                value={kategori}
                onValueChange={(v) => {
                  setKategori(v as GiderKategorisi);
                  if (!aciklama) setAciklama(GIDER_ADI[v as GiderKategorisi]);
                }}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {GIDER_KATEGORILERI.map((k) => (
                    <SelectItem key={k} value={k}>
                      {GIDER_ADI[k]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="g-tarih">Tarih *</Label>
              <Input id="g-tarih" type="date" required value={tarih} onChange={(e) => setTarih(e.target.value)} />
            </div>
            <div className="flex flex-col gap-1.5 sm:col-span-2">
              <Label htmlFor="g-aciklama">Açıklama *</Label>
              <Input id="g-aciklama" required maxLength={200} value={aciklama} onChange={(e) => setAciklama(e.target.value)} placeholder="Örn. Maşukiye dönüş mazot" />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="g-tutar">Tutar (₺) *</Label>
              <Input id="g-tutar" required inputMode="decimal" value={tutar} onChange={(e) => setTutar(e.target.value.replace(/[^\d.,]/g, ""))} />
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onKapat}>
              Vazgeç
            </Button>
            <Button type="submit" disabled={kaydet.isPending}>
              Kaydet
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
