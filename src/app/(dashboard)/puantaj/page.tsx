"use client";

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/components/ui/use-toast";
import { formatCurrency } from "@/lib/utils";
import Link from "next/link";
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ClipboardList, FileSpreadsheet, Lock, MoreHorizontal, Trash2 } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";
import { TableSkeleton } from "@/components/ui/table-skeleton";

interface Project {
  id: string;
  ad: string;
}

interface Vehicle {
  id: string;
  plaka: string;
  supplier: { firmaAdi: string } | null;
}

interface Timesheet {
  id: string;
  yil: number;
  ay: number;
  project: { id: string; ad: string };
  vehicle: {
    id: string;
    plaka: string;
    supplier: { id: string; firmaAdi: string } | null;
  };
  entries: Array<{
    seferSayisi: number;
    birimFiyatSnapshot: number;
  }>;
  lockedAt: string | null;
}

async function fetchProjects(): Promise<Project[]> {
  const res = await fetch("/api/projects");
  if (!res.ok) throw new Error("Projeler yüklenemedi");
  return res.json();
}

async function fetchProjectVehicles(
  projectId: string
): Promise<{ vehicle: Vehicle }[]> {
  const res = await fetch(`/api/projects/${projectId}/vehicles`);
  if (!res.ok) throw new Error("Araçlar yüklenemedi");
  return res.json();
}

async function fetchTimesheets(yil: number, ay: number): Promise<Timesheet[]> {
  const params = new URLSearchParams({
    yil: yil.toString(),
    ay: ay.toString(),
  });
  const res = await fetch(`/api/timesheets?${params}`);
  if (!res.ok) throw new Error("Puantajlar yüklenemedi");
  return res.json();
}

async function createTimesheet(data: {
  projectId: string;
  vehicleId: string;
  yil: number;
  ay: number;
}) {
  const res = await fetch("/api/timesheets", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  if (!res.ok) throw new Error("Puantaj oluşturulamadı");
  return res.json();
}

async function deleteTimesheet(id: string) {
  const res = await fetch(`/api/timesheets/${id}`, { method: "DELETE" });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.error || "Puantaj silinemedi");
  return body;
}

async function lockMonth(yil: number, ay: number): Promise<{ locked: number }> {
  const res = await fetch("/api/timesheets/lock", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ yil, ay }),
  });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.error || "Dönem kapatılamadı");
  return body;
}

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

const currentYear = new Date().getFullYear();
const currentMonth = new Date().getMonth() + 1;

export default function TimesheetPage() {
  const router = useRouter();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [selectedProjectId, setSelectedProjectId] = useState<string>("");
  const [selectedVehicleId, setSelectedVehicleId] = useState<string>("");
  const [selectedYear, setSelectedYear] = useState<number>(currentYear);
  const [selectedMonth, setSelectedMonth] = useState<number>(currentMonth);
  const [listFilterYil, setListFilterYil] = useState<number>(currentYear);
  const [listFilterAy, setListFilterAy] = useState<number>(currentMonth);
  const { data: factoryApprovals } = useQuery({
    queryKey: ["factory-approvals", listFilterYil, listFilterAy],
    queryFn: async (): Promise<
      { durum: "ONAY" | "ITIRAZ"; not: string | null; userName: string; updatedAt: string; project: { id: string; ad: string } }[]
    > => {
      const res = await fetch(`/api/factory-approvals?yil=${listFilterYil}&ay=${listFilterAy}`);
      return res.ok ? res.json() : [];
    },
  });
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const { data: projects } = useQuery({
    queryKey: ["projects"],
    queryFn: fetchProjects,
  });

  const { data: projectVehicles } = useQuery({
    queryKey: ["project-vehicles", selectedProjectId],
    queryFn: () => fetchProjectVehicles(selectedProjectId),
    enabled: !!selectedProjectId,
  });

  const { data: timesheets, isLoading: timesheetsLoading } = useQuery({
    queryKey: ["timesheets", listFilterYil, listFilterAy],
    queryFn: () => fetchTimesheets(listFilterYil, listFilterAy),
  });

  const createMutation = useMutation({
    mutationFn: createTimesheet,
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["timesheets"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-stats"] });
      router.push(`/puantaj/${data.id}`);
    },
    onError: () => {
      toast({
        title: "Hata",
        description: "Puantaj oluşturulamadı",
        variant: "destructive",
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: deleteTimesheet,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["timesheets"] });
      queryClient.invalidateQueries({ queryKey: ["vehicle"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-stats"] });
      toast({ title: "Puantaj silindi" });
      setDeleteId(null);
    },
    onError: (error: Error) => {
      toast({
        title: "Hata",
        description: error.message,
        variant: "destructive",
      });
      setDeleteId(null);
    },
  });

  const [lockMonthOpen, setLockMonthOpen] = useState(false);
  const lockMonthMutation = useMutation({
    mutationFn: () => lockMonth(listFilterYil, listFilterAy),
    onSuccess: ({ locked }) => {
      queryClient.invalidateQueries({ queryKey: ["timesheets"] });
      setLockMonthOpen(false);
      toast({ title: "Dönem kapatıldı", description: `${locked} puantaj kilitlendi.` });
    },
    onError: (error: Error) => {
      toast({ title: "Hata", description: error.message, variant: "destructive" });
    },
  });

  const handleCreateTimesheet = () => {
    if (!selectedProjectId || !selectedVehicleId) {
      toast({
        title: "Eksik bilgi",
        description: "Proje ve araç seçimi zorunludur.",
        variant: "destructive",
      });
      return;
    }

    createMutation.mutate({
      projectId: selectedProjectId,
      vehicleId: selectedVehicleId,
      yil: selectedYear,
      ay: selectedMonth,
    });
  };

  const calculateTotal = (entries: Timesheet["entries"]) => {
    return entries.reduce(
      (sum, e) => sum + e.seferSayisi * e.birimFiyatSnapshot,
      0
    );
  };

  const hasTimesheets = (timesheets?.length ?? 0) > 0;
  const unlockedCount = timesheets?.filter((ts) => !ts.lockedAt).length ?? 0;

  return (
    <div>
      <PageHeader
        title="Puantaj"
        description="Aylık sefer kayıtlarını yönetin."
      />

      <Card className="mb-6">
        <CardHeader>
          <CardTitle>Yeni puantaj oluştur</CardTitle>
          <CardDescription>
            Proje ve araç seçerek ay için yeni bir puantaj açın.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-5">
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Proje</Label>
              <Select
                value={selectedProjectId}
                onValueChange={(value) => {
                  setSelectedProjectId(value);
                  setSelectedVehicleId("");
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Proje seçin" />
                </SelectTrigger>
                <SelectContent>
                  {projects?.map((project) => (
                    <SelectItem key={project.id} value={project.id}>
                      {project.ad}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Araç</Label>
              <Select
                value={selectedVehicleId}
                onValueChange={setSelectedVehicleId}
                disabled={!selectedProjectId}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Araç seçin" />
                </SelectTrigger>
                <SelectContent>
                  {projectVehicles?.map((pv) => (
                    <SelectItem key={pv.vehicle.id} value={pv.vehicle.id}>
                      {pv.vehicle.plaka} — {pv.vehicle.supplier?.firmaAdi ?? "Özmal"}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Yıl</Label>
              <Select
                value={selectedYear.toString()}
                onValueChange={(value) => setSelectedYear(parseInt(value))}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {[currentYear - 1, currentYear, currentYear + 1].map(
                    (year) => (
                      <SelectItem key={year} value={year.toString()}>
                        {year}
                      </SelectItem>
                    )
                  )}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Ay</Label>
              <Select
                value={selectedMonth.toString()}
                onValueChange={(value) => setSelectedMonth(parseInt(value))}
              >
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

            <div className="flex items-end">
              <Button
                onClick={handleCreateTimesheet}
                disabled={
                  !selectedProjectId ||
                  !selectedVehicleId ||
                  createMutation.isPending
                }
                className="w-full"
              >
                {createMutation.isPending ? "Oluşturuluyor…" : "Puantaj aç"}
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="space-y-3">
        <div className="flex flex-col gap-3 px-1 sm:flex-row sm:items-end sm:justify-between">
          <h2 className="text-sm font-semibold tracking-tight">
            Mevcut puantajlar
          </h2>
          <div className="flex flex-wrap items-end gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Liste — Yıl</Label>
              <Select
                value={listFilterYil.toString()}
                onValueChange={(value) => setListFilterYil(parseInt(value, 10))}
              >
                <SelectTrigger className="w-[100px]">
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
              <Label className="text-xs font-medium">Liste — Ay</Label>
              <Select
                value={listFilterAy.toString()}
                onValueChange={(value) => setListFilterAy(parseInt(value, 10))}
              >
                <SelectTrigger className="w-[120px]">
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
            {unlockedCount > 0 ? (
              <Button variant="outline" onClick={() => setLockMonthOpen(true)}>
                <Lock className="w-4 h-4 mr-2" />
                Ayı kapat
              </Button>
            ) : null}
            {hasTimesheets ? (
              <Button variant="outline" asChild>
                <a href={`/api/timesheets/export?yil=${listFilterYil}&ay=${listFilterAy}`}>
                  <FileSpreadsheet className="w-4 h-4 mr-2" />
                  Excel&apos;e aktar
                </a>
              </Button>
            ) : null}
          </div>
        </div>

        {factoryApprovals && factoryApprovals.length > 0 ? (
          <div className="flex flex-wrap gap-2 px-1">
            {factoryApprovals.map((a) => (
              <span
                key={a.project.id}
                title={`${a.userName} · ${new Date(a.updatedAt).toLocaleDateString("tr-TR")}${a.not ? ` · ${a.not}` : ""}`}
                className={
                  a.durum === "ONAY"
                    ? "rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-medium text-emerald-400"
                    : "rounded-full bg-orange-500/15 px-3 py-1 text-xs font-medium text-orange-400"
                }
              >
                {a.project.ad}: {a.durum === "ONAY" ? "Fabrika onayladı" : `İtiraz — ${a.not ?? ""}`}
              </span>
            ))}
          </div>
        ) : null}

        {!timesheetsLoading && !hasTimesheets ? (
          <EmptyState
            icon={ClipboardList}
            title="Bu dönem için puantaj yok"
            description={`${monthNames[listFilterAy - 1]} ${listFilterYil} döneminde kayıt bulunmuyor. Yukarıdan yeni puantaj oluşturabilirsiniz.`}
          />
        ) : (
          <div className="overflow-hidden glass rounded-[22px]">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Dönem</TableHead>
                  <TableHead>Proje</TableHead>
                  <TableHead>Araç</TableHead>
                  <TableHead>Tedarikçi</TableHead>
                  <TableHead>Sefer</TableHead>
                  <TableHead>Tutar</TableHead>
                  <TableHead className="w-[52px] text-right"></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {timesheetsLoading ? (
                  <TableSkeleton columns={7} />
                ) : (
                  timesheets?.map((ts) => {
                    const totalTrips = ts.entries.reduce(
                      (sum, e) => sum + e.seferSayisi,
                      0
                    );
                    const totalAmount = calculateTotal(ts.entries);
                    return (
                      <TableRow
                        key={ts.id}
                        className="cursor-pointer"
                        onClick={() => router.push(`/puantaj/${ts.id}`)}
                      >
                        <TableCell>
                          <div className="flex items-center gap-1.5">
                            <Badge variant="default">
                              {monthNames[ts.ay - 1]} {ts.yil}
                            </Badge>
                            {ts.lockedAt ? (
                              <Lock className="h-3.5 w-3.5 text-amber-500" aria-label="Kilitli" />
                            ) : null}
                          </div>
                        </TableCell>
                        <TableCell onClick={(e) => e.stopPropagation()}>
                          <Link
                            href={`/projeler/${ts.project.id}`}
                            className="text-foreground hover:text-primary transition-colors"
                          >
                            {ts.project.ad}
                          </Link>
                        </TableCell>
                        <TableCell className="font-medium">
                          {ts.vehicle.plaka}
                        </TableCell>
                        <TableCell className="text-muted-foreground">
                          {ts.vehicle.supplier?.firmaAdi ?? "Özmal"}
                        </TableCell>
                        <TableCell className="tabular-nums">
                          {totalTrips}
                        </TableCell>
                        <TableCell className="tabular-nums font-medium">
                          {formatCurrency(totalAmount)}
                        </TableCell>
                        <TableCell
                          className="text-right"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8"
                                aria-label="İşlemler"
                              >
                                <MoreHorizontal className="h-4 w-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem asChild>
                                <Link href={`/puantaj/${ts.id}`}>Detay</Link>
                              </DropdownMenuItem>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                disabled={Boolean(ts.lockedAt)}
                                onClick={() => setDeleteId(ts.id)}
                                className="text-destructive focus:text-destructive"
                              >
                                <Trash2 className="text-destructive" /> Sil
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
        )}
      </div>

      <AlertDialog open={lockMonthOpen} onOpenChange={setLockMonthOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {monthNames[listFilterAy - 1]} {listFilterYil} dönemini kapat
            </AlertDialogTitle>
            <AlertDialogDescription>
              Bu dönemdeki {unlockedCount} kilitsiz puantaj kilitlenir; sefer girişleri değiştirilemez
              ve puantajlar silinemez. Kiralık araçların tedarikçilerine &quot;puantaj kesinleşti&quot;
              bildirimi gider. Kilidi yalnızca yönetici açabilir.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>İptal</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => lockMonthMutation.mutate()}
              disabled={lockMonthMutation.isPending}
            >
              {lockMonthMutation.isPending ? "Kapatılıyor…" : "Dönemi kapat"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!deleteId} onOpenChange={() => setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Puantajı sil</AlertDialogTitle>
            <AlertDialogDescription>
              Bu puantaj ve içindeki tüm günlük sefer kayıtları kalıcı olarak silinir.
              Bu işlem geri alınamaz.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>İptal</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => deleteId && deleteMutation.mutate(deleteId)}
              className="bg-destructive hover:bg-destructive/90 text-destructive-foreground"
              disabled={deleteMutation.isPending}
            >
              {deleteMutation.isPending ? "Siliniyor…" : "Sil"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
