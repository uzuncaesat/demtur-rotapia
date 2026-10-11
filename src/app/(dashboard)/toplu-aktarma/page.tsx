"use client";

import { useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Building2, Car, Download, FileSpreadsheet, Route, Upload, Users } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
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
import { cn } from "@/lib/utils";

type Tip = "tedarikci" | "sofor" | "arac" | "guzergah";

const TIPLER: { value: Tip; label: string; tekil: string; icon: LucideIcon; queryKeys: string[] }[] = [
  { value: "tedarikci", label: "Tedarikçiler", tekil: "tedarikçi", icon: Building2, queryKeys: ["suppliers"] },
  { value: "sofor", label: "Şoförler", tekil: "şoför", icon: Users, queryKeys: ["drivers"] },
  { value: "arac", label: "Araçlar", tekil: "araç", icon: Car, queryKeys: ["vehicles", "drivers", "suppliers"] },
  { value: "guzergah", label: "Güzergahlar", tekil: "güzergah", icon: Route, queryKeys: ["routes", "projects"] },
];

interface PreviewRow {
  satir: number;
  durum: "yeni" | "atla" | "hata";
  ozet: string;
  mesajlar: string[];
}
interface PreviewResult {
  counts: { yeni: number; atla: number; hata: number };
  rows: PreviewRow[];
}

async function sendFile(tip: Tip, file: File, onay: boolean) {
  const form = new FormData();
  form.append("dosya", file);
  const res = await fetch(`/api/import/${tip}${onay ? "?onay=1" : ""}`, { method: "POST", body: form });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.error || "İşlem başarısız");
  return body;
}

const DURUM: Record<PreviewRow["durum"], { label: string; variant: "success" | "default" | "destructive" }> = {
  yeni: { label: "Eklenecek", variant: "success" },
  atla: { label: "Atlanacak", variant: "default" },
  hata: { label: "Hatalı", variant: "destructive" },
};
const DURUM_SIRA: Record<PreviewRow["durum"], number> = { hata: 0, yeni: 1, atla: 2 };

export default function TopluAktarmaPage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const fileInput = useRef<HTMLInputElement>(null);
  const [tip, setTip] = useState<Tip>("tedarikci");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<PreviewResult | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const tanim = TIPLER.find((t) => t.value === tip)!;

  const reset = () => {
    setFile(null);
    setPreview(null);
    if (fileInput.current) fileInput.current.value = "";
  };

  const previewMutation = useMutation({
    mutationFn: (f: File) => sendFile(tip, f, false) as Promise<PreviewResult>,
    onSuccess: (data) => setPreview(data),
    onError: (error: Error) => {
      setPreview(null);
      toast({ title: "Dosya kontrol edilemedi", description: error.message, variant: "destructive" });
    },
  });

  const importMutation = useMutation({
    mutationFn: (f: File) => sendFile(tip, f, true) as Promise<{ olusturulan: number; yeniSofor: number }>,
    onSuccess: (data) => {
      tanim.queryKeys.forEach((key) => queryClient.invalidateQueries({ queryKey: [key] }));
      toast({
        title: `${data.olusturulan} ${tanim.tekil} aktarıldı`,
        description: data.yeniSofor ? `${data.yeniSofor} yeni şoför de eklendi.` : undefined,
      });
      reset();
    },
    onError: (error: Error) => {
      toast({ title: "Aktarma başarısız", description: error.message, variant: "destructive" });
    },
  });

  const rows = preview ? [...preview.rows].sort((a, b) => DURUM_SIRA[a.durum] - DURUM_SIRA[b.durum] || a.satir - b.satir) : [];

  return (
    <div>
      <PageHeader
        title="Toplu Aktarma"
        description="Mevcut Excel listelerinizi şablona yapıştırıp tek seferde sisteme aktarın."
      />

      <div className="mb-6 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {TIPLER.map((t) => {
          const Icon = t.icon;
          return (
            <Button
              key={t.value}
              type="button"
              variant={tip === t.value ? "default" : "outline"}
              className="justify-start"
              onClick={() => {
                setTip(t.value);
                reset();
              }}
            >
              <Icon className="h-4 w-4 shrink-0" />
              {t.label}
            </Button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <span className="flex h-6 w-6 items-center justify-center rounded-md border border-border text-xs">1</span>
              Şablonu indirin
            </CardTitle>
            <CardDescription>
              {tanim.label} şablonunda sütunlar hazırdır; &quot;Nasıl doldurulur&quot; sayfasında her sütunun açıklaması ve
              örneği var. Mevcut listenizi &quot;Veri&quot; sayfasına yapıştırın.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <Button asChild variant="outline">
              <a href={`/api/import/${tip}`} download>
                <Download className="h-4 w-4" />
                {tanim.label} şablonu (.xlsx)
              </a>
            </Button>
            <p className="text-xs text-muted-foreground">
              Önerilen sıra: Tedarikçiler → Şoförler → Araçlar → Güzergahlar. Araçlar tedarikçiye, güzergahlar projeye
              adıyla bağlanır; önce onlar sistemde olmalı.
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <span className="flex h-6 w-6 items-center justify-center rounded-md border border-border text-xs">2</span>
              Dosyayı yükleyip kontrol edin
            </CardTitle>
            <CardDescription>
              Önce kontrol edilir; hiçbir şey kaydedilmez. Sistemde zaten olan kayıtlar atlanır, değiştirilmez.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <input
              ref={fileInput}
              type="file"
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              className="block w-full text-sm text-muted-foreground file:mr-3 file:rounded-full file:border-0 file:bg-white/10 file:px-4 file:py-2 file:text-sm file:font-medium file:text-foreground hover:file:bg-white/15"
              onChange={(e) => {
                setFile(e.target.files?.[0] ?? null);
                setPreview(null);
              }}
            />
            <Button onClick={() => file && previewMutation.mutate(file)} disabled={!file || previewMutation.isPending}>
              <FileSpreadsheet className="h-4 w-4" />
              {previewMutation.isPending ? "Kontrol ediliyor..." : "Kontrol et"}
            </Button>
          </CardContent>
        </Card>
      </div>

      {preview && (
        <Card className="mt-6">
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 space-y-0">
            <div className="space-y-1.5">
              <CardTitle className="flex items-center gap-2">
                <span className="flex h-6 w-6 items-center justify-center rounded-md border border-border text-xs">3</span>
                Kontrol sonucu
              </CardTitle>
              <div className="flex flex-wrap gap-2 text-sm">
                <Badge variant="success">{preview.counts.yeni} eklenecek</Badge>
                <Badge variant="default">{preview.counts.atla} zaten var</Badge>
                <Badge variant={preview.counts.hata ? "destructive" : "default"}>{preview.counts.hata} hatalı</Badge>
              </div>
            </div>
            <Button onClick={() => setConfirmOpen(true)} disabled={preview.counts.yeni === 0 || importMutation.isPending}>
              <Upload className="h-4 w-4" />
              {importMutation.isPending ? "Aktarılıyor..." : `${preview.counts.yeni} ${tanim.tekil} aktar`}
            </Button>
          </CardHeader>
          <CardContent>
            {preview.counts.hata > 0 && (
              <p className="mb-3 text-sm text-muted-foreground">
                Hatalı satırlar aktarılmaz. Dilerseniz Excel&apos;de düzeltip dosyayı yeniden yükleyin; ya da şimdi geçerli
                satırları aktarıp hatalıları sonra ayrı bir dosyayla ekleyin.
              </p>
            )}
            {rows.length === 0 ? (
              <p className="text-sm text-muted-foreground">Dosyada veri satırı bulunamadı.</p>
            ) : (
              <div className="max-h-[480px] overflow-auto rounded-md border border-border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-[70px]">Satır</TableHead>
                      <TableHead className="w-[110px]">Durum</TableHead>
                      <TableHead>Kayıt</TableHead>
                      <TableHead>Açıklama</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.map((row) => (
                      <TableRow key={row.satir} className={cn(row.durum === "hata" && "bg-red-500/5")}>
                        <TableCell className="tabular-nums text-muted-foreground">{row.satir}</TableCell>
                        <TableCell>
                          <Badge variant={DURUM[row.durum].variant}>{DURUM[row.durum].label}</Badge>
                        </TableCell>
                        <TableCell className="font-medium">{row.ozet}</TableCell>
                        <TableCell className={cn("text-sm", row.durum === "hata" ? "text-red-300" : "text-muted-foreground")}>
                          {row.mesajlar.join(" · ") || "—"}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {preview?.counts.yeni} {tanim.tekil} aktarılsın mı?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Geçerli satırlar tek seferde eklenir.
              {preview?.counts.atla ? ` ${preview.counts.atla} mevcut kayıt değiştirilmeden atlanır.` : ""}
              {preview?.counts.hata ? ` ${preview.counts.hata} hatalı satır aktarılmaz.` : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Vazgeç</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                setConfirmOpen(false);
                if (file) importMutation.mutate(file);
              }}
            >
              Aktar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
