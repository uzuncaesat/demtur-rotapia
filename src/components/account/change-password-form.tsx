"use client";

import { useMutation } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { KeyRound } from "lucide-react";
import {
  changePasswordSchema,
  PASSWORD_HINT,
  type ChangePasswordFormData,
} from "@/lib/validations/password";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/components/ui/use-toast";

async function changePassword(data: ChangePasswordFormData) {
  const res = await fetch("/api/account/password", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.error || "Şifre değiştirilemedi");
  return body;
}

const FIELDS = [
  { name: "mevcutSifre", label: "Mevcut şifre", autoComplete: "current-password" },
  { name: "yeniSifre", label: "Yeni şifre", autoComplete: "new-password" },
  { name: "yeniSifreTekrar", label: "Yeni şifre (tekrar)", autoComplete: "new-password" },
] as const;

export function ChangePasswordForm() {
  const { toast } = useToast();
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<ChangePasswordFormData>({ resolver: zodResolver(changePasswordSchema) });

  const mutation = useMutation({
    mutationFn: changePassword,
    onSuccess: () => {
      reset({ mevcutSifre: "", yeniSifre: "", yeniSifreTekrar: "" });
      toast({ title: "Şifreniz değiştirildi", description: "Bir sonraki girişte yeni şifrenizi kullanın." });
    },
    onError: (error: Error) => {
      if (error.message === "Mevcut şifre yanlış") {
        setError("mevcutSifre", { message: error.message });
      }
      toast({ title: "Hata", description: error.message, variant: "destructive" });
    },
  });

  return (
    <Card className="max-w-lg">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <KeyRound className="h-4 w-4 text-muted-foreground" />
          Şifre değiştir
        </CardTitle>
        <CardDescription>
          Size verilen geçici şifreyi ilk girişte değiştirmeniz önerilir. {PASSWORD_HINT}.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit((d) => mutation.mutate(d))} className="space-y-4">
          {FIELDS.map((f) => (
            <div key={f.name} className="space-y-2">
              <Label htmlFor={f.name}>{f.label}</Label>
              <Input id={f.name} type="password" autoComplete={f.autoComplete} {...register(f.name)} />
              {errors[f.name] && (
                <p className="text-xs text-destructive">{errors[f.name]?.message}</p>
              )}
            </div>
          ))}
          <Button type="submit" disabled={mutation.isPending}>
            {mutation.isPending ? "Kaydediliyor..." : "Şifreyi değiştir"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
