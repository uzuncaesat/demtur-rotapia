"use client";

import { useState, useEffect, useCallback } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useParams, useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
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
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { AlertTriangle, FileSpreadsheet, History, Layers, Lock, RefreshCw, Save, Trash2, Unlock } from "lucide-react";
import { useSession } from "next-auth/react";
import Link from "next/link";
import { BackButton } from "@/components/layout/back-button";
import { useToast } from "@/components/ui/use-toast";
import { formatCurrency, getDaysInMonth, calculateTimesheetTotals } from "@/lib/utils";
import {
  getTurkishPublicHolidayName,
  isTurkishPublicHoliday,
} from "@/lib/tr-public-holidays";

interface Route {
  id: string;
  ad: string;
  birimFiyat: number;
  kdvOrani: number;
}

interface TimesheetEntry {
  id: string;
  tarih: string;
  routeId: string;
  seferSayisi: number;
  birimFiyatSnapshot: number;
  kdvOraniSnapshot: number;
  route: Route;
}

interface Timesheet {
  id: string;
  yil: number;
  ay: number;
  project: {
    id: string;
    ad: string;
    routes: Route[];
  };
  vehicle: {
    id: string;
    plaka: string;
    supplier: { firmaAdi: string } | null;
    driver: { adSoyad: string } | null;
  };
  entries: TimesheetEntry[];
  lockedAt: string | null;
  lockedBy: { name: string } | null;
}

async function fetchTimesheet(id: string): Promise<Timesheet> {
  const res = await fetch(`/api/timesheets/${id}`);
  if (!res.ok) throw new Error("Puantaj bulunamadı");
  return res.json();
}

async function fetchProjectRoutes(projectId: string, vehicleId: string): Promise<Route[]> {
  const params = new URLSearchParams({ projectId, vehicleId });
  const res = await fetch(`/api/routes?${params}`);
  if (!res.ok) throw new Error("Güzergahlar yüklenemedi");
  return res.json();
}

async function saveEntries(
  timesheetId: string,
  entries: Array<{ tarih: string; routeId: string; seferSayisi: number }>
) {
  const res = await fetch(`/api/timesheets/${timesheetId}/entries`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ entries }),
  });
  if (!res.ok) throw new Error("Girişler kaydedilemedi");
  return res.json();
}

async function syncTimesheetPrices(timesheetId: string): Promise<{ updated: number }> {
  const res = await fetch(`/api/timesheets/${timesheetId}/sync-prices`, { method: "POST" });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.error || "Fiyatlar güncellenemedi");
  return body;
}

async function setTimesheetLock(timesheetId: string, locked: boolean) {
  const res = await fetch(`/api/timesheets/${timesheetId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ locked }),
  });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.error || "Kilit durumu değiştirilemedi");
  return body;
}

async function deleteTimesheet(timesheetId: string) {
  const res = await fetch(`/api/timesheets/${timesheetId}`, { method: "DELETE" });
  if (!res.ok) throw new Error("Puantaj silinemedi");
  return res.json();
}

const monthNames = [
  "Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran",
  "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"
];

type DayHighlightKind = "normal" | "weekend" | "holiday";

interface DayHighlight {
  kind: DayHighlightKind;
  title?: string;
}

const dayHighlightClasses: Record<
  DayHighlightKind,
  { cell: string; input: string }
> = {
  normal: { cell: "", input: "" },
  weekend: {
    cell: "bg-amber-100 dark:bg-amber-900/30",
    input:
      "bg-amber-50 dark:bg-amber-900/20 focus:bg-amber-100 dark:focus:bg-amber-900/40",
  },
  holiday: {
    cell: "bg-red-100 dark:bg-red-900/30",
    input:
      "bg-red-50 dark:bg-red-900/20 focus:bg-red-100 dark:focus:bg-red-900/40",
  },
};

function getDayHighlight(
  day: number,
  yil: number,
  ay: number,
  isWeekendFn: (day: number) => boolean
): DayHighlight {
  const holidayName = getTurkishPublicHolidayName(yil, ay, day);
  if (holidayName) {
    return { kind: "holiday", title: holidayName };
  }
  if (isWeekendFn(day)) {
    return { kind: "weekend" };
  }
  return { kind: "normal" };
}

export default function TimesheetDetailPage() {
  const params = useParams();
  const router = useRouter();
  const id = params.id as string;
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [gridData, setGridData] = useState<Map<string, number>>(new Map());
  const [hasChanges, setHasChanges] = useState(false);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkRouteId, setBulkRouteId] = useState<string>("");
  const [bulkStartDay, setBulkStartDay] = useState<number>(1);
  const [bulkEndDay, setBulkEndDay] = useState<number>(31);
  const [bulkSeferSayisi, setBulkSeferSayisi] = useState<number>(0);
  const [bulkIncludeWeekends, setBulkIncludeWeekends] = useState(false);
  const [bulkIncludeHolidays, setBulkIncludeHolidays] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [lockDialogOpen, setLockDialogOpen] = useState(false);
  const { data: session } = useSession();
  const isAdmin = session?.user?.role === "ADMIN";

  const { data: timesheet, isLoading } = useQuery({
    queryKey: ["timesheet", id],
    queryFn: () => fetchTimesheet(id),
  });

  const { data: routes } = useQuery({
    queryKey: ["routes", timesheet?.project.id, timesheet?.vehicle.id],
    queryFn: () => fetchProjectRoutes(timesheet!.project.id, timesheet!.vehicle.id),
    enabled: !!timesheet?.project.id && !!timesheet?.vehicle.id,
  });

  // Initialize grid data from existing entries
  useEffect(() => {
    if (timesheet?.entries) {
      const newGridData = new Map<string, number>();
      timesheet.entries.forEach((entry) => {
        const day = new Date(entry.tarih).getDate();
        const key = `${entry.routeId}-${day}`;
        newGridData.set(key, entry.seferSayisi);
      });
      setGridData(newGridData);
    }
  }, [timesheet]);

  const saveMutation = useMutation({
    mutationFn: (entries: Array<{ tarih: string; routeId: string; seferSayisi: number }>) =>
      saveEntries(id, entries),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["timesheet", id] });
      queryClient.invalidateQueries({ queryKey: ["timesheets"] });
      setHasChanges(false);
      toast({ title: "Puantaj kaydedildi" });
    },
    onError: () => {
      toast({ title: "Hata", description: "Kaydedilemedi", variant: "destructive" });
    },
  });

  const syncPricesMutation = useMutation({
    mutationFn: () => syncTimesheetPrices(id),
    onSuccess: ({ updated }) => {
      queryClient.invalidateQueries({ queryKey: ["timesheet", id] });
      queryClient.invalidateQueries({ queryKey: ["timesheets"] });
      toast({ title: "Fiyatlar güncellendi", description: `${updated} giriş güncel güzergah fiyatına çekildi.` });
    },
    onError: (error: Error) => {
      toast({ title: "Hata", description: error.message, variant: "destructive" });
    },
  });

  const lockMutation = useMutation({
    mutationFn: (locked: boolean) => setTimesheetLock(id, locked),
    onSuccess: (_data, locked) => {
      queryClient.invalidateQueries({ queryKey: ["timesheet", id] });
      queryClient.invalidateQueries({ queryKey: ["timesheets"] });
      setLockDialogOpen(false);
      toast({ title: locked ? "Puantaj kilitlendi" : "Kilit açıldı" });
    },
    onError: (error: Error) => {
      toast({ title: "Hata", description: error.message, variant: "destructive" });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: () => deleteTimesheet(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["timesheets"] });
      queryClient.invalidateQueries({ queryKey: ["vehicle"] });
      queryClient.removeQueries({ queryKey: ["timesheet", id] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-stats"] });
      setDeleteDialogOpen(false);
      toast({ title: "Puantaj silindi" });
      router.push("/puantaj");
    },
    onError: () => {
      toast({
        title: "Hata",
        description: "Puantaj silinemedi",
        variant: "destructive",
      });
    },
  });

  const handleCellChange = useCallback((routeId: string, day: number, value: string) => {
    const numValue = parseInt(value) || 0;
    const key = `${routeId}-${day}`;
    
    setGridData((prev) => {
      const newData = new Map(prev);
      if (numValue === 0) {
        newData.delete(key);
      } else {
        newData.set(key, numValue);
      }
      return newData;
    });
    setHasChanges(true);
  }, []);

  const handleBulkApply = useCallback(() => {
    if (!timesheet || !bulkRouteId || bulkSeferSayisi <= 0) return;
    const daysInMonth = getDaysInMonth(timesheet.yil, timesheet.ay);
    const isWeekendDay = (day: number) => {
      const d = new Date(timesheet.yil, timesheet.ay - 1, day);
      const dow = d.getDay();
      return dow === 0 || dow === 6;
    };
    const isHolidayDay = (day: number) =>
      isTurkishPublicHoliday(timesheet.yil, timesheet.ay, day);
    const start = Math.max(1, Math.min(bulkStartDay, bulkEndDay));
    const end = Math.min(daysInMonth, Math.max(bulkStartDay, bulkEndDay));

    setGridData((prev) => {
      const newData = new Map(prev);
      for (let day = start; day <= end; day++) {
        const skipWeekend = !bulkIncludeWeekends && isWeekendDay(day);
        const skipHoliday = !bulkIncludeHolidays && isHolidayDay(day);
        if (skipWeekend || skipHoliday) continue;
        newData.set(`${bulkRouteId}-${day}`, bulkSeferSayisi);
      }
      return newData;
    });
    setHasChanges(true);
    setBulkOpen(false);
    toast({ title: "Toplu puantaj uygulandı", description: `${start}-${end} arası ${bulkSeferSayisi} sefer girildi.` });
  }, [timesheet, bulkRouteId, bulkStartDay, bulkEndDay, bulkSeferSayisi, bulkIncludeWeekends, bulkIncludeHolidays, toast]);

  const handleSave = () => {
    if (!timesheet) return;

    const entries: Array<{ tarih: string; routeId: string; seferSayisi: number }> = [];
    const daysInMonth = getDaysInMonth(timesheet.yil, timesheet.ay);

    routes?.forEach((route) => {
      for (let day = 1; day <= daysInMonth; day++) {
        const key = `${route.id}-${day}`;
        const seferSayisi = gridData.get(key) || 0;
        const tarih = `${timesheet.yil}-${String(timesheet.ay).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
        entries.push({ tarih, routeId: route.id, seferSayisi });
      }
    });

    saveMutation.mutate(entries);
  };

  if (isLoading) {
    return <div className="p-8 text-center">Yükleniyor...</div>;
  }

  if (!timesheet) {
    return <div className="p-8 text-center">Puantaj bulunamadı</div>;
  }

  const isLocked = Boolean(timesheet.lockedAt);
  const daysInMonth = getDaysInMonth(timesheet.yil, timesheet.ay);
  const days = Array.from({ length: daysInMonth }, (_, i) => i + 1);

  const isWeekend = (day: number) => {
    const d = new Date(timesheet.yil, timesheet.ay - 1, day);
    const dow = d.getDay(); // 0 = Pazar, 6 = Cumartesi
    return dow === 0 || dow === 6;
  };

  // Fiyat kaynağı: kayıtlı (snapshot) fiyat — PDF/Excel/kâr raporuyla aynı.
  // Henüz kaydedilmemiş hücreler güncel güzergah fiyatıyla kaydedileceği için güncel fiyatla hesaplanır.
  const savedPrices = new Map<string, { birimFiyat: number; kdvOrani: number }>();
  timesheet.entries.forEach((entry) => {
    savedPrices.set(`${entry.routeId}-${new Date(entry.tarih).getDate()}`, {
      birimFiyat: entry.birimFiyatSnapshot,
      kdvOrani: entry.kdvOraniSnapshot,
    });
  });
  const cellPrice = (route: Route, day: number) =>
    savedPrices.get(`${route.id}-${day}`) ?? { birimFiyat: route.birimFiyat, kdvOrani: route.kdvOrani };

  // Kayıtlı fiyatı güncel fiyattan farklı kalmış güzergahlar
  const staleRoutes = (routes ?? []).flatMap((route) => {
    const saved = Array.from(
      new Set(timesheet.entries.filter((e) => e.routeId === route.id).map((e) => e.birimFiyatSnapshot))
    );
    const differs = saved.some((price) => price !== route.birimFiyat);
    return differs ? [{ route, saved }] : [];
  });

  // Calculate totals
  const calculateRouteTotal = (routeId: string) => {
    let total = 0;
    for (let day = 1; day <= daysInMonth; day++) {
      const key = `${routeId}-${day}`;
      total += gridData.get(key) || 0;
    }
    return total;
  };

  const calculateRouteAmount = (routeId: string) => {
    const route = routes?.find((r) => r.id === routeId);
    if (!route) return 0;
    let amount = 0;
    for (let day = 1; day <= daysInMonth; day++) {
      amount += (gridData.get(`${routeId}-${day}`) || 0) * cellPrice(route, day).birimFiyat;
    }
    return amount;
  };

  const allEntries = (routes ?? []).flatMap((route) =>
    days.flatMap((day) => {
      const seferSayisi = gridData.get(`${route.id}-${day}`) || 0;
      if (seferSayisi === 0) return [];
      const price = cellPrice(route, day);
      return [{ seferSayisi, birimFiyatSnapshot: price.birimFiyat, kdvOraniSnapshot: price.kdvOrani }];
    })
  );

  const totals = calculateTimesheetTotals(allEntries.length > 0 ? allEntries : [{ seferSayisi: 0, birimFiyatSnapshot: 0, kdvOraniSnapshot: 20 }]);

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-4">
          <BackButton fallbackHref="/puantaj" />
          <div>
            <h1 className="flex items-center gap-2 text-2xl font-bold">
              Puantaj - {monthNames[timesheet.ay - 1]} {timesheet.yil}
              {isLocked ? (
                <Badge variant="warning" className="gap-1">
                  <Lock className="h-3 w-3" />
                  Kilitli
                </Badge>
              ) : null}
            </h1>
            <p className="text-muted-foreground">
              {timesheet.project.ad} | {timesheet.vehicle.plaka} | {timesheet.vehicle.supplier?.firmaAdi ?? "Özmal"}
            </p>
            {isLocked ? (
              <p className="text-xs text-muted-foreground">
                {timesheet.lockedBy?.name ?? "Bilinmiyor"} tarafından{" "}
                {new Date(timesheet.lockedAt!).toLocaleDateString("tr-TR")} tarihinde kilitlendi.
                Değişiklik için {isAdmin ? "kilidi açın" : "yöneticinin kilidi açması gerekir"}.
              </p>
            ) : null}
          </div>
        </div>
        <div className="flex items-center gap-2">
          {isAdmin ? (
            <Button variant="outline" asChild>
              <Link href={`/islem-gecmisi?entity=TIMESHEET&entityId=${timesheet.id}`}>
                <History className="w-4 h-4 mr-2" />
                Geçmiş
              </Link>
            </Button>
          ) : null}
          <Button variant="outline" asChild>
            <a
              href={`/api/timesheets/${timesheet.id}/export`}
              title={hasChanges ? "Kaydedilmemiş değişiklikler Excel'e dahil edilmez" : undefined}
            >
              <FileSpreadsheet className="w-4 h-4 mr-2" />
              Excel
            </a>
          </Button>
          {isLocked ? (
            isAdmin ? (
              <Button
                variant="outline"
                onClick={() => lockMutation.mutate(false)}
                disabled={lockMutation.isPending}
              >
                <Unlock className="w-4 h-4 mr-2" />
                Kilidi aç
              </Button>
            ) : null
          ) : (
            <>
              <Button
                variant="outline"
                onClick={() => setLockDialogOpen(true)}
                disabled={hasChanges || lockMutation.isPending}
                title={hasChanges ? "Önce değişiklikleri kaydedin" : undefined}
              >
                <Lock className="w-4 h-4 mr-2" />
                Kilitle
              </Button>
              <Button
                type="button"
                variant="outline"
                className="text-destructive border-destructive/40 hover:bg-destructive/10 hover:text-destructive"
                onClick={() => setDeleteDialogOpen(true)}
                disabled={deleteMutation.isPending}
              >
                <Trash2 className="w-4 h-4 mr-2" />
                Sil
              </Button>
              <Button
                onClick={handleSave}
                disabled={!hasChanges || saveMutation.isPending}
              >
                <Save className="w-4 h-4 mr-2" />
                {saveMutation.isPending ? "Kaydediliyor..." : "Kaydet"}
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Info Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
        <Card>
          <CardContent className="pt-6">
            <p className="text-sm text-muted-foreground">Proje</p>
            <p className="font-medium">{timesheet.project.ad}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <p className="text-sm text-muted-foreground">Araç</p>
            <p className="font-medium">{timesheet.vehicle.plaka}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <p className="text-sm text-muted-foreground">Tedarikçi</p>
            <p className="font-medium">{timesheet.vehicle.supplier?.firmaAdi ?? "Özmal"}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <p className="text-sm text-muted-foreground">Şoför</p>
            <p className="font-medium">{timesheet.vehicle.driver?.adSoyad || "-"}</p>
          </CardContent>
        </Card>
      </div>

      {staleRoutes.length > 0 ? (
        <Card className="mb-6 border-amber-500/40">
          <CardContent className="flex flex-col gap-3 p-4 text-sm sm:flex-row sm:items-start sm:justify-between">
            <div className="flex gap-3">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
              <div className="space-y-1">
                <p className="font-medium">Bu puantajda kayıtlı fiyat, güzergahın güncel fiyatından farklı.</p>
                <ul className="text-xs text-muted-foreground">
                  {staleRoutes.map(({ route, saved }) => (
                    <li key={route.id}>
                      {route.ad}: kayıtlı {saved.map(formatCurrency).join(", ")} → güncel {formatCurrency(route.birimFiyat)}
                    </li>
                  ))}
                </ul>
                <p className="text-xs text-muted-foreground">
                  {isLocked
                    ? "Puantaj kilitli olduğu için kilitlendiği fiyatla sabit kalır. Tutarlar ve raporlar kayıtlı fiyatı kullanır."
                    : "Tutarlar ve raporlar kayıtlı fiyatı kullanır. Güncel fiyatın geçerli olması için fiyatları güncelleyin."}
                </p>
              </div>
            </div>
            {!isLocked ? (
              <Button
                variant="outline"
                size="sm"
                className="shrink-0"
                onClick={() => syncPricesMutation.mutate()}
                disabled={syncPricesMutation.isPending || hasChanges}
                title={hasChanges ? "Önce değişiklikleri kaydedin" : undefined}
              >
                <RefreshCw className={`w-4 h-4 mr-2 ${syncPricesMutation.isPending ? "animate-spin" : ""}`} />
                Güncel fiyata çek
              </Button>
            ) : null}
          </CardContent>
        </Card>
      ) : null}

      {/* Grid Table */}
      <Card className="mb-6">
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>Sefer Girişi</CardTitle>
          {routes && routes.length > 0 && !isLocked && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setBulkRouteId(routes[0]?.id ?? "");
                setBulkStartDay(1);
                setBulkEndDay(daysInMonth);
                setBulkSeferSayisi(0);
                setBulkIncludeWeekends(false);
                setBulkIncludeHolidays(false);
                setBulkOpen(true);
              }}
            >
              <Layers className="w-4 h-4 mr-2" />
              Toplu puantaj gir
            </Button>
          )}
        </CardHeader>
        <CardContent>
          {!routes || routes.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              Bu projede tanımlı güzergah bulunmuyor.
              <Link href={`/guzergahlar/yeni?projectId=${timesheet.project.id}`} className="text-primary hover:underline ml-2">
                Güzergah ekle
              </Link>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="bg-muted">
                    <th className="border p-2 text-left sticky left-0 bg-muted min-w-[200px]">
                      Güzergah
                    </th>
                    <th className="border p-2 text-right min-w-[80px]">Fiyat</th>
                    {days.map((day) => {
                      const highlight = getDayHighlight(
                        day,
                        timesheet.yil,
                        timesheet.ay,
                        isWeekend
                      );
                      const classes = dayHighlightClasses[highlight.kind];
                      return (
                        <th
                          key={day}
                          title={highlight.title}
                          className={`border p-1 text-center min-w-[40px] ${classes.cell}`}
                        >
                          {day}
                        </th>
                      );
                    })}
                    <th className="border p-2 text-center min-w-[60px]">Top.</th>
                    <th className="border p-2 text-right min-w-[100px]">Tutar</th>
                  </tr>
                </thead>
                <tbody>
                  {routes.map((route) => (
                    <tr key={route.id}>
                      <td className="border p-2 font-medium sticky left-0 bg-background">
                        {route.ad}
                      </td>
                      <td className="border p-2 text-right text-muted-foreground">
                        {(() => {
                          const stale = staleRoutes.find((s) => s.route.id === route.id);
                          if (!stale) return formatCurrency(route.birimFiyat);
                          return (
                            <span
                              className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400"
                              title={`Kayıtlı: ${stale.saved.map(formatCurrency).join(", ")} — Güncel: ${formatCurrency(route.birimFiyat)}`}
                            >
                              <AlertTriangle className="h-3 w-3" />
                              {stale.saved.length === 1 ? formatCurrency(stale.saved[0]) : "Karışık"}
                            </span>
                          );
                        })()}
                      </td>
                      {days.map((day) => {
                        const key = `${route.id}-${day}`;
                        const value = gridData.get(key) || "";
                        const highlight = getDayHighlight(
                          day,
                          timesheet.yil,
                          timesheet.ay,
                          isWeekend
                        );
                        const classes = dayHighlightClasses[highlight.kind];
                        return (
                          <td
                            key={day}
                            title={highlight.title}
                            className={`border p-0 ${classes.cell}`}
                          >
                            <Input
                              type="number"
                              min="0"
                              value={value}
                              disabled={isLocked}
                              onChange={(e) =>
                                handleCellChange(route.id, day, e.target.value)
                              }
                              className={`w-full h-8 text-center border-0 rounded-none p-1 ${classes.input}`}
                            />
                          </td>
                        );
                      })}
                      <td className="border p-2 text-center font-medium bg-muted">
                        {calculateRouteTotal(route.id)}
                      </td>
                      <td className="border p-2 text-right font-medium bg-muted">
                        {formatCurrency(calculateRouteAmount(route.id))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="mt-3 text-xs text-muted-foreground">
                <span className="inline-block w-3 h-3 rounded-sm bg-amber-100 dark:bg-amber-900/30 align-middle mr-1" />
                Sarı: hafta sonu
                <span className="mx-2">·</span>
                <span className="inline-block w-3 h-3 rounded-sm bg-red-100 dark:bg-red-900/30 align-middle mr-1" />
                Kırmızı: resmi tatil
              </p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Toplu puantaj dialog */}
      <Dialog open={bulkOpen} onOpenChange={setBulkOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Toplu Puantaj Gir</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-2">
            <div className="space-y-2">
              <Label>Güzergah</Label>
              <Select value={bulkRouteId} onValueChange={setBulkRouteId}>
                <SelectTrigger>
                  <SelectValue placeholder="Güzergah seçin" />
                </SelectTrigger>
                <SelectContent>
                  {routes?.map((r) => (
                    <SelectItem key={r.id} value={r.id}>
                      {r.ad} ({formatCurrency(r.birimFiyat)})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Başlangıç günü (1-{daysInMonth})</Label>
                <Input
                  type="number"
                  min={1}
                  max={daysInMonth}
                  value={bulkStartDay}
                  onChange={(e) => setBulkStartDay(parseInt(e.target.value) || 1)}
                />
              </div>
              <div className="space-y-2">
                <Label>Bitiş günü (1-{daysInMonth})</Label>
                <Input
                  type="number"
                  min={1}
                  max={daysInMonth}
                  value={bulkEndDay}
                  onChange={(e) => setBulkEndDay(parseInt(e.target.value) || daysInMonth)}
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label>Sefer sayısı (her gün)</Label>
              <Input
                type="number"
                min={0}
                value={bulkSeferSayisi}
                onChange={(e) => setBulkSeferSayisi(parseInt(e.target.value) || 0)}
              />
            </div>
            <div className="flex items-center space-x-2">
              <Checkbox
                id="bulk-weekends"
                checked={bulkIncludeWeekends}
                onCheckedChange={(checked) => setBulkIncludeWeekends(checked === true)}
              />
              <Label htmlFor="bulk-weekends" className="cursor-pointer">
                Hafta sonlarını dahil et (Cumartesi-Pazar)
              </Label>
            </div>
            <div className="flex items-center space-x-2">
              <Checkbox
                id="bulk-holidays"
                checked={bulkIncludeHolidays}
                onCheckedChange={(checked) => setBulkIncludeHolidays(checked === true)}
              />
              <Label htmlFor="bulk-holidays" className="cursor-pointer">
                Resmi tatilleri dahil et
              </Label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setBulkOpen(false)}>
                İptal
              </Button>
              <Button
                onClick={handleBulkApply}
                disabled={!bulkRouteId || bulkSeferSayisi <= 0}
              >
                Uygula
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog open={lockDialogOpen} onOpenChange={setLockDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Puantajı kilitle</AlertDialogTitle>
            <AlertDialogDescription>
              Kilitlenen puantajda sefer girişleri değiştirilemez ve puantaj silinemez.
              Kiralık araçlarda tedarikçiye &quot;puantaj kesinleşti&quot; bildirimi gider.
              Kilidi yalnızca yönetici açabilir.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>İptal</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => lockMutation.mutate(true)}
              disabled={lockMutation.isPending}
            >
              {lockMutation.isPending ? "Kilitleniyor…" : "Kilitle"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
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
              onClick={() => deleteMutation.mutate()}
              className="bg-destructive hover:bg-destructive/90 text-destructive-foreground"
              disabled={deleteMutation.isPending}
            >
              {deleteMutation.isPending ? "Siliniyor…" : "Sil"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Summary */}
      <Card>
        <CardHeader>
          <CardTitle>Hesaplama Özeti</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
            <div className="bg-muted p-4 rounded-lg">
              <p className="text-sm text-muted-foreground">Toplam (Net)</p>
              <p className="text-xl font-bold">{formatCurrency(totals.toplam)}</p>
            </div>
            <div className="bg-muted p-4 rounded-lg">
              <p className="text-sm text-muted-foreground">KDV (%20)</p>
              <p className="text-xl font-bold">{formatCurrency(totals.kdv)}</p>
            </div>
            <div className="bg-muted p-4 rounded-lg">
              <p className="text-sm text-muted-foreground">Ara Toplam</p>
              <p className="text-xl font-bold">{formatCurrency(totals.araToplam)}</p>
            </div>
            <div className="bg-muted p-4 rounded-lg">
              <p className="text-sm text-muted-foreground">Tevkifat (5/10)</p>
              <p className="text-xl font-semibold text-destructive">-{formatCurrency(totals.tevkifat)}</p>
            </div>
            <div className="bg-primary/10 p-4 rounded-lg">
              <p className="text-sm text-primary">Fatura Tutarı</p>
              <p className="text-2xl font-bold text-primary">{formatCurrency(totals.faturaTutari)}</p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
