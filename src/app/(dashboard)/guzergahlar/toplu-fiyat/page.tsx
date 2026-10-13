"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Percent } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { BackButton } from "@/components/layout/back-button";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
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
import { cn, formatCurrency } from "@/lib/utils";

type Hedef = "tedarikci" | "fabrika" | "ikisi";
type Tip = "yuzde" | "tutar";

interface Project {
  id: string;
  ad: string;
}
interface PreviewRow {
  routeId: string;
  proje: string;
  ad: string;
  eskiBirim: number;
  yeniBirim: number;
  eskiFabrika: number | null;
  yeniFabrika: number | null;
}
interface PreviewResult {
  rows: PreviewRow[];
  degisen: number;
  acikAylar: { yil: number; ay: number; puantaj: number }[];
}

const monthNames = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];

async function fetchProjects(): Promise<Project[]> {
  const res = await fetch("/api/projects");
  if (!res.ok) throw new Error("Projeler yüklenemedi");
  return res.json();
}

async function postBulk(payload: Record<string, unknown>) {
  const res = await fetch("/api/routes/bulk-price", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.error || "İşlem başarısız");
  return body;
}

function Change({ eski, yeni }: { eski: number | null; yeni: number | null }) {
  if (eski == null) return <span className="text-muted-foreground">—</span>;
  const changed = yeni !== eski;
  return (
    <span className="tabular-nums">
      <span className={cn(changed && "text-muted-foreground line-through")}>{formatCurrency(eski)}</span>
      {changed && yeni != null ? <span className="ml-2 font-medium text-foreground">{formatCurrency(yeni)}</span> : null}
    </span>
  );
}

export default function TopluFiyatPage() {
  const router = useRouter();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { data: projects } = useQuery({ queryKey: ["projects", "aktif"], queryFn: fetchProjects });

  const [secili, setSecili] = useState<string[] | null>(null); // null = hepsi
  const [hedef, setHedef] = useState<Hedef>("ikisi");
  const [tip, setTip] = useState<Tip>("yuzde");
  const [deger, setDeger] = useState("");
  const [yuvarlama, setYuvarlama] = useState("5");
  const [preview, setPreview] = useState<PreviewResult | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const projectIds = secili ?? projects?.map((p) => p.id) ?? [];
  const sayi = Number(deger.replace(",", "."));
  const payload = { projectIds, hedef, tip, deger: sayi, yuvarlama: Number(yuvarlama) };
  const resetPreview = () => setPreview(null);

  const previewMutation = useMutation({
    mutationFn: () => postBulk({ ...payload, onizleme: true }) as Promise<PreviewResult>,
    onSuccess: setPreview,
    onError: (e: Error) => toast({ title: "Önizleme alınamadı", description: e.message, variant: "destructive" }),
  });

  const applyMutation = useMutation({
    mutationFn: () => postBulk({ ...payload, onizleme: false }) as Promise<{ guncellenen: number; syncedEntries: number }>,
    onSuccess: (r) => {
      queryClient.invalidateQueries({ queryKey: ["routes"] });
      queryClient.invalidateQueries({ queryKey: ["timesheets"] });
      toast({
        title: `${r.guncellenen} güzergahın fiyatı güncellendi`,
        description: r.syncedEntries ? `Açık puantajlarda ${r.syncedEntries} sefer girişi yeni fiyata çekildi.` : undefined,
      });
      router.push("/guzergahlar");
    },
    onError: (e: Error) => toast({ title: "Güncellenemedi", description: e.message, variant: "destructive" }),
  });

  const toggleProject = (id: string, checked: boolean) => {
    const base = secili ?? projects?.map((p) => p.id) ?? [];
    setSecili(checked ? Array.from(new Set([...base, id])) : base.filter((x) => x !== id));
    resetPreview();
  };

  const formHazir = projectIds.length > 0 && Number.isFinite(sayi) && sayi !== 0;
  const degisimMetni = tip === "yuzde" ? `%${deger}` : `${deger} ₺`;

  return (
    <div>
      <div className="mb-2">
        <BackButton fallbackHref="/guzergahlar" />
      </div>
      <PageHeader
        title="Toplu Fiyat Güncelleme"
        description="Mazot zammı gibi durumlarda seçili projelerdeki tüm güzergah fiyatlarını tek seferde güncelleyin."
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[360px_minmax(0,1fr)]">
        <Card className="h-fit">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Percent className="h-4 w-4 text-muted-foreground" /> Değişim
            </CardTitle>
            <CardDescription>Önce önizleyin; hiçbir şey önizlemede kaydedilmez.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label>Hangi fiyat</Label>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { v: "tedarikci", l: "Tedarikçi" },
                    { v: "fabrika", l: "Fabrika" },
                    { v: "ikisi", l: "İkisi" },
                  ] as const
                ).map((o) => (
                  <Button
                    key={o.v}
                    type="button"
                    size="sm"
                    variant={hedef === o.v ? "default" : "outline"}
                    onClick={() => {
                      setHedef(o.v);
                      resetPreview();
                    }}
                  >
                    {o.l}
                  </Button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label>Tür</Label>
                <Select
                  value={tip}
                  onValueChange={(v) => {
                    if (!v) return;
                    setTip(v as Tip);
                    resetPreview();
                  }}
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="yuzde">Yüzde (%)</SelectItem>
                    <SelectItem value="tutar">Tutar (₺)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="deger">{tip === "yuzde" ? "Yüzde" : "Tutar"}</Label>
                <Input
                  id="deger"
                  inputMode="decimal"
                  placeholder={tip === "yuzde" ? "8 (indirim: -5)" : "75"}
                  value={deger}
                  onChange={(e) => {
                    setDeger(e.target.value);
                    resetPreview();
                  }}
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label>Yuvarlama</Label>
              <Select
                value={yuvarlama}
                onValueChange={(v) => {
                  if (!v) return;
                  setYuvarlama(v);
                  resetPreview();
                }}
              >
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="0">Yok (kuruşa)</SelectItem>
                  <SelectItem value="1">En yakın 1 ₺</SelectItem>
                  <SelectItem value="5">En yakın 5 ₺</SelectItem>
                  <SelectItem value="10">En yakın 10 ₺</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Projeler (aktif)</Label>
              <div className="max-h-56 space-y-1.5 overflow-y-auto rounded-md border border-border p-3">
                {projects?.map((p) => (
                  <div key={p.id} className="flex items-center gap-2">
                    <Checkbox
                      id={`p-${p.id}`}
                      checked={projectIds.includes(p.id)}
                      onCheckedChange={(c) => toggleProject(p.id, c === true)}
                    />
                    <Label htmlFor={`p-${p.id}`} className="cursor-pointer text-sm font-normal">{p.ad}</Label>
                  </div>
                ))}
              </div>
            </div>

            <Button className="w-full" disabled={!formHazir || previewMutation.isPending} onClick={() => previewMutation.mutate()}>
              {previewMutation.isPending ? "Hesaplanıyor..." : "Önizle"}
            </Button>
          </CardContent>
        </Card>

        <div className="min-w-0 space-y-4">
          {preview ? (
            <>
              {preview.acikAylar.length > 0 ? (
                <Card className="border-amber-500/40">
                  <CardContent className="flex items-start gap-3 p-4 text-sm">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
                    <p>
                      Yeni fiyat, kapatılmamış şu aylardaki puantajlara da uygulanacak:{" "}
                      <span className="font-medium">
                        {preview.acikAylar.map((a) => `${monthNames[a.ay - 1]} ${a.yil}`).join(", ")}
                      </span>
                      . Zam yalnızca bu aydan itibaren geçerliyse, önce geçmiş ayları Puantaj sayfasından{" "}
                      <span className="font-medium">&quot;Ayı kapat&quot;</span> ile kapatın.
                    </p>
                  </CardContent>
                </Card>
              ) : null}

              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-muted-foreground">
                  {preview.rows.length} güzergahtan <span className="font-medium text-foreground">{preview.degisen}</span> tanesinin
                  fiyatı değişecek.
                </p>
                <Button disabled={preview.degisen === 0 || applyMutation.isPending} onClick={() => setConfirmOpen(true)}>
                  {applyMutation.isPending ? "Güncelleniyor..." : "Fiyatları güncelle"}
                </Button>
              </div>

              <div className="max-h-[560px] overflow-auto glass rounded-[22px]">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Proje</TableHead>
                      <TableHead>Güzergah</TableHead>
                      <TableHead className="text-right">Tedarikçi fiyatı</TableHead>
                      <TableHead className="text-right">Fabrika fiyatı</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {preview.rows.map((r) => (
                      <TableRow key={r.routeId}>
                        <TableCell className="text-muted-foreground">{r.proje}</TableCell>
                        <TableCell className="font-medium">{r.ad}</TableCell>
                        <TableCell className="text-right"><Change eski={r.eskiBirim} yeni={r.yeniBirim} /></TableCell>
                        <TableCell className="text-right"><Change eski={r.eskiFabrika} yeni={r.yeniFabrika} /></TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </>
          ) : (
            <Card>
              <CardContent className="p-8 text-center text-sm text-muted-foreground">
                Değişimi girip <span className="font-medium text-foreground">Önizle</span>&apos;ye basın; her güzergahın eski ve
                yeni fiyatı burada görünür.
              </CardContent>
            </Card>
          )}
        </div>
      </div>

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{preview?.degisen} güzergahın fiyatı güncellensin mi?</AlertDialogTitle>
            <AlertDialogDescription>
              {hedef === "ikisi" ? "Tedarikçi ve fabrika" : hedef === "tedarikci" ? "Tedarikçi" : "Fabrika"} fiyatlarına {degisimMetni}{" "}
              uygulanacak.
              {preview?.acikAylar.length
                ? ` Kapatılmamış ${preview.acikAylar.length} aydaki puantajlar da yeni fiyattan hesaplanacak.`
                : ""}{" "}
              Kapatılmış aylar değişmez. Her değişiklik işlem geçmişine yazılır.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Vazgeç</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                setConfirmOpen(false);
                applyMutation.mutate();
              }}
            >
              Güncelle
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
