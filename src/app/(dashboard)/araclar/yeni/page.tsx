"use client";

import { useRouter } from "next/navigation";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { vehicleSchema, VehicleFormData } from "@/lib/validations";
import { Button } from "@/components/ui/button";
import { BackButton } from "@/components/layout/back-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/components/ui/use-toast";
import { FileText } from "lucide-react";
import Link from "next/link";

async function fetchSuppliers() {
  const res = await fetch("/api/suppliers");
  if (!res.ok) throw new Error("Tedarikçiler yüklenemedi");
  return res.json();
}

async function fetchDrivers() {
  const res = await fetch("/api/drivers");
  if (!res.ok) throw new Error("Şoförler yüklenemedi");
  return res.json();
}

async function createVehicle(data: VehicleFormData) {
  const res = await fetch("/api/vehicles", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const error = await res.json();
    throw new Error(error.error || "Araç oluşturulamadı");
  }
  return res.json();
}

export default function NewVehiclePage() {
  const router = useRouter();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: suppliers } = useQuery({
    queryKey: ["suppliers"],
    queryFn: fetchSuppliers,
  });

  const { data: drivers } = useQuery({
    queryKey: ["drivers"],
    queryFn: fetchDrivers,
  });

  // Filter drivers that don't have a vehicle assigned
  const availableDrivers = drivers?.filter((d: { vehicle: unknown }) => !d.vehicle) || [];

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<VehicleFormData>({
    resolver: zodResolver(vehicleSchema),
  });

  const mutation = useMutation({
    mutationFn: createVehicle,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["vehicles"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-stats"] });
      queryClient.invalidateQueries({ queryKey: ["drivers"] });
      toast({ title: "Araç oluşturuldu" });
      router.push("/araclar");
    },
    onError: (error: Error) => {
      toast({ title: "Hata", description: error.message, variant: "destructive" });
    },
  });

  const onSubmit = (data: VehicleFormData) => {
    mutation.mutate(data);
  };

  return (
    <div>
      <div className="flex items-center gap-4 mb-6">
        <BackButton fallbackHref="/araclar" />
        <div>
          <h1 className="text-2xl font-bold">Yeni Araç</h1>
          <p className="text-muted-foreground">Yeni bir araç kaydı oluşturun</p>
        </div>
      </div>

      <Card className="max-w-2xl">
        <CardHeader>
          <CardTitle>Araç Bilgileri</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="plaka">Plaka *</Label>
              <Input
                id="plaka"
                {...register("plaka")}
                placeholder="34ABC123"
                className="uppercase"
              />
              {errors.plaka && (
                <p className="text-xs text-destructive">{errors.plaka.message}</p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="marka">Marka</Label>
                <Input id="marka" {...register("marka")} placeholder="Mercedes" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="model">Model</Label>
                <Input id="model" {...register("model")} placeholder="Sprinter" />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="kisiSayisi">Kişi Sayısı</Label>
              <Input
                id="kisiSayisi"
                type="number"
                {...register("kisiSayisi")}
                placeholder="16"
              />
            </div>

            <div className="space-y-2">
              <Label>Sahiplik *</Label>
              <Select
                value={watch("ownership") || "RENTED"}
                onValueChange={(value) =>
                  value && setValue("ownership", value as "RENTED" | "OWNED")
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="RENTED">Kiralık (Tedarikçiden)</SelectItem>
                  <SelectItem value="OWNED">Özmal (Şirketin kendi aracı)</SelectItem>
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                Özmal araçlar için tedarikçi seçimi gerekmez; gelir/gider takibi
                Yakıt ve Giderler modüllerinden yapılır.
              </p>
            </div>

            {watch("ownership") !== "OWNED" && (
              <div className="space-y-2">
                <Label>Tedarikçi *</Label>
                <Select
                  value={watch("supplierId") || ""}
                  onValueChange={(value) => value && setValue("supplierId", value, { shouldValidate: true })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Tedarikçi seçin" />
                  </SelectTrigger>
                  <SelectContent>
                    {suppliers?.map((supplier: { id: string; firmaAdi: string }) => (
                      <SelectItem key={supplier.id} value={supplier.id}>
                        {supplier.firmaAdi}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {errors.supplierId && (
                  <p className="text-xs text-destructive">{errors.supplierId.message}</p>
                )}
              </div>
            )}

            <div className="space-y-2">
              <Label>Şoför (Opsiyonel)</Label>
              <Select
                value={watch("driverId") || "__none__"}
                onValueChange={(value) => value && setValue("driverId", value === "__none__" ? null : value)}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Şoför seçin (opsiyonel)" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">Şoför atama</SelectItem>
                  {availableDrivers.map((driver: { id: string; adSoyad: string }) => (
                    <SelectItem key={driver.id} value={driver.id}>
                      {driver.adSoyad}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="border-t pt-4 mt-4">
              <div className="flex items-center gap-2 mb-3">
                <FileText className="w-4 h-4" />
                <h3 className="font-semibold">Evrak / Belge Bitiş Tarihleri</h3>
              </div>
              <p className="text-xs text-muted-foreground mb-4">
                Tarihler isteğe bağlıdır. Süresi yaklaşan evraklar listede uyarı olarak görünür.
              </p>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="ruhsatBitis">Ruhsat Bitiş</Label>
                  <Input id="ruhsatBitis" type="date" {...register("ruhsatBitis")} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="sigortaBitis">Sigorta Bitiş</Label>
                  <Input id="sigortaBitis" type="date" {...register("sigortaBitis")} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="muayeneBitis">Muayene Bitiş</Label>
                  <Input id="muayeneBitis" type="date" {...register("muayeneBitis")} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="koltukSigortasiBitis">Koltuk Sigortası Bitiş</Label>
                  <Input
                    id="koltukSigortasiBitis"
                    type="date"
                    {...register("koltukSigortasiBitis")}
                  />
                </div>
                <div className="space-y-2 md:col-span-2">
                  <Label htmlFor="calismaRuhsatiBitis">Çalışma Ruhsatı Bitiş</Label>
                  <Input
                    id="calismaRuhsatiBitis"
                    type="date"
                    {...register("calismaRuhsatiBitis")}
                  />
                </div>
              </div>
            </div>

            <div className="flex gap-4 pt-4">
              <Button type="submit" disabled={isSubmitting || mutation.isPending}>
                {mutation.isPending ? "Kaydediliyor..." : "Kaydet"}
              </Button>
              <Button type="button" variant="outline" asChild>
                <Link href="/araclar">İptal</Link>
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
