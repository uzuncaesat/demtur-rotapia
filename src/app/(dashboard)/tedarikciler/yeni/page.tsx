"use client";

import { useRouter } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { supplierSchema, SupplierFormData } from "@/lib/validations";
import { Button } from "@/components/ui/button";
import { BackButton } from "@/components/layout/back-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/components/ui/use-toast";

import Link from "next/link";

async function createSupplier(data: SupplierFormData) {
  const res = await fetch("/api/suppliers", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  if (!res.ok) throw new Error("Tedarikçi oluşturulamadı");
  return res.json();
}

export default function NewSupplierPage() {
  const router = useRouter();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<SupplierFormData>({
    resolver: zodResolver(supplierSchema),
  });

  const mutation = useMutation({
    mutationFn: createSupplier,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["suppliers"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-stats"] });
      toast({ title: "Tedarikçi oluşturuldu" });
      router.push("/tedarikciler");
    },
    onError: () => {
      toast({ title: "Hata", description: "Tedarikçi oluşturulamadı", variant: "destructive" });
    },
  });

  const onSubmit = (data: SupplierFormData) => {
    mutation.mutate(data);
  };

  return (
    <div>
      <div className="flex items-center gap-4 mb-6">
        <BackButton fallbackHref="/tedarikciler" />
        <div>
          <h1 className="text-2xl font-bold">Yeni Tedarikçi</h1>
          <p className="text-muted-foreground">Yeni bir tedarikçi firması ekleyin</p>
        </div>
      </div>

      <Card className="max-w-2xl">
        <CardHeader>
          <CardTitle>Tedarikçi Bilgileri</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="firmaAdi">Firma Adı *</Label>
              <Input id="firmaAdi" {...register("firmaAdi")} />
              {errors.firmaAdi && (
                <p className="text-xs text-destructive">{errors.firmaAdi.message}</p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="vergiNo">Vergi No</Label>
                <Input id="vergiNo" {...register("vergiNo")} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="vergiDairesi">Vergi Dairesi</Label>
                <Input id="vergiDairesi" {...register("vergiDairesi")} />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="telefon">Telefon</Label>
                <Input id="telefon" {...register("telefon")} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="email">Email</Label>
                <Input id="email" type="email" {...register("email")} />
                {errors.email && (
                  <p className="text-xs text-destructive">{errors.email.message}</p>
                )}
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="adres">Adres</Label>
              <Textarea id="adres" {...register("adres")} />
            </div>

            <label htmlFor="kendiFirmamiz" className="flex cursor-pointer items-start gap-3 rounded-xl border border-border p-3">
              <input
                id="kendiFirmamiz"
                type="checkbox"
                className="mt-1 h-4 w-4 accent-orange-500"
                {...register("kendiFirmamiz")}
              />
              <span className="space-y-0.5">
                <span className="block text-sm font-medium">Kendi firmamız</span>
                <span className="block text-xs text-muted-foreground">
                  Bu tedarikçi kendi araçlarınızı fatura eden kendi (grup) şirketinizse işaretleyin. Kâr analizinde
                  araçları özmal gibi hesaplanır (yakıt + gider + sabit gider); birim fiyat &quot;taşeron fiyatı&quot;
                  olarak karşılaştırmada kalır. Hakediş raporları değişmez.
                </span>
              </span>
            </label>

            <div className="flex gap-4 pt-4">
              <Button type="submit" disabled={isSubmitting || mutation.isPending}>
                {mutation.isPending ? "Kaydediliyor..." : "Kaydet"}
              </Button>
              <Button type="button" variant="outline" asChild>
                <Link href="/tedarikciler">İptal</Link>
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
