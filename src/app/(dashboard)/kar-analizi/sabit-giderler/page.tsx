"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { Edit, Plus, Trash2, Wallet } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { BackButton } from "@/components/layout/back-button";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { EmptyState } from "@/components/ui/empty-state";
import { TableSkeleton } from "@/components/ui/table-skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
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
import { useToast } from "@/components/ui/use-toast";
import { formatCurrency } from "@/lib/utils";
import { fixedCostCategories } from "@/lib/validations/fixed-cost";

interface FixedCost {
  id: string;
  ad: string;
  kategori: string;
  tutar: number;
  periyot: "AYLIK" | "YILLIK";
  baslangicDonem: number;
  bitisDonem: number | null;
  notlar: string | null;
  vehicle: { id: string; plaka: string } | null;
}

interface VehicleOption {
  id: string;
  plaka: string;
  ownership: string;
  supplier: { firmaAdi: string; kendiFirmamiz?: boolean } | null;
}

interface FormValues {
  ad: string;
  kategori: string;
  tutar: string;
  periyot: "AYLIK" | "YILLIK";
  baslangic: string;
  bitis: string;
  vehicleId: string;
  notlar: string;
}

const ALL_VEHICLES = "__tum__";

const toMonth = (donem: number) => `${Math.floor(donem / 100)}-${String(donem % 100).padStart(2, "0")}`;
const monthLabel = (donem: number) =>
  new Date(Math.floor(donem / 100), (donem % 100) - 1, 1).toLocaleDateString("tr-TR", { month: "long", year: "numeric" });
const kategoriLabel = (v: string) => fixedCostCategories.find((c) => c.value === v)?.label ?? v;

async function fetchFixedCosts(): Promise<FixedCost[]> {
  const res = await fetch("/api/fixed-costs");
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.error || "Sabit giderler yüklenemedi");
  return body;
}

async function fetchVehicles(): Promise<VehicleOption[]> {
  const res = await fetch("/api/vehicles");
  if (!res.ok) throw new Error("Araçlar yüklenemedi");
  return res.json();
}

async function saveFixedCost({ id, values }: { id?: string; values: FormValues }) {
  const res = await fetch(id ? `/api/fixed-costs/${id}` : "/api/fixed-costs", {
    method: id ? "PUT" : "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      ...values,
      tutar: values.tutar.replace(/\./g, "").replace(",", "."),
      vehicleId: values.vehicleId === ALL_VEHICLES ? null : values.vehicleId,
      bitis: values.bitis || null,
    }),
  });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.details?.[0]?.message || body?.error || "Kaydedilemedi");
  return body;
}

export default function SabitGiderlerPage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState<FixedCost | "new" | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const { data: items, isLoading } = useQuery({ queryKey: ["fixed-costs"], queryFn: fetchFixedCosts });
  const { data: vehicles } = useQuery({ queryKey: ["vehicles"], queryFn: fetchVehicles });
  const ownVehicles = (vehicles ?? []).filter((v) => v.ownership === "OWNED" || v.supplier?.kendiFirmamiz);

  const now = new Date();
  const thisMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const { register, handleSubmit, reset, watch, setValue } = useForm<FormValues>();

  const openForm = (item: FixedCost | "new") => {
    setEditing(item);
    reset(
      item === "new"
        ? { ad: "", kategori: "SOFOR", tutar: "", periyot: "AYLIK", baslangic: thisMonth, bitis: "", vehicleId: ALL_VEHICLES, notlar: "" }
        : {
            ad: item.ad,
            kategori: item.kategori,
            tutar: String(item.tutar).replace(".", ","),
            periyot: item.periyot,
            baslangic: toMonth(item.baslangicDonem),
            bitis: item.bitisDonem ? toMonth(item.bitisDonem) : "",
            vehicleId: item.vehicle?.id ?? ALL_VEHICLES,
            notlar: item.notlar ?? "",
          }
    );
  };

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["fixed-costs"] });
    queryClient.invalidateQueries({ queryKey: ["margin-report"] });
    queryClient.invalidateQueries({ queryKey: ["dashboard-stats"] });
  };

  const saveMutation = useMutation({
    mutationFn: saveFixedCost,
    onSuccess: () => {
      invalidate();
      setEditing(null);
      toast({ title: "Sabit gider kaydedildi" });
    },
    onError: (e: Error) => toast({ title: "Hata", description: e.message, variant: "destructive" }),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/fixed-costs/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error || "Silinemedi");
    },
    onSuccess: () => {
      invalidate();
      setDeleteId(null);
      toast({ title: "Sabit gider silindi" });
    },
    onError: (e: Error) => toast({ title: "Hata", description: e.message, variant: "destructive" }),
  });

  const aktifAylik = (items ?? [])
    .filter((i) => {
      const d = now.getFullYear() * 100 + now.getMonth() + 1;
      return i.baslangicDonem <= d && (i.bitisDonem == null || i.bitisDonem >= d);
    })
    .reduce((s, i) => s + (i.periyot === "YILLIK" ? i.tutar / 12 : i.tutar), 0);

  return (
    <div>
      <div className="mb-2">
        <BackButton fallbackHref="/kar-analizi" />
      </div>
      <PageHeader
        title="Sabit Giderler"
        description="Kendi araçlarınızın aylık sabit maliyetleri: şoför maaşları, kredi, sigorta-kasko, vergi. Kâr analizinde düşülür."
        action={
          <Button onClick={() => openForm("new")}>
            <Plus className="h-4 w-4" /> Sabit gider ekle
          </Button>
        }
      />

      <p className="mb-4 text-sm text-muted-foreground">
        Bu ay geçerli toplam: <span className="font-medium text-foreground">{formatCurrency(aktifAylik)}</span> / ay.
        &quot;Tüm kendi araçlar&quot; seçilen giderler, o ay sefer yapan kendi araçlarınıza (özmal ve &quot;kendi firmamız&quot;
        tedarikçinin araçları) eşit bölünür.
      </p>

      {!isLoading && (items?.length ?? 0) === 0 ? (
        <EmptyState
          icon={Wallet}
          title="Henüz sabit gider yok"
          description="Örneğin şoför maaşlarının aylık toplamını ekleyin; kâr analizi kendi araçlarınızın gerçek kârını göstersin."
          action={
            <Button onClick={() => openForm("new")}>
              <Plus className="h-4 w-4" /> Sabit gider ekle
            </Button>
          }
        />
      ) : (
        <div className="overflow-x-auto glass rounded-[22px]">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Açıklama</TableHead>
                <TableHead>Kategori</TableHead>
                <TableHead>Araç</TableHead>
                <TableHead className="text-right">Tutar</TableHead>
                <TableHead className="text-right">Aylık</TableHead>
                <TableHead>Dönem</TableHead>
                <TableHead className="w-[90px]" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableSkeleton columns={7} />
              ) : (
                items!.map((i) => (
                  <TableRow key={i.id}>
                    <TableCell className="font-medium">{i.ad}</TableCell>
                    <TableCell className="text-muted-foreground">{kategoriLabel(i.kategori)}</TableCell>
                    <TableCell>{i.vehicle ? i.vehicle.plaka : <Badge variant="default">Tüm kendi araçlar</Badge>}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatCurrency(i.tutar)}
                      <span className="ml-1 text-xs text-muted-foreground">/{i.periyot === "YILLIK" ? "yıl" : "ay"}</span>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatCurrency(i.periyot === "YILLIK" ? i.tutar / 12 : i.tutar)}
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {monthLabel(i.baslangicDonem)} – {i.bitisDonem ? monthLabel(i.bitisDonem) : "devam ediyor"}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openForm(i)} aria-label="Düzenle">
                        <Edit className="h-4 w-4" />
                      </Button>
                      <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setDeleteId(i.id)} aria-label="Sil">
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      )}

      <Dialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing === "new" ? "Sabit gider ekle" : "Sabit gideri düzenle"}</DialogTitle>
          </DialogHeader>
          <form
            id="fixed-cost-form"
            onSubmit={handleSubmit((values) =>
              saveMutation.mutate({ id: editing && editing !== "new" ? editing.id : undefined, values })
            )}
            className="space-y-4"
          >
            <div className="space-y-2">
              <Label htmlFor="ad">Açıklama</Label>
              <Input id="ad" placeholder="Şoför maaşları + SGK" required {...register("ad")} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label>Kategori</Label>
                <Select value={watch("kategori")} onValueChange={(v) => v && setValue("kategori", v)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {fixedCostCategories.map((c) => (
                      <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Araç</Label>
                <Select value={watch("vehicleId")} onValueChange={(v) => v && setValue("vehicleId", v)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value={ALL_VEHICLES}>Tüm kendi araçlar</SelectItem>
                    {ownVehicles.map((v) => (
                      <SelectItem key={v.id} value={v.id}>{v.plaka}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label htmlFor="tutar">Tutar (₺)</Label>
                <Input id="tutar" inputMode="decimal" placeholder="250.000" required {...register("tutar")} />
              </div>
              <div className="space-y-2">
                <Label>Periyot</Label>
                <Select value={watch("periyot")} onValueChange={(v) => v && setValue("periyot", v as "AYLIK" | "YILLIK")}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="AYLIK">Aylık</SelectItem>
                    <SelectItem value="YILLIK">Yıllık (12&apos;ye bölünür)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label htmlFor="baslangic">Başlangıç ayı</Label>
                <Input id="baslangic" type="month" required {...register("baslangic")} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="bitis">Bitiş ayı (isteğe bağlı)</Label>
                <Input id="bitis" type="month" {...register("bitis")} />
              </div>
            </div>
            <p className="text-xs text-muted-foreground">
              Maaş değişince eski kaydın bitiş ayını girip yeni tutarla yeni kayıt açın; geçmiş ayların kârı değişmez.
            </p>
          </form>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditing(null)}>Vazgeç</Button>
            <Button type="submit" form="fixed-cost-form" disabled={saveMutation.isPending}>
              {saveMutation.isPending ? "Kaydediliyor..." : "Kaydet"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={deleteId !== null} onOpenChange={(o) => !o && setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Sabit gider silinsin mi?</AlertDialogTitle>
            <AlertDialogDescription>
              Silinen gider geçmiş aylar dahil kâr analizinden çıkar. Yalnızca bundan sonrasını durdurmak için
              silmek yerine bitiş ayı girin.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Vazgeç</AlertDialogCancel>
            <AlertDialogAction onClick={() => deleteId && deleteMutation.mutate(deleteId)}>Sil</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
