"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, Download, Factory, MessageSquareWarning } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/use-toast";
import { formatCurrency, formatDate } from "@/lib/utils";
import type { FactoryMonthSummary } from "@/lib/factory-portal";

interface ProjectMonth {
  id: string;
  ad: string;
  ozet: FactoryMonthSummary;
  onay: { durum: "ONAY" | "ITIRAZ"; not: string | null; userName: string; updatedAt: string } | null;
}

const monthNames = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];

async function fetchPortal(yil: number, ay: number): Promise<{ projects: ProjectMonth[] }> {
  const res = await fetch(`/api/factory-portal?yil=${yil}&ay=${ay}`);
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.error || "Veriler yüklenemedi");
  return body;
}

function StatusBadge({ onay }: { onay: ProjectMonth["onay"] }) {
  if (!onay) return <Badge variant="default">Onay bekliyor</Badge>;
  return onay.durum === "ONAY" ? (
    <Badge variant="success">Onaylandı</Badge>
  ) : (
    <Badge variant="warning">İtiraz edildi</Badge>
  );
}

function ProjectCard({
  p,
  yil,
  ay,
  onApprove,
  onObject,
  busy,
}: {
  p: ProjectMonth;
  yil: number;
  ay: number;
  onApprove: () => void;
  onObject: () => void;
  busy: boolean;
}) {
  const o = p.ozet;
  const hasData = o.rows.length > 0 || o.ekIsler.length > 0;
  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 space-y-0">
        <div className="space-y-1.5">
          <CardTitle className="flex items-center gap-2 text-lg">
            {p.ad} <StatusBadge onay={p.onay} />
          </CardTitle>
          {p.onay ? (
            <p className="text-xs text-muted-foreground">
              {p.onay.durum === "ONAY" ? "Onaylayan" : "İtiraz eden"}: {p.onay.userName} · {formatDate(p.onay.updatedAt)}
              {p.onay.not ? ` · "${p.onay.not}"` : ""}
            </p>
          ) : null}
        </div>
        {hasData ? (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" asChild>
              <a href={`/api/reports/supplier?reportType=factory&projectIds=${p.id}&yil=${yil}&ay=${ay}`}>
                <Download className="h-4 w-4" /> PDF
              </a>
            </Button>
            <Button variant="outline" size="sm" onClick={onObject} disabled={busy}>
              <MessageSquareWarning className="h-4 w-4" /> İtiraz et
            </Button>
            <Button size="sm" onClick={onApprove} disabled={busy || p.onay?.durum === "ONAY"}>
              <CheckCircle2 className="h-4 w-4" /> {p.onay?.durum === "ONAY" ? "Onaylandı" : "Onaylıyorum"}
            </Button>
          </div>
        ) : null}
      </CardHeader>
      <CardContent className="space-y-4">
        {!hasData ? (
          <p className="text-sm text-muted-foreground">Bu ay için sefer kaydı yok.</p>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                { l: "Sefer", v: o.sefer.toLocaleString("tr-TR") },
                { l: "Toplam (KDV hariç)", v: formatCurrency(o.toplam) },
                { l: "KDV", v: formatCurrency(o.kdv) },
                { l: "Fatura tutarı", v: formatCurrency(o.fatura) },
              ].map((s) => (
                <div key={s.l} className="rounded-xl border border-border p-3">
                  <p className="text-xs text-muted-foreground">{s.l}</p>
                  <p className="mt-1 text-lg font-semibold tabular-nums">{s.v}</p>
                </div>
              ))}
            </div>

            {o.eksikFiyat > 0 ? (
              <p className="flex items-center gap-2 text-xs text-amber-400">
                <AlertTriangle className="h-3.5 w-3.5" /> {o.eksikFiyat} kalemin fiyatı henüz tanımlanmadı; tutara dahil değil.
              </p>
            ) : null}

            {o.rows.length > 0 ? (
              <div className="overflow-x-auto rounded-xl border border-border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Plaka</TableHead>
                      <TableHead>Güzergah</TableHead>
                      <TableHead className="text-right">Sefer</TableHead>
                      <TableHead className="text-right">Birim fiyat</TableHead>
                      <TableHead className="text-right">Toplam</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {o.rows.map((r, i) => (
                      <TableRow key={i}>
                        <TableCell className="font-medium">{r.plaka}</TableCell>
                        <TableCell className="text-muted-foreground">{r.guzergah}</TableCell>
                        <TableCell className="text-right tabular-nums">{r.sefer}</TableCell>
                        <TableCell className="text-right tabular-nums">{r.birimFiyat == null ? "—" : formatCurrency(r.birimFiyat)}</TableCell>
                        <TableCell className="text-right tabular-nums">{formatCurrency(r.toplam)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            ) : null}

            {o.ekIsler.length > 0 ? (
              <div className="space-y-2">
                <p className="text-sm font-medium">Ek işler</p>
                <div className="overflow-x-auto rounded-xl border border-border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Tarih</TableHead>
                        <TableHead>Plaka</TableHead>
                        <TableHead>Açıklama</TableHead>
                        <TableHead className="text-right">Tutar</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {o.ekIsler.map((e, i) => (
                        <TableRow key={i}>
                          <TableCell>{formatDate(e.tarih)}</TableCell>
                          <TableCell>{e.plaka}</TableCell>
                          <TableCell className="text-muted-foreground">{e.aciklama}</TableCell>
                          <TableCell className="text-right tabular-nums">{e.tutar == null ? "—" : formatCurrency(e.tutar)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </div>
            ) : null}
          </>
        )}
      </CardContent>
    </Card>
  );
}

export default function FabrikaPortalPage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const now = new Date();
  const [donem, setDonem] = useState(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`);
  const [yil, ay] = donem.split("-").map(Number);
  const [itiraz, setItiraz] = useState<ProjectMonth | null>(null);
  const [itirazNot, setItirazNot] = useState("");

  const { data, isLoading, error } = useQuery({ queryKey: ["factory-portal", donem], queryFn: () => fetchPortal(yil, ay) });

  const mutation = useMutation({
    mutationFn: async (input: { projectId: string; durum: "ONAY" | "ITIRAZ"; not?: string }) => {
      const res = await fetch("/api/factory-portal/approval", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...input, yil, ay }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.error || "Kaydedilemedi");
      return input.durum;
    },
    onSuccess: (durum) => {
      queryClient.invalidateQueries({ queryKey: ["factory-portal"] });
      setItiraz(null);
      setItirazNot("");
      toast({
        title: durum === "ONAY" ? "Puantaj onaylandı" : "İtirazınız iletildi",
        description: durum === "ONAY" ? undefined : "Servis firması bilgilendirildi.",
      });
    },
    onError: (e: Error) => toast({ title: "Hata", description: e.message, variant: "destructive" }),
  });

  return (
    <div>
      <PageHeader
        title="Aylık puantaj"
        description="Servis seferlerinizi, tutarları ve faturayı kontrol edin; ayı onaylayın ya da itirazınızı iletin."
      />

      <div className="mb-6 flex items-end gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="donem" className="text-xs">Dönem</Label>
          <Input id="donem" type="month" value={donem} onChange={(e) => e.target.value && setDonem(e.target.value)} className="w-44" />
        </div>
        <p className="pb-2 text-sm text-muted-foreground">{monthNames[ay - 1]} {yil}</p>
      </div>

      {error ? (
        <Card><CardContent className="p-6 text-sm text-destructive">{(error as Error).message}</CardContent></Card>
      ) : isLoading ? (
        <div className="space-y-4">
          <Skeleton className="h-48 w-full rounded-[22px]" />
          <Skeleton className="h-48 w-full rounded-[22px]" />
        </div>
      ) : (data?.projects.length ?? 0) === 0 ? (
        <EmptyState
          icon={Factory}
          title="Hesabınıza bağlı proje yok"
          description="Servis firmanızdan hesabınızı projelerinize bağlamasını isteyin."
        />
      ) : (
        <div className="space-y-6">
          {data!.projects.map((p) => (
            <ProjectCard
              key={p.id}
              p={p}
              yil={yil}
              ay={ay}
              busy={mutation.isPending}
              onApprove={() => mutation.mutate({ projectId: p.id, durum: "ONAY" })}
              onObject={() => {
                setItiraz(p);
                setItirazNot(p.onay?.durum === "ITIRAZ" ? p.onay.not ?? "" : "");
              }}
            />
          ))}
        </div>
      )}

      <Dialog open={itiraz !== null} onOpenChange={(o) => !o && setItiraz(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>İtiraz: {itiraz?.ad}</DialogTitle>
            <DialogDescription>
              {monthNames[ay - 1]} {yil} puantajında neye itiraz ettiğinizi yazın (ör. tarih, plaka, sefer sayısı).
            </DialogDescription>
          </DialogHeader>
          <Textarea
            value={itirazNot}
            onChange={(e) => setItirazNot(e.target.value)}
            rows={4}
            maxLength={1000}
            placeholder="12 Ekim'de 41 ABC 123 aracı akşam seferine gelmedi; 2 değil 1 sefer olmalı."
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setItiraz(null)}>Vazgeç</Button>
            <Button
              disabled={itirazNot.trim().length < 3 || mutation.isPending}
              onClick={() => itiraz && mutation.mutate({ projectId: itiraz.id, durum: "ITIRAZ", not: itirazNot.trim() })}
            >
              İtirazı gönder
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
