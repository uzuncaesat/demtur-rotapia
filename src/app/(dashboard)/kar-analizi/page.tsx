"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { AlertTriangle, FileSpreadsheet, TrendingUp, Wallet } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { TableSkeleton } from "@/components/ui/table-skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn, formatCurrency } from "@/lib/utils";
import type { MarginProjectRow, MarginReport, MarginVehicleRow } from "@/lib/margin";

const monthNames = [
  "Ocak",
  "Şubat",
  "Mart",
  "Nisan",
  "Mayıs",
  "Haziran",
  "Temmuz",
  "Ağustos",
  "Eylül",
  "Ekim",
  "Kasım",
  "Aralık",
];

async function fetchMargin(yil: number | null, ay: number | null): Promise<MarginReport & { yil: number; ay: number }> {
  // Dönem seçilmemişse sunucu verisi olan en son ayı döner
  const res = await fetch(yil && ay ? `/api/reports/margin?yil=${yil}&ay=${ay}` : "/api/reports/margin");
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.error || "Kâr raporu yüklenemedi");
  return body;
}

function formatPercent(value: number | null): string {
  if (value == null) return "—";
  return `%${value.toLocaleString("tr-TR", { maximumFractionDigits: 1 })}`;
}

function karClass(value: number) {
  return value < 0 ? "text-destructive" : value > 0 ? "text-emerald-600 dark:text-emerald-400" : "";
}

function StatCard({
  label,
  value,
  hint,
  className,
  loading,
}: {
  label: string;
  value: string;
  hint?: string;
  className?: string;
  loading?: boolean;
}) {
  return (
    <Card>
      <CardContent className="p-5">
        <p className="text-xs font-medium text-muted-foreground">{label}</p>
        {loading ? (
          <Skeleton className="mt-2 h-7 w-28" />
        ) : (
          <p className={cn("mt-1 text-2xl font-semibold tabular-nums", className)}>{value}</p>
        )}
        {hint ? <p className="mt-1 text-xs text-muted-foreground">{hint}</p> : null}
      </CardContent>
    </Card>
  );
}

function MissingBadge({ count }: { count: number }) {
  if (count === 0) return null;
  return (
    <Badge variant="warning" className="ml-2">
      {count} eksik fiyat
    </Badge>
  );
}

function ProjectTable({ rows }: { rows: MarginProjectRow[] }) {
  return (
    <div className="overflow-x-auto glass rounded-[22px]">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Proje</TableHead>
            <TableHead className="text-right">Sefer</TableHead>
            <TableHead className="text-right">Gelir</TableHead>
            <TableHead className="text-right">Tedarikçi gideri</TableHead>
            <TableHead className="text-right">Kâr</TableHead>
            <TableHead className="text-right">Marj</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r) => (
            <TableRow key={r.projectId}>
              <TableCell className="font-medium">
                {r.projectAd}
                <MissingBadge count={r.eksikFabrikaFiyati} />
              </TableCell>
              <TableCell className="text-right tabular-nums">{r.sefer}</TableCell>
              <TableCell className="text-right tabular-nums">{formatCurrency(r.gelir)}</TableCell>
              <TableCell className="text-right tabular-nums">{formatCurrency(r.tedarikciGideri)}</TableCell>
              <TableCell className={cn("text-right font-medium tabular-nums", karClass(r.kar))}>
                {formatCurrency(r.kar)}
              </TableCell>
              <TableCell className="text-right tabular-nums">{formatPercent(r.marj)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

function VehicleTable({ rows }: { rows: MarginVehicleRow[] }) {
  return (
    <div className="overflow-x-auto glass rounded-[22px]">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Araç</TableHead>
            <TableHead>Tedarikçi</TableHead>
            <TableHead className="text-right">Sefer</TableHead>
            <TableHead className="text-right">Gelir</TableHead>
            <TableHead className="text-right">Tedarikçi gideri</TableHead>
            <TableHead className="text-right">Yakıt</TableHead>
            <TableHead className="text-right">Masraf</TableHead>
            <TableHead className="text-right">Sabit gider</TableHead>
            <TableHead className="text-right">Kâr</TableHead>
            <TableHead className="text-right">Marj</TableHead>
            <TableHead className="text-right">Taşerona göre</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r) => (
            <TableRow key={r.vehicleId}>
              <TableCell className="font-medium">
                {r.plaka}
                <MissingBadge count={r.eksikFabrikaFiyati} />
              </TableCell>
              <TableCell className="text-muted-foreground">
                {r.ownership === "OWNED" ? (
                  <Badge variant="primary">Özmal</Badge>
                ) : (
                  <>
                    {r.supplierAd ?? "—"}
                    {r.kendiAraci ? <Badge variant="primary" className="ml-2">Kendi aracı</Badge> : null}
                  </>
                )}
              </TableCell>
              <TableCell className="text-right tabular-nums">{r.sefer}</TableCell>
              <TableCell className="text-right tabular-nums">{formatCurrency(r.gelir)}</TableCell>
              <TableCell className="text-right tabular-nums">{formatCurrency(r.tedarikciGideri)}</TableCell>
              <TableCell className="text-right tabular-nums">{r.yakit ? formatCurrency(r.yakit) : "—"}</TableCell>
              <TableCell className="text-right tabular-nums">{r.masraf ? formatCurrency(r.masraf) : "—"}</TableCell>
              <TableCell className="text-right tabular-nums">{r.sabit ? formatCurrency(r.sabit) : "—"}</TableCell>
              <TableCell className={cn("text-right font-medium tabular-nums", karClass(r.kar))}>
                {formatCurrency(r.kar)}
              </TableCell>
              <TableCell className="text-right tabular-nums">{formatPercent(r.marj)}</TableCell>
              <TableCell className="text-right tabular-nums">
                {r.taseronFarki == null ? (
                  "—"
                ) : (
                  <span
                    className={karClass(r.taseronFarki)}
                    title={"Taşeron fiyatıyla: " + formatCurrency(r.icFiyat) + " · Gerçek maliyet: " + formatCurrency(r.yakit + r.masraf + r.sabit)}
                  >
                    {r.taseronFarki >= 0 ? "+" : ""}
                    {formatCurrency(r.taseronFarki)}
                  </span>
                )}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

export default function MarginPage() {
  const now = new Date();
  const currentYear = now.getFullYear();
  const [selectedYil, setYil] = useState<number | null>(null);
  const [selectedAy, setAy] = useState<number | null>(null);

  const { data, isLoading, error } = useQuery({
    queryKey: ["margin-report", selectedYil, selectedAy],
    queryFn: () => fetchMargin(selectedYil, selectedAy),
    placeholderData: (prev) => prev,
  });

  // Seçili dönem: kullanıcı seçtiyse o, yoksa sunucunun döndürdüğü (verisi olan son ay)
  const yil = selectedYil ?? data?.yil ?? currentYear;
  const ay = selectedAy ?? data?.ay ?? now.getMonth() + 1;

  const totals = data?.totals;
  const ozmalGider = totals ? totals.yakit + totals.masraf + totals.sabit : 0;
  const kendiAraclar = (data?.vehicles ?? []).filter((v) => v.kendiAraci && v.sefer > 0);
  const eksikMaliyet = kendiAraclar.filter((v) => v.yakit + v.masraf + v.sabit === 0).length;
  const hasData = (data?.vehicles.length ?? 0) > 0;

  return (
    <div>
      <PageHeader
        title="Kâr Analizi"
        description="Fabrika geliri ile tedarikçi ve özmal araç giderlerinin aylık karşılaştırması (KDV hariç)."
        action={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" asChild>
              <Link href="/kar-analizi/sabit-giderler">
                <Wallet className="w-4 h-4 mr-2" />
                Sabit giderler
              </Link>
            </Button>
            {hasData ? (
              <Button variant="outline" asChild>
                <a href={`/api/reports/margin?yil=${yil}&ay=${ay}&format=xlsx`}>
                  <FileSpreadsheet className="w-4 h-4 mr-2" />
                  Excel indir
                </a>
              </Button>
            ) : null}
          </div>
        }
      />

      <div className="mb-6 grid max-w-md grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label className="text-xs font-medium">Yıl</Label>
          <Select value={yil.toString()} onValueChange={(v) => { setYil(parseInt(v)); setAy(ay); }}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {[currentYear - 1, currentYear, currentYear + 1].map((year) => (
                <SelectItem key={year} value={year.toString()}>
                  {year}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs font-medium">Ay</Label>
          <Select value={ay.toString()} onValueChange={(v) => { setAy(parseInt(v)); setYil(yil); }}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {monthNames.map((month, idx) => (
                <SelectItem key={idx + 1} value={(idx + 1).toString()}>
                  {month}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {error ? (
        <Card>
          <CardContent className="p-6 text-sm text-destructive">{(error as Error).message}</CardContent>
        </Card>
      ) : (
        <>
          <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-5">
            <StatCard label="Fabrika geliri" value={formatCurrency(totals?.gelir ?? 0)} loading={isLoading} />
            <StatCard
              label="Tedarikçi gideri"
              value={formatCurrency(totals?.tedarikciGideri ?? 0)}
              loading={isLoading}
            />
            <StatCard
              label="Kendi araç giderleri"
              value={formatCurrency(ozmalGider)}
              hint="Yakıt + masraf + sabit gider (girildiği gibi)"
              loading={isLoading}
            />
            <StatCard
              label="Net kâr"
              value={formatCurrency(totals?.kar ?? 0)}
              className={karClass(totals?.kar ?? 0)}
              loading={isLoading}
            />
            <StatCard label="Marj" value={formatPercent(totals?.marj ?? null)} loading={isLoading} />
          </div>

          {totals && totals.eksikFabrikaFiyati > 0 ? (
            <Card className="mb-6 border-amber-500/40">
              <CardContent className="flex items-start gap-3 p-4 text-sm">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
                <p>
                  <span className="font-medium">{totals.eksikFabrikaFiyati}</span> sefer/ek işte fabrika
                  fiyatı tanımlı değil. Bu kalemlerde gelir, tedarikçi fiyatına eşit kabul edildi (kâr 0).
                  Doğru sonuç için ilgili güzergahlara fabrika fiyatı girin.
                </p>
              </CardContent>
            </Card>
          ) : null}

          {!isLoading && eksikMaliyet > 0 ? (
            <Card className="mb-6 border-amber-500/40">
              <CardContent className="flex items-start gap-3 p-4 text-sm">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
                <p>
                  <span className="font-medium">{eksikMaliyet}</span> kendi aracınız için bu ay hiç yakıt, gider veya
                  sabit gider yok; bu araçların kârı olduğundan yüksek görünür. Yakıt ve giderleri girin, şoför
                  maaşları gibi aylık giderleri{" "}
                  <Link href="/kar-analizi/sabit-giderler" className="underline">sabit giderlere</Link> ekleyin.
                </p>
              </CardContent>
            </Card>
          ) : null}

          {totals && totals.sabitDagitilamayan > 0 ? (
            <Card className="mb-6 border-amber-500/40">
              <CardContent className="flex items-start gap-3 p-4 text-sm">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
                <p>
                  Bu ay sefer yapan kendi aracınız yok; {formatCurrency(totals.sabitDagitilamayan)} ortak sabit gider
                  araçlara dağıtılamadı ama toplam kârdan düşüldü.
                </p>
              </CardContent>
            </Card>
          ) : null}

          {isLoading ? (
            <div className="overflow-hidden glass rounded-[22px]">
              <Table>
                <TableBody>
                  <TableSkeleton columns={6} />
                </TableBody>
              </Table>
            </div>
          ) : !hasData ? (
            <EmptyState
              icon={TrendingUp}
              title="Bu dönem için veri yok"
              description={`${monthNames[ay - 1]} ${yil} döneminde puantaj, onaylı ek iş, yakıt veya gider kaydı bulunmuyor.`}
            />
          ) : (
            <Tabs defaultValue="projects">
              <TabsList>
                <TabsTrigger value="projects">Proje bazlı</TabsTrigger>
                <TabsTrigger value="vehicles">Araç bazlı</TabsTrigger>
              </TabsList>
              <TabsContent value="projects" className="mt-4">
                <ProjectTable rows={data!.projects} />
                <p className="mt-2 text-xs text-muted-foreground">
                  Proje kârına kendi araçlarınızın (özmal ve &quot;kendi firmamız&quot; tedarikçisi) yakıt, masraf ve sabit
                  giderleri dahil değildir; bunlar araç bazlı görünümde ve toplam kârda düşülür.
                </p>
              </TabsContent>
              <TabsContent value="vehicles" className="mt-4">
                <VehicleTable rows={data!.vehicles} />
                <p className="mt-2 text-xs text-muted-foreground">
                  &quot;Taşerona göre&quot;: kendi aracınızın, aynı seferleri taşeron fiyatıyla yaptırmaya kıyasla farkı.
                  Artı = kendi aracınız daha kârlı; eksi = bu işi taşerona vermek daha ucuz.
                </p>
              </TabsContent>
            </Tabs>
          )}
        </>
      )}
    </div>
  );
}
