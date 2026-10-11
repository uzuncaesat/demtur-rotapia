"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { ExternalLink, ShieldCheck } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/components/ui/use-toast";
import { KVKK_SETTING_KEYS, type KvkkField } from "@/lib/kvkk-keys";

type KvkkForm = Record<KvkkField, string>;

const FIELDS: { name: KvkkField; label: string; placeholder: string; hint?: string }[] = [
  { name: "unvan", label: "Firma unvanı", placeholder: "Örnek Servis Taşımacılık Ltd. Şti.", hint: "Boş bırakılırsa firma adı kullanılır." },
  { name: "adres", label: "Firma adresi", placeholder: "Mahalle, cadde, no, ilçe / il" },
  {
    name: "basvuru",
    label: "KVKK başvuru adresi",
    placeholder: "kvkk@firmaniz.com veya KEP adresi",
    hint: "Çalışanlar ve tedarikçiler haklarıyla ilgili başvurularını buraya yapar.",
  },
  { name: "saklamaYil", label: "Kayıtların saklama süresi (yıl)", placeholder: "10", hint: "Hakediş ve muhasebe kayıtları için yasal süre; avukatınıza danışın." },
];

async function fetchSettings(): Promise<Record<string, string>> {
  const res = await fetch("/api/settings");
  if (!res.ok) throw new Error("Ayarlar yüklenemedi");
  return res.json();
}

async function saveSetting(key: string, value: string) {
  const res = await fetch("/api/settings", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ key, value }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.error || "Ayar kaydedilemedi");
  }
}

export default function AyarlarPage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { data: settings, isLoading } = useQuery({ queryKey: ["settings"], queryFn: fetchSettings });
  const { register, handleSubmit, reset, formState } = useForm<KvkkForm>();

  useEffect(() => {
    if (!settings) return;
    reset(
      Object.fromEntries(FIELDS.map((f) => [f.name, settings[KVKK_SETTING_KEYS[f.name]] ?? ""])) as KvkkForm
    );
  }, [settings, reset]);

  const mutation = useMutation({
    mutationFn: async (data: KvkkForm) => {
      const changed = FIELDS.filter((f) => (data[f.name] ?? "").trim() !== (settings?.[KVKK_SETTING_KEYS[f.name]] ?? ""));
      for (const f of changed) await saveSetting(KVKK_SETTING_KEYS[f.name], (data[f.name] ?? "").trim());
      return changed.length;
    },
    onSuccess: (count) => {
      queryClient.invalidateQueries({ queryKey: ["settings"] });
      toast({ title: count ? "Firma bilgileri kaydedildi" : "Değişiklik yok" });
    },
    onError: (error: Error) => toast({ title: "Hata", description: error.message, variant: "destructive" }),
  });

  return (
    <div>
      <PageHeader title="Ayarlar" description="Firma bilgileri ve KVKK aydınlatma metni." />

      <Card className="max-w-2xl">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-muted-foreground" />
            Firma ve KVKK bilgileri
          </CardTitle>
          <CardDescription>
            Bu bilgiler giriş ekranındaki herkese açık KVKK aydınlatma metninde görünür. Firmanız kişisel verilerin veri
            sorumlusudur.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit((d) => mutation.mutate(d))} className="space-y-4">
            {FIELDS.map((f) => (
              <div key={f.name} className="space-y-2">
                <Label htmlFor={f.name}>{f.label}</Label>
                <Input
                  id={f.name}
                  placeholder={f.placeholder}
                  disabled={isLoading}
                  maxLength={f.name === "saklamaYil" ? 3 : 300}
                  inputMode={f.name === "saklamaYil" ? "numeric" : undefined}
                  {...register(f.name)}
                />
                {f.hint ? <p className="text-xs text-muted-foreground">{f.hint}</p> : null}
              </div>
            ))}
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Button type="submit" disabled={isLoading || mutation.isPending || !formState.isDirty}>
                {mutation.isPending ? "Kaydediliyor..." : "Kaydet"}
              </Button>
              <Button asChild variant="outline">
                <Link href="/kvkk" target="_blank">
                  <ExternalLink className="h-4 w-4" />
                  Aydınlatma metnini gör
                </Link>
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
