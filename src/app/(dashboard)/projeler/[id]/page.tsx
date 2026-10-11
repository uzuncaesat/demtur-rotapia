"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
import { Archive, ArchiveRestore, Edit, FolderKanban, Car, Route, Plus, Trash2, MapPin, ClipboardList } from "lucide-react";
import Link from "next/link";
import { BackButton } from "@/components/layout/back-button";
import { useToast } from "@/components/ui/use-toast";
import { formatDate, formatCurrency } from "@/lib/utils";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";

interface ProjectDetail {
  id: string;
  ad: string;
  aktif: boolean;
  pasifTarihi: string | null;
  aciklama: string | null;
  baslangicTarihi: string | null;
  bitisTarihi: string | null;
  vehicles: Array<{
    id: string;
    vehicle: {
      id: string;
      plaka: string;
      marka: string | null;
      model: string | null;
      supplier: {
        firmaAdi: string;
      } | null;
      driver: {
        adSoyad: string;
      } | null;
    };
    vehicleRoutes: Array<{
      id: string;
      route: {
        id: string;
        ad: string;
        birimFiyat: number;
      };
    }>;
  }>;
  routes: Array<{
    id: string;
    ad: string;
    baslangicNoktasi: string | null;
    bitisNoktasi: string | null;
    km: number | null;
    birimFiyat: number;
    kdvOrani: number;
  }>;
}

async function fetchProject(id: string): Promise<ProjectDetail> {
  const res = await fetch(`/api/projects/${id}`);
  if (!res.ok) throw new Error("Proje bulunamadı");
  return res.json();
}

async function fetchAllVehicles() {
  const res = await fetch("/api/vehicles");
  if (!res.ok) throw new Error("Araçlar yüklenemedi");
  return res.json();
}

async function addVehicleToProject(projectId: string, vehicleId: string) {
  const res = await fetch(`/api/projects/${projectId}/vehicles`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ vehicleId }),
  });
  if (!res.ok) {
    const error = await res.json();
    throw new Error(error.error || "Araç atanamadı");
  }
  return res.json();
}

async function removeVehicleFromProject(projectId: string, projectVehicleId: string) {
  const res = await fetch(`/api/projects/${projectId}/vehicles?projectVehicleId=${projectVehicleId}`, {
    method: "DELETE",
  });
  if (!res.ok) throw new Error("Araç kaldırılamadı");
  return res.json();
}

async function assignRouteToVehicle(routeId: string, projectVehicleId: string) {
  const res = await fetch(`/api/routes/${routeId}/vehicles`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ projectVehicleId }),
  });
  if (!res.ok) {
    const error = await res.json();
    throw new Error(error.error || "Güzergah atanamadı");
  }
  return res.json();
}

async function removeRouteFromVehicle(routeId: string, projectVehicleId: string) {
  const res = await fetch(`/api/routes/${routeId}/vehicles?projectVehicleId=${projectVehicleId}`, {
    method: "DELETE",
  });
  if (!res.ok) throw new Error("Güzergah kaldırılamadı");
  return res.json();
}

const currentYear = new Date().getFullYear();
const currentMonth = new Date().getMonth() + 1;

const monthNames = [
  "Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran",
  "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık",
];

interface ProjectTimesheet {
  id: string;
  vehicle: { id: string };
  entries: Array<{ seferSayisi: number }>;
}

async function fetchProjectTimesheets(
  projectId: string,
  yil: number,
  ay: number,
): Promise<ProjectTimesheet[]> {
  const params = new URLSearchParams({
    projectId,
    yil: yil.toString(),
    ay: ay.toString(),
  });
  const res = await fetch(`/api/timesheets?${params}`);
  if (!res.ok) throw new Error("Puantajlar yüklenemedi");
  return res.json();
}

function getPuantajStatus(
  vehicleId: string,
  timesheets: ProjectTimesheet[] | undefined,
): { kind: "none" } | { kind: "empty"; timesheetId: string } | { kind: "filled"; timesheetId: string } {
  const ts = timesheets?.find((t) => t.vehicle.id === vehicleId);
  if (!ts) return { kind: "none" };
  const trips = ts.entries.reduce((sum, e) => sum + e.seferSayisi, 0);
  if (trips === 0) return { kind: "empty", timesheetId: ts.id };
  return { kind: "filled", timesheetId: ts.id };
}

async function getOrCreateTimesheet(
  projectId: string,
  vehicleId: string,
  yil: number,
  ay: number,
) {
  const res = await fetch("/api/timesheets", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      projectId,
      vehicleId,
      yil,
      ay,
    }),
  });
  if (!res.ok) throw new Error("Puantaj açılamadı");
  return res.json();
}

export default function ProjectDetailPage() {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const id = params.id as string;
  const activeTab =
    searchParams.get("tab") === "guzergahlar" ? "guzergahlar" : "araclar";
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [isAddVehicleOpen, setIsAddVehicleOpen] = useState(false);
  const [selectedVehicleId, setSelectedVehicleId] = useState<string>("");
  const [removeVehicleId, setRemoveVehicleId] = useState<string | null>(null);
  const [routeAssignVehicle, setRouteAssignVehicle] = useState<{
    projectVehicleId: string;
    plaka: string;
    assignedRouteIds: string[];
  } | null>(null);
  const [puantajPick, setPuantajPick] = useState<{ vehicleId: string; plaka: string } | null>(null);
  const [puantajViewYil, setPuantajViewYil] = useState(currentYear);
  const [puantajViewAy, setPuantajViewAy] = useState(currentMonth);
  const [puantajPickYil, setPuantajPickYil] = useState(currentYear);
  const [puantajPickAy, setPuantajPickAy] = useState(currentMonth);
  const [puantajSubmitting, setPuantajSubmitting] = useState(false);

  const { data: project, isLoading } = useQuery({
    queryKey: ["project", id],
    queryFn: () => fetchProject(id),
  });

  const { data: allVehicles } = useQuery({
    queryKey: ["vehicles"],
    queryFn: fetchAllVehicles,
  });

  const { data: projectTimesheets } = useQuery({
    queryKey: ["timesheets", id, puantajViewYil, puantajViewAy],
    queryFn: () => fetchProjectTimesheets(id, puantajViewYil, puantajViewAy),
    enabled: !!id,
  });

  const handleTabChange = (value: string) => {
    const next = new URLSearchParams(searchParams.toString());
    if (value === "guzergahlar") next.set("tab", "guzergahlar");
    else next.delete("tab");
    const qs = next.toString();
    router.replace(qs ? `/projeler/${id}?${qs}` : `/projeler/${id}`, { scroll: false });
  };

  // Filter vehicles not already in project
  const assignedVehicleIds = project?.vehicles.map((v) => v.vehicle.id) || [];
  const availableVehicles = allVehicles?.filter(
    (v: { id: string }) => !assignedVehicleIds.includes(v.id)
  ) || [];

  const activeMutation = useMutation({
    mutationFn: async (aktif: boolean) => {
      const res = await fetch(`/api/projects/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ aktif }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.error || "Proje güncellenemedi");
      return body as { aktif: boolean };
    },
    onSuccess: ({ aktif }) => {
      queryClient.invalidateQueries({ queryKey: ["project", id] });
      queryClient.invalidateQueries({ queryKey: ["projects"] });
      toast({ title: aktif ? "Proje aktife alındı" : "Proje pasife alındı" });
    },
    onError: (error: Error) => {
      toast({ title: "Hata", description: error.message, variant: "destructive" });
    },
  });

  const addVehicleMutation = useMutation({
    mutationFn: ({ vehicleId }: { vehicleId: string }) =>
      addVehicleToProject(id, vehicleId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["project", id] });
      toast({ title: "Araç projeye eklendi" });
      setIsAddVehicleOpen(false);
      setSelectedVehicleId("");
    },
    onError: (error: Error) => {
      toast({ title: "Hata", description: error.message, variant: "destructive" });
    },
  });

  const removeVehicleMutation = useMutation({
    mutationFn: (projectVehicleId: string) =>
      removeVehicleFromProject(id, projectVehicleId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["project", id] });
      toast({ title: "Araç projeden kaldırıldı" });
      setRemoveVehicleId(null);
    },
    onError: () => {
      toast({ title: "Hata", description: "Araç kaldırılamadı", variant: "destructive" });
    },
  });

  const assignRouteMutation = useMutation({
    mutationFn: ({ routeId, projectVehicleId }: { routeId: string; projectVehicleId: string }) =>
      assignRouteToVehicle(routeId, projectVehicleId),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ["project", id] });
      // Update local state
      setRouteAssignVehicle((prev) =>
        prev ? { ...prev, assignedRouteIds: [...prev.assignedRouteIds, variables.routeId] } : null
      );
      toast({ title: "Güzergah araca atandı" });
    },
    onError: (error: Error) => {
      toast({ title: "Hata", description: error.message, variant: "destructive" });
    },
  });

  const removeRouteMutation = useMutation({
    mutationFn: ({ routeId, projectVehicleId }: { routeId: string; projectVehicleId: string }) =>
      removeRouteFromVehicle(routeId, projectVehicleId),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ["project", id] });
      // Update local state
      setRouteAssignVehicle((prev) =>
        prev ? { ...prev, assignedRouteIds: prev.assignedRouteIds.filter((id) => id !== variables.routeId) } : null
      );
      toast({ title: "Güzergah araçtan kaldırıldı" });
    },
    onError: () => {
      toast({ title: "Hata", description: "Güzergah kaldırılamadı", variant: "destructive" });
    },
  });

  const openPuantajPickDialog = (vehicleId: string, plaka: string) => {
    setPuantajPickYil(puantajViewYil);
    setPuantajPickAy(puantajViewAy);
    setPuantajPick({ vehicleId, plaka });
  };

  const handlePuantajConfirm = async () => {
    if (!puantajPick) return;
    setPuantajSubmitting(true);
    try {
      const timesheet = await getOrCreateTimesheet(
        id,
        puantajPick.vehicleId,
        puantajPickYil,
        puantajPickAy,
      );
      setPuantajPick(null);
      queryClient.invalidateQueries({ queryKey: ["timesheets", id] });
      router.push(`/puantaj/${timesheet.id}`);
    } catch (err) {
      toast({
        title: "Hata",
        description: err instanceof Error ? err.message : "Puantaj açılamadı",
        variant: "destructive",
      });
    } finally {
      setPuantajSubmitting(false);
    }
  };

  const handleRouteToggle = (routeId: string, isAssigned: boolean) => {
    if (!routeAssignVehicle) return;
    
    if (isAssigned) {
      removeRouteMutation.mutate({
        routeId,
        projectVehicleId: routeAssignVehicle.projectVehicleId,
      });
    } else {
      assignRouteMutation.mutate({
        routeId,
        projectVehicleId: routeAssignVehicle.projectVehicleId,
      });
    }
  };

  if (isLoading) {
    return <div className="p-8 text-center">Yükleniyor...</div>;
  }

  if (!project) {
    return <div className="p-8 text-center">Proje bulunamadı</div>;
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-4">
          <BackButton fallbackHref="/projeler" />
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-2">
              <FolderKanban className="w-6 h-6" />
              {project.ad}
              {!project.aktif ? <Badge variant="warning">Pasif</Badge> : null}
            </h1>
            {project.aciklama && (
              <p className="text-muted-foreground">{project.aciklama}</p>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            onClick={() => activeMutation.mutate(!project.aktif)}
            disabled={activeMutation.isPending}
          >
            {project.aktif ? <Archive className="w-4 h-4" /> : <ArchiveRestore className="w-4 h-4" />}
            {project.aktif ? "Pasife al" : "Aktife al"}
          </Button>
          <Button asChild>
            <Link href={`/projeler/${id}/duzenle`}>
              <Edit className="w-4 h-4 mr-2" />
              Düzenle
            </Link>
          </Button>
        </div>
      </div>

      {!project.aktif ? (
        <div className="mb-6 rounded-2xl border border-orange-500/30 bg-orange-500/10 px-4 py-3 text-sm text-orange-200">
          Bu proje pasif{project.pasifTarihi ? ` (${new Date(project.pasifTarihi).toLocaleDateString("tr-TR")} tarihinden beri)` : ""}.
          Projeler listesinde ve yeni puantaj, ek iş, güzergah ekranlarında görünmez; tüm verileri korunur.
          İşe yeniden başladığınızda &quot;Aktife al&quot; ile geri getirebilirsiniz.
        </div>
      ) : null}

      {/* Proje Bilgileri */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
        <Card>
          <CardContent className="pt-6">
            <p className="text-sm text-muted-foreground">Başlangıç Tarihi</p>
            <p className="font-medium">
              {project.baslangicTarihi ? formatDate(project.baslangicTarihi) : "-"}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <p className="text-sm text-muted-foreground">Bitiş Tarihi</p>
            <p className="font-medium">
              {project.bitisTarihi ? formatDate(project.bitisTarihi) : "-"}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <p className="text-sm text-muted-foreground">Araç Sayısı</p>
            <p className="font-medium text-2xl">{project.vehicles.length}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <p className="text-sm text-muted-foreground">Güzergah Sayısı</p>
            <p className="font-medium text-2xl">{project.routes.length}</p>
          </CardContent>
        </Card>
      </div>

      <Tabs value={activeTab} onValueChange={handleTabChange}>
        <TabsList>
          <TabsTrigger value="araclar">
            <Car className="w-4 h-4 mr-2" />
            Araçlar
            <Badge variant="secondary" className="ml-2">
              {project.vehicles.length}
            </Badge>
          </TabsTrigger>
          <TabsTrigger value="guzergahlar">
            <Route className="w-4 h-4 mr-2" />
            Güzergahlar
            <Badge variant="secondary" className="ml-2">
              {project.routes.length}
            </Badge>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="araclar" className="mt-6">
          <Card>
            <CardHeader className="flex flex-col gap-4">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <CardTitle>Projeye Atanmış Araçlar</CardTitle>
                <div className="flex flex-wrap items-end gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-xs">Puantaj dönemi — Yıl</Label>
                    <Select
                      value={puantajViewYil.toString()}
                      onValueChange={(v) => setPuantajViewYil(parseInt(v, 10))}
                    >
                      <SelectTrigger className="w-[100px]">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {[currentYear - 1, currentYear, currentYear + 1].map((y) => (
                          <SelectItem key={y} value={y.toString()}>
                            {y}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs">Ay</Label>
                    <Select
                      value={puantajViewAy.toString()}
                      onValueChange={(v) => setPuantajViewAy(parseInt(v, 10))}
                    >
                      <SelectTrigger className="w-[120px]">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {monthNames.map((m, idx) => (
                          <SelectItem key={idx + 1} value={(idx + 1).toString()}>
                            {m}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </div>
              <div className="flex justify-end">
              <Dialog open={isAddVehicleOpen} onOpenChange={setIsAddVehicleOpen}>
                <DialogTrigger asChild>
                  <Button>
                    <Plus className="w-4 h-4 mr-2" />
                    Araç Ekle
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Projeye Araç Ekle</DialogTitle>
                  </DialogHeader>
                  <div className="space-y-4 py-4">
                    <Select
                      value={selectedVehicleId}
                      onValueChange={setSelectedVehicleId}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Araç seçin" />
                      </SelectTrigger>
                      <SelectContent>
                        {availableVehicles.length === 0 ? (
                          <SelectItem value="__placeholder__" disabled>
                            Tüm araçlar atanmış
                          </SelectItem>
                        ) : (
                          availableVehicles.map((v: { id: string; plaka: string; supplier: { firmaAdi: string } | null }) => (
                            <SelectItem key={v.id} value={v.id}>
                              {v.plaka} - {v.supplier?.firmaAdi ?? "Özmal"}
                            </SelectItem>
                          ))
                        )}
                      </SelectContent>
                    </Select>
                    <div className="flex justify-end gap-2">
                      <Button
                        variant="outline"
                        onClick={() => setIsAddVehicleOpen(false)}
                      >
                        İptal
                      </Button>
                      <Button
                        onClick={() => addVehicleMutation.mutate({ vehicleId: selectedVehicleId })}
                        disabled={!selectedVehicleId || addVehicleMutation.isPending}
                      >
                        {addVehicleMutation.isPending ? "Ekleniyor..." : "Ekle"}
                      </Button>
                    </div>
                  </div>
                </DialogContent>
              </Dialog>
              </div>
            </CardHeader>
            <CardContent>
              {project.vehicles.length === 0 ? (
                <p className="text-muted-foreground text-center py-8">
                  Bu projeye henüz araç atanmamış
                </p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Plaka</TableHead>
                      <TableHead>Tedarikçi</TableHead>
                      <TableHead>Şoför</TableHead>
                      <TableHead>Güzergahlar</TableHead>
                      <TableHead className="w-[140px]">Puantaj</TableHead>
                      <TableHead className="w-[80px]">İşlem</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {project.vehicles.map((pv) => {
                      const puantajStatus = getPuantajStatus(
                        pv.vehicle.id,
                        projectTimesheets,
                      );
                      return (
                      <TableRow key={pv.id}>
                        <TableCell>
                          <Link
                            href={`/araclar/${pv.vehicle.id}`}
                            className="font-medium text-primary hover:underline"
                          >
                            {pv.vehicle.plaka}
                          </Link>
                          <p className="text-sm text-muted-foreground">
                            {pv.vehicle.marka} {pv.vehicle.model}
                          </p>
                        </TableCell>
                        <TableCell>{pv.vehicle.supplier?.firmaAdi ?? "Özmal"}</TableCell>
                        <TableCell>
                          {pv.vehicle.driver?.adSoyad || (
                            <span className="text-muted-foreground">Atanmamış</span>
                          )}
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <Badge variant="secondary">
                              {pv.vehicleRoutes.length}
                            </Badge>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setRouteAssignVehicle({
                                projectVehicleId: pv.id,
                                plaka: pv.vehicle.plaka,
                                assignedRouteIds: pv.vehicleRoutes.map((vr) => vr.route.id),
                              })}
                            >
                              <MapPin className="w-3 h-3 mr-1" />
                              Güzergah Ata
                            </Button>
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-col gap-1.5">
                            {puantajStatus.kind === "none" && (
                              <Badge variant="outline" className="w-fit text-muted-foreground">
                                Girilmedi
                              </Badge>
                            )}
                            {puantajStatus.kind === "empty" && (
                              <Badge variant="secondary" className="w-fit bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30">
                                Boş
                              </Badge>
                            )}
                            {puantajStatus.kind === "filled" && (
                              <Badge variant="secondary" className="w-fit bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30">
                                Girildi
                              </Badge>
                            )}
                            {puantajStatus.kind === "none" ? (
                              <Button
                                variant="default"
                                size="sm"
                                onClick={() => openPuantajPickDialog(pv.vehicle.id, pv.vehicle.plaka)}
                              >
                                <ClipboardList className="w-3 h-3 mr-1" />
                                Puantaj gir
                              </Button>
                            ) : (
                              <Button variant="outline" size="sm" asChild>
                                <Link href={`/puantaj/${puantajStatus.timesheetId}`}>
                                  {puantajStatus.kind === "filled" ? "Görüntüle" : "Düzenle"}
                                </Link>
                              </Button>
                            )}
                          </div>
                        </TableCell>
                        <TableCell>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => setRemoveVehicleId(pv.id)}
                          >
                            <Trash2 className="w-4 h-4 text-destructive" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                    })}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="guzergahlar" className="mt-6">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>Proje Güzergahları</CardTitle>
              <Button asChild>
                <Link href={`/guzergahlar/yeni?projectId=${id}`}>
                  <Plus className="w-4 h-4 mr-2" />
                  Güzergah Ekle
                </Link>
              </Button>
            </CardHeader>
            <CardContent>
              {project.routes.length === 0 ? (
                <p className="text-muted-foreground text-center py-8">
                  Bu projede henüz güzergah tanımlanmamış
                </p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Güzergah Adı</TableHead>
                      <TableHead>Başlangıç</TableHead>
                      <TableHead>Bitiş</TableHead>
                      <TableHead>KM</TableHead>
                      <TableHead>Birim Fiyat</TableHead>
                      <TableHead>KDV</TableHead>
                      <TableHead className="w-[80px]">İşlem</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {project.routes.map((route) => (
                      <TableRow key={route.id}>
                        <TableCell className="font-medium">
                          <Link
                            href={`/projeler/${id}/guzergahlar/${route.id}`}
                            className="text-primary hover:underline"
                          >
                            {route.ad}
                          </Link>
                        </TableCell>
                        <TableCell>{route.baslangicNoktasi || "-"}</TableCell>
                        <TableCell>{route.bitisNoktasi || "-"}</TableCell>
                        <TableCell>{route.km || "-"}</TableCell>
                        <TableCell>{formatCurrency(route.birimFiyat)}</TableCell>
                        <TableCell>%{route.kdvOrani}</TableCell>
                        <TableCell>
                          <Button variant="ghost" size="sm" asChild>
                            <Link href={`/guzergahlar/${route.id}/duzenle`}>
                              <Edit className="w-4 h-4" />
                            </Link>
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Remove vehicle confirmation */}
      <AlertDialog open={!!removeVehicleId} onOpenChange={() => setRemoveVehicleId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Aracı Projeden Kaldır</AlertDialogTitle>
            <AlertDialogDescription>
              Bu aracı projeden kaldırmak istediğinizden emin misiniz?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>İptal</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => removeVehicleId && removeVehicleMutation.mutate(removeVehicleId)}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Kaldır
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={!!puantajPick} onOpenChange={(open) => !open && setPuantajPick(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Puantaj dönemi — {puantajPick?.plaka}</DialogTitle>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-4 py-2">
            <div className="space-y-2">
              <Label>Yıl</Label>
              <Select
                value={puantajPickYil.toString()}
                onValueChange={(value) => setPuantajPickYil(parseInt(value, 10))}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {[currentYear - 1, currentYear, currentYear + 1].map((y) => (
                    <SelectItem key={y} value={String(y)}>
                      {y}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Ay</Label>
              <Select
                value={puantajPickAy.toString()}
                onValueChange={(value) => setPuantajPickAy(parseInt(value, 10))}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {monthNames.map((m, idx) => (
                    <SelectItem key={idx + 1} value={String(idx + 1)}>
                      {m}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPuantajPick(null)}>
              İptal
            </Button>
            <Button onClick={handlePuantajConfirm} disabled={puantajSubmitting}>
              {puantajSubmitting ? "Açılıyor…" : "Puantaja git"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Route assignment dialog */}
      <Dialog open={!!routeAssignVehicle} onOpenChange={() => setRouteAssignVehicle(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              Güzergah Ata - {routeAssignVehicle?.plaka}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            {project.routes.length === 0 ? (
              <p className="text-muted-foreground text-center py-4">
                Bu projede henüz güzergah tanımlanmamış.
                <br />
                Önce güzergah ekleyin.
              </p>
            ) : (
              <div className="space-y-3">
                {project.routes.map((route) => {
                  const isAssigned = routeAssignVehicle?.assignedRouteIds.includes(route.id) || false;
                  return (
                    <div
                      key={route.id}
                      className="flex items-center space-x-3 p-3 border rounded-lg hover:bg-muted/50"
                    >
                      <Checkbox
                        id={`route-${route.id}`}
                        checked={isAssigned}
                        onCheckedChange={() => handleRouteToggle(route.id, isAssigned)}
                        disabled={assignRouteMutation.isPending || removeRouteMutation.isPending}
                      />
                      <Label
                        htmlFor={`route-${route.id}`}
                        className="flex-1 cursor-pointer"
                      >
                        <div className="font-medium">{route.ad}</div>
                        <div className="text-sm text-muted-foreground">
                          {route.baslangicNoktasi || "-"} → {route.bitisNoktasi || "-"}
                          {" | "}
                          {formatCurrency(route.birimFiyat)}
                        </div>
                      </Label>
                    </div>
                  );
                })}
              </div>
            )}
            <div className="flex justify-end pt-4">
              <Button
                variant="outline"
                onClick={() => setRouteAssignVehicle(null)}
              >
                Kapat
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
