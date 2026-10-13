"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { Edit, MinusCircle, Plus, Trash2 } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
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
import { deductionCategories } from "@/lib/validations/deduction";

interface Deduction {
  id: string;
  yil: number;
  ay: number;
  kategori: string;
  aciklama: string;
  tutar: number;
  supplier: { id: string; firmaAdi: string };
  vehicle: { id: string; plaka: string } | null;
}
interface Supplier {
  id: string;
  firmaAdi: string;
}
interface Vehicle {
  id: string;
  plaka: string;
  supplier: { id: string } | null;
}
interface FormValues {
  supplierId: string;
  vehicleId: string;
  donem: string;
  kategori: string;
  aciklama: string;
  tutar: string;
}

const ALL = "__tum__";
const NO_VEHICLE = "__yok__";
const monthNames = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];
const kategoriLabel = (v: string) => deductionCategories.find((c) => c.value === v)?.label ?? v;

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.error || "Veri yüklenemedi");
  return body;
}

async function saveDeduction({ id, values }: { id?: string; values: FormValues }) {
  const [yil, ay] = values.donem.split("-").map(Number);
  const res = await fetch(id ? `/api/deductions/${id}` : "/api/deductions", {
    method: id ? "PUT" : "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      supplierId: values.supplierId,
      vehicleId: values.vehicleId === NO_VEHICLE ? null : values.vehicleId,
      yil,
      ay,
      kategori: values.kategori,
      aciklama: values.aciklama,
      tutar: values.tutar.replace(/\./g, "").replace(",", "."),
    }),
  });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.details?.[0]?.message || body?.error || "Kaydedilemedi");
  return body;
}

export default function KesintilerPage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const now = new Date();
  const [donem, setDonem] = useState(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`);
  const [supplierFilter, setSupplierFilter] = useState(ALL);
  const [editing, setEditing] = useState<Deduction | "new" | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const [yil, ay] = donem.split("-").map(Number);
  const query = new URLSearchParams({ yil: String(yil), ay: String(ay) });
  if (supplierFilter !== ALL) query.set("supplierId", supplierFilter);

  const { data: items, isLoading } = useQuery({
    queryKey: ["deductions", donem, supplierFilter],
    queryFn: () => getJson<Deduction[]>(`/api/deductions?${query}`),
  });
  const { data: suppliers } = useQuery({ queryKey: ["suppliers"], queryFn: () => getJson<Supplier[]>("/api/suppliers") });
  const { data: vehicles } = useQuery({ queryKey: ["vehicles"], queryFn: () => getJson<Vehicle[]>("/api/vehicles") });

  const { register, handleSubmit, reset, watch, setValue } = useForm<FormValues>();
  const formSupplier = watch("supplierId");
  const supplierVehicles = (vehicles ?? []).filter((v) => v.supplier?.id === formSupplier);

  const openForm = (item: Deduction | "new") => {
    setEditing(item);
    reset(
      item === "new"
        ? {
            supplierId: supplierFilter !== ALL ? supplierFilter : "",
            vehicleId: NO_VEHICLE,
            donem,
            kategori: "BAKIM",
            aciklama: "",
            tutar: "",
          }
        : {
            supplierId: item.supplier.id,
            vehicleId: item.vehicle?.id ?? NO_VEHICLE,
            donem: `${item.yil}-${String(item.ay).padStart(2, "0")}`,
            kategori: item.kategori,
            aciklama: item.aciklama,
            tutar: String(item.tutar).replace(".", ","),
          }
    );
  };

  const saveMutation = useMutation({
    mutationFn: saveDeduction,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["deductions"] });
      setEditing(null);
      toast({ title: "Kesinti kaydedildi", description: "Tedarikçinin hakediş raporunda ödemeden düşülür." });
    },
    onError: (e: Error) => toast({ title: "Hata", description: e.message, variant: "destructive" }),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/deductions/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error || "Silinemedi");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["deductions"] });
      setDeleteId(null);
      toast({ title: "Kesinti silindi" });
    },
    onError: (e: Error) => toast({ title: "Hata", description: e.message, variant: "destructive" }),
  });

  const toplam = (items ?? []).reduce((s, i) => s + i.tutar, 0);

  return (
    <div>
      <PageHeader
        title="Hakediş Kesintileri"
        description="Tedarikçinin aylık ödemesinden düşülecek bakım, ceza, avans ve yakıt kesintileri."
        action={
          <Button onClick={() => openForm("new")}>
            <Plus className="h-4 w-4" /> Kesinti ekle
          </Button>
        }
      />

      <div className="mb-4 flex flex-wrap items-end gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="filtre-donem" className="text-xs">Dönem</Label>
          <Input id="filtre-donem" type="month" value={donem} onChange={(e) => e.target.value && setDonem(e.target.value)} className="w-44" />
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs">Tedarikçi</Label>
          <Select value={supplierFilter} onValueChange={(v) => v && setSupplierFilter(v)}>
            <SelectTrigger className="w-64"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>Tüm tedarikçiler</SelectItem>
              {suppliers?.map((s) => (
                <SelectItem key={s.id} value={s.id}>{s.firmaAdi}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {items && items.length > 0 ? (
          <p className="ml-auto text-sm text-muted-foreground">
            {monthNames[ay - 1]} {yil} toplam kesinti:{" "}
            <span className="font-semibold text-foreground">{formatCurrency(toplam)}</span>
          </p>
        ) : null}
      </div>

      {!isLoading && (items?.length ?? 0) === 0 ? (
        <EmptyState
          icon={MinusCircle}
          title={`${monthNames[ay - 1]} ${yil} için kesinti yok`}
          description="Örneğin tedarikçi aracının sizin yaptırdığınız bakımını ya da verdiğiniz avansı ekleyin; hakediş raporunda ödemeden düşülür."
          action={
            <Button onClick={() => openForm("new")}>
              <Plus className="h-4 w-4" /> Kesinti ekle
            </Button>
          }
        />
      ) : (
        <div className="overflow-x-auto glass rounded-[22px]">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Tedarikçi</TableHead>
                <TableHead>Araç</TableHead>
                <TableHead>Kesinti</TableHead>
                <TableHead>Açıklama</TableHead>
                <TableHead className="text-right">Tutar</TableHead>
                <TableHead className="w-[90px]" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableSkeleton columns={6} />
              ) : (
                items!.map((i) => (
                  <TableRow key={i.id}>
                    <TableCell className="font-medium">{i.supplier.firmaAdi}</TableCell>
                    <TableCell className="text-muted-foreground">{i.vehicle?.plaka ?? "—"}</TableCell>
                    <TableCell>{kategoriLabel(i.kategori)}</TableCell>
                    <TableCell className="text-muted-foreground">{i.aciklama}</TableCell>
                    <TableCell className="text-right font-medium tabular-nums text-destructive">-{formatCurrency(i.tutar)}</TableCell>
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
            <DialogTitle>{editing === "new" ? "Kesinti ekle" : "Kesintiyi düzenle"}</DialogTitle>
          </DialogHeader>
          <form
            id="deduction-form"
            onSubmit={handleSubmit((values) => {
              if (!values.supplierId) {
                toast({ title: "Tedarikçi seçin", variant: "destructive" });
                return;
              }
              saveMutation.mutate({ id: editing && editing !== "new" ? editing.id : undefined, values });
            })}
            className="space-y-4"
          >
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label>Tedarikçi</Label>
                <Select
                  value={formSupplier || undefined}
                  onValueChange={(v) => {
                    if (!v) return;
                    setValue("supplierId", v);
                    setValue("vehicleId", NO_VEHICLE);
                  }}
                >
                  <SelectTrigger><SelectValue placeholder="Tedarikçi seçin" /></SelectTrigger>
                  <SelectContent>
                    {suppliers?.map((s) => (
                      <SelectItem key={s.id} value={s.id}>{s.firmaAdi}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Araç (isteğe bağlı)</Label>
                <Select value={watch("vehicleId")} onValueChange={(v) => v && setValue("vehicleId", v)} disabled={!formSupplier}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NO_VEHICLE}>Araç belirtme</SelectItem>
                    {supplierVehicles.map((v) => (
                      <SelectItem key={v.id} value={v.id}>{v.plaka}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label htmlFor="donem">Hakediş dönemi</Label>
                <Input id="donem" type="month" required {...register("donem")} />
              </div>
              <div className="space-y-2">
                <Label>Kesinti türü</Label>
                <Select value={watch("kategori")} onValueChange={(v) => v && setValue("kategori", v)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {deductionCategories.map((c) => (
                      <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="aciklama">Açıklama</Label>
              <Input id="aciklama" placeholder="Periyodik bakım – fren balatası" required {...register("aciklama")} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="tutar">Tutar (₺)</Label>
              <Input id="tutar" inputMode="decimal" placeholder="4.500" required {...register("tutar")} />
              <p className="text-xs text-muted-foreground">
                Kesinti tedarikçinin faturasını değiştirmez; hakediş raporunda &quot;Ödenecek net tutar&quot;dan düşülür.
              </p>
            </div>
          </form>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditing(null)}>Vazgeç</Button>
            <Button type="submit" form="deduction-form" disabled={saveMutation.isPending}>
              {saveMutation.isPending ? "Kaydediliyor..." : "Kaydet"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={deleteId !== null} onOpenChange={(o) => !o && setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Kesinti silinsin mi?</AlertDialogTitle>
            <AlertDialogDescription>Kesinti tedarikçinin hakediş raporundan da kalkar.</AlertDialogDescription>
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
