"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useInfiniteQuery } from "@tanstack/react-query";
import { History } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Label } from "@/components/ui/label";
import { TableSkeleton } from "@/components/ui/table-skeleton";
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
import { formatCurrency } from "@/lib/utils";

interface AuditLog {
  id: string;
  createdAt: string;
  action: string;
  entity: string;
  entityId: string;
  summary: string;
  userName: string;
  changes: Record<string, { from: unknown; to: unknown }> | null;
}

interface AuditPage {
  logs: AuditLog[];
  nextCursor: string | null;
}

const ENTITY_LABELS: Record<string, string> = {
  ROUTE: "Güzergah",
  TIMESHEET: "Puantaj",
  EXTRA_WORK: "Ek iş",
  USER: "Kullanıcı",
  PROJECT: "Proje",
  VEHICLE: "Araç",
  SUPPLIER: "Tedarikçi",
  DRIVER: "Şoför",
  FIXED_COST: "Sabit gider",
  DEDUCTION: "Hakediş kesintisi",
  TOUR: "Tur",
  TOUR_RESERVATION: "Tur rezervasyonu",
  TOUR_PAYMENT: "Tur ödemesi",
};

const ACTION_LABELS: Record<string, { label: string; variant: "success" | "primary" | "destructive" | "warning" | "secondary" }> = {
  CREATE: { label: "Ekleme", variant: "success" },
  UPDATE: { label: "Güncelleme", variant: "primary" },
  DELETE: { label: "Silme", variant: "destructive" },
  LOCK: { label: "Kilitleme", variant: "warning" },
  UNLOCK: { label: "Kilit açma", variant: "secondary" },
  APPROVE: { label: "Onay", variant: "success" },
};

const FIELD_LABELS: Record<string, string> = {
  ad: "Ad",
  aciklama: "Açıklama",
  baslangicNoktasi: "Başlangıç",
  bitisNoktasi: "Bitiş",
  km: "KM",
  kdvOrani: "KDV %",
  birimFiyat: "Tedarikçi fiyatı",
  fabrikaFiyati: "Fabrika fiyatı",
  fiyat: "Fiyat",
  tarih: "Tarih",
  supplierId: "Tedarikçi",
  vehicleId: "Araç",
  projectId: "Proje",
  driverId: "Şoför",
  role: "Rol",
  aktif: "Durum",
  kendiFirmamiz: "Kendi firmamız",
  toplamSefer: "Toplam sefer",
  plaka: "Plaka",
  marka: "Marka",
  model: "Model",
  kisiSayisi: "Kişi sayısı",
  ownership: "Sahiplik",
  baslangicTarihi: "Başlangıç tarihi",
  bitisTarihi: "Bitiş tarihi",
  ruhsatBitis: "Ruhsat bitiş",
  sigortaBitis: "Sigorta bitiş",
  muayeneBitis: "Muayene bitiş",
  koltukSigortasiBitis: "Koltuk sigortası bitiş",
  calismaRuhsatiBitis: "Çalışma ruhsatı bitiş",
  firmaAdi: "Firma adı",
  vergiNo: "Vergi no",
  vergiDairesi: "Vergi dairesi",
  telefon: "Telefon",
  email: "E-posta",
  adres: "Adres",
  adSoyad: "Ad soyad",
  ehliyetSinifi: "Ehliyet sınıfı",
};

const PRICE_FIELDS = new Set(["birimFiyat", "fabrikaFiyati", "fiyat"]);

// Anahtar "alan|açıklama" olabilir (örn. "birimFiyat|KÖRFEZ (52 sefer)")
function fieldLabel(key: string): string {
  const [base, detail] = key.split("|");
  const label = FIELD_LABELS[base] ?? base;
  return detail ? `${label} — ${detail}` : label;
}

function formatValue(key: string, value: unknown): string {
  const field = key.split("|")[0];
  if (value === null || value === undefined || value === "") return "—";
  if (PRICE_FIELDS.has(field) && typeof value === "number") return formatCurrency(value);
  if (field === "ownership") return value === "OWNED" ? "Özmal" : "Kiralık";
  if (field === "aktif" && typeof value === "boolean") return value ? "Aktif" : "Pasif";
  if (typeof value === "boolean") return value ? "Evet" : "Hayır";
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}/.test(value)) {
    return new Date(value).toLocaleDateString("tr-TR");
  }
  return String(value);
}

async function fetchLogs(params: URLSearchParams, cursor?: string | null): Promise<AuditPage> {
  const qs = new URLSearchParams(params);
  if (cursor) qs.set("cursor", cursor);
  const res = await fetch(`/api/audit-logs?${qs}`);
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.error || "İşlem geçmişi yüklenemedi");
  return body;
}

function AuditLogContent() {
  const searchParams = useSearchParams();
  const entityId = searchParams.get("entityId");
  const [entity, setEntity] = useState(searchParams.get("entity") ?? "ALL");

  const params = new URLSearchParams();
  if (entity !== "ALL") params.set("entity", entity);
  if (entityId) params.set("entityId", entityId);

  const { data, isLoading, error, fetchNextPage, hasNextPage, isFetchingNextPage } = useInfiniteQuery({
    queryKey: ["audit-logs", entity, entityId],
    queryFn: ({ pageParam }) => fetchLogs(params, pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
  });

  const logs = data?.pages.flatMap((p) => p.logs) ?? [];

  return (
    <div>
      <PageHeader
        title="İşlem Geçmişi"
        description="Kimin, ne zaman, hangi kaydı değiştirdiği. Fiyat değerleri yalnızca bu ekranda görünür."
      />

      <div className="mb-6 flex flex-wrap items-end gap-3">
        <div className="space-y-1.5">
          <Label className="text-xs font-medium">Kayıt türü</Label>
          <Select value={entity} onValueChange={setEntity}>
            <SelectTrigger className="w-[180px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">Tümü</SelectItem>
              {Object.entries(ENTITY_LABELS).map(([value, label]) => (
                <SelectItem key={value} value={value}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {entityId ? (
          <Button variant="outline" asChild>
            <Link href="/islem-gecmisi">Tek kayıt filtresini kaldır</Link>
          </Button>
        ) : null}
      </div>

      {error ? (
        <Card>
          <CardContent className="p-6 text-sm text-destructive">{(error as Error).message}</CardContent>
        </Card>
      ) : !isLoading && logs.length === 0 ? (
        <EmptyState
          icon={History}
          title="Kayıt yok"
          description="Bu filtreye uyan işlem bulunmuyor. İşlem geçmişi bu özelliğin eklendiği andan itibaren tutulur."
        />
      ) : (
        <>
          <div className="overflow-x-auto glass rounded-[22px]">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-[150px]">Tarih</TableHead>
                  <TableHead>Kullanıcı</TableHead>
                  <TableHead>İşlem</TableHead>
                  <TableHead>Kayıt</TableHead>
                  <TableHead className="min-w-[320px]">Açıklama</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  <TableSkeleton columns={5} />
                ) : (
                  logs.map((log) => {
                    const action = ACTION_LABELS[log.action] ?? { label: log.action, variant: "secondary" as const };
                    return (
                      <TableRow key={log.id} className="align-top">
                        <TableCell className="whitespace-nowrap text-xs text-muted-foreground tabular-nums">
                          {new Date(log.createdAt).toLocaleString("tr-TR", {
                            day: "2-digit",
                            month: "2-digit",
                            year: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </TableCell>
                        <TableCell className="whitespace-nowrap">{log.userName}</TableCell>
                        <TableCell>
                          <Badge variant={action.variant}>{action.label}</Badge>
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-muted-foreground">
                          {ENTITY_LABELS[log.entity] ?? log.entity}
                        </TableCell>
                        <TableCell>
                          <p>{log.summary}</p>
                          {log.changes ? (
                            <ul className="mt-1.5 space-y-0.5 text-xs text-muted-foreground">
                              {Object.entries(log.changes).map(([field, value]) => (
                                <li key={field}>
                                  <span className="font-medium text-foreground">{fieldLabel(field)}:</span>{" "}
                                  <span className="line-through decoration-muted-foreground/50">
                                    {formatValue(field, value.from)}
                                  </span>{" "}
                                  → <span className="text-foreground">{formatValue(field, value.to)}</span>
                                </li>
                              ))}
                            </ul>
                          ) : null}
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
          {hasNextPage ? (
            <div className="mt-4 flex justify-center">
              <Button variant="outline" onClick={() => fetchNextPage()} disabled={isFetchingNextPage}>
                {isFetchingNextPage ? "Yükleniyor…" : "Daha fazla yükle"}
              </Button>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}

export default function AuditLogPage() {
  return (
    <Suspense fallback={null}>
      <AuditLogContent />
    </Suspense>
  );
}
