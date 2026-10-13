"use client";

import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge, badgeVariants } from "@/components/ui/badge";
import type { VariantProps } from "class-variance-authority";
import { useToast } from "@/components/ui/use-toast";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogTitle,
  AlertDialogHeader,
} from "@/components/ui/alert-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { canManageUsers } from "@/lib/auth";
import { formatDate } from "@/lib/utils";
import { KeyRound, Lock, MoreHorizontal, Trash2, Unlock, UserCog } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";
import { TableSkeleton } from "@/components/ui/table-skeleton";

interface User {
  id: string;
  email: string;
  name: string;
  role: string;
  createdAt: string;
  lockedUntil: string | null;
  factoryAccess?: { project: { id: string; ad: string } }[];
}

interface ProjectOption {
  id: string;
  ad: string;
}

async function fetchProjectOptions(): Promise<ProjectOption[]> {
  const res = await fetch("/api/projects");
  if (!res.ok) throw new Error("Projeler yüklenemedi");
  return res.json();
}

async function updateFactoryProjects(id: string, projectIds: string[]) {
  const res = await fetch(`/api/users/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ role: "FACTORY", projectIds }),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.error || "Projeler güncellenemedi");
  return data;
}

// Fabrika kullanıcısının görebileceği projeler (çoklu seçim)
function ProjectChecklist({
  projects,
  value,
  onChange,
}: {
  projects: ProjectOption[] | undefined;
  value: string[];
  onChange: (ids: string[]) => void;
}) {
  return (
    <div className="max-h-48 space-y-1.5 overflow-y-auto rounded-md border border-border p-3">
      {(projects ?? []).map((p) => (
        <label key={p.id} className="flex cursor-pointer items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="h-4 w-4 accent-orange-500"
            checked={value.includes(p.id)}
            onChange={(e) => onChange(e.target.checked ? [...value, p.id] : value.filter((x) => x !== p.id))}
          />
          {p.ad}
        </label>
      ))}
      {projects && projects.length === 0 ? <p className="text-xs text-muted-foreground">Aktif proje yok.</p> : null}
    </div>
  );
}

async function userSecurityAction(id: string, body: { action: "unlock" } | { action: "reset-password"; password: string }) {
  const res = await fetch(`/api/users/${id}/security`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.error || "İşlem başarısız");
  return data;
}

// Şifre politikasına uyan rastgele şifre (12 karakter, harf + rakam garantili)
function generatePassword() {
  const letters = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ";
  const digits = "23456789";
  const all = letters + digits;
  const random = new Uint32Array(12);
  crypto.getRandomValues(random);
  const chars = Array.from(random, (n, i) =>
    i === 0 ? letters[n % letters.length] : i === 1 ? digits[n % digits.length] : all[n % all.length]
  );
  // İlk iki karakteri karıştır ki desen tahmin edilemesin
  const swap = random[11] % chars.length;
  [chars[0], chars[swap]] = [chars[swap], chars[0]];
  return chars.join("");
}

function isLocked(user: User) {
  return Boolean(user.lockedUntil && new Date(user.lockedUntil) > new Date());
}

async function fetchUsers(): Promise<User[]> {
  const res = await fetch("/api/users");
  if (!res.ok) {
    if (res.status === 403) throw new Error("Yetkiniz yok");
    throw new Error("Kullanıcılar yüklenemedi");
  }
  return res.json();
}

async function updateUserRole(id: string, role: string) {
  const res = await fetch(`/api/users/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ role }),
  });
  if (!res.ok) {
    const data = await res.json();
    throw new Error(data.error || "Rol güncellenemedi");
  }
  return res.json();
}

interface CreateUserInput {
  name: string;
  email: string;
  password: string;
  role: string;
  projectIds?: string[];
}

async function createUser(input: CreateUserInput) {
  const res = await fetch("/api/users", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!res.ok) {
    const data = await res.json();
    throw new Error(data.error || "Kullanıcı oluşturulamadı");
  }
  return res.json();
}

async function deleteUser(id: string) {
  const res = await fetch(`/api/users/${id}`, { method: "DELETE" });
  if (!res.ok) {
    const data = await res.json();
    throw new Error(data.error || "Kullanıcı silinemedi");
  }
  return res.json();
}

export default function UsersPage() {
  const router = useRouter();
  const { data: session, status } = useSession();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const emptyForm: CreateUserInput = {
    name: "",
    email: "",
    password: "",
    role: "USER",
  };
  const [form, setForm] = useState<CreateUserInput>(emptyForm);
  const [resetTarget, setResetTarget] = useState<User | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [factoryTarget, setFactoryTarget] = useState<User | null>(null);
  const [factoryProjects, setFactoryProjects] = useState<string[]>([]);

  const canAccess = canManageUsers(session?.user?.role);

  useEffect(() => {
    if (status === "loading") return;
    if (!session) {
      router.push("/login");
      return;
    }
    if (!canAccess) {
      router.push("/");
    }
  }, [session, status, canAccess, router]);

  const { data: users, isLoading } = useQuery({
    queryKey: ["users"],
    queryFn: fetchUsers,
    enabled: !!session && canAccess,
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, role }: { id: string; role: string }) =>
      updateUserRole(id, role),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["users"] });
      toast({ title: "Rol güncellendi" });
    },
    onError: (error: Error) => {
      toast({
        title: "Hata",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const { data: projectOptions } = useQuery({ queryKey: ["projects", "aktif"], queryFn: fetchProjectOptions });

  const factoryMutation = useMutation({
    mutationFn: ({ id, projectIds }: { id: string; projectIds: string[] }) => updateFactoryProjects(id, projectIds),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["users"] });
      setFactoryTarget(null);
      toast({ title: "Projeler güncellendi" });
    },
    onError: (e: Error) => toast({ title: "Hata", description: e.message, variant: "destructive" }),
  });

  const createMutation = useMutation({
    mutationFn: createUser,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["users"] });
      toast({ title: "Kullanıcı oluşturuldu" });
      setCreateOpen(false);
      setForm(emptyForm);
    },
    onError: (error: Error) => {
      toast({
        title: "Hata",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const securityMutation = useMutation({
    mutationFn: ({ id, body }: { id: string; body: Parameters<typeof userSecurityAction>[1] }) =>
      userSecurityAction(id, body),
    onSuccess: (_data, { body }) => {
      queryClient.invalidateQueries({ queryKey: ["users"] });
      if (body.action === "reset-password") {
        toast({ title: "Şifre sıfırlandı", description: "Yeni şifreyi kullanıcıya güvenli bir yolla iletin." });
        setResetTarget(null);
        setNewPassword("");
      } else {
        toast({ title: "Giriş kilidi açıldı" });
      }
    },
    onError: (error: Error) => {
      toast({ title: "Hata", description: error.message, variant: "destructive" });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: deleteUser,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["users"] });
      toast({ title: "Kullanıcı silindi" });
      setDeleteId(null);
    },
    onError: (error: Error) => {
      toast({
        title: "Hata",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const getRoleBadgeVariant = (
    role: string
  ): VariantProps<typeof badgeVariants>["variant"] => {
    switch (role) {
      case "ADMIN":
        return "destructive";
      case "MANAGER":
        return "primary";
      case "SUPPLIER":
        return "success";
      case "FACTORY":
        return "warning";
      default:
        return "default";
    }
  };

  const getRoleLabel = (role: string) => {
    switch (role) {
      case "ADMIN":
        return "Admin";
      case "MANAGER":
        return "Projeci";
      case "SUPPLIER":
        return "Tedarikçi";
      case "FACTORY":
        return "Fabrika";
      default:
        return "Kullanıcı";
    }
  };

  if (status === "loading" || !canAccess) {
    return (
      <div className="p-8 text-center text-sm text-muted-foreground">
        {status === "loading" ? "Yükleniyor…" : "Yetkiniz yok."}
      </div>
    );
  }

  const hasItems = (users?.length ?? 0) > 0;

  return (
    <div>
      <PageHeader
        title="Kullanıcı yönetimi"
        description="Sistem kullanıcılarını ve rollerini yönetin."
        actionLabel="Yeni kullanıcı"
        onAction={() => {
          setForm(emptyForm);
          setCreateOpen(true);
        }}
      />

      {!isLoading && !hasItems ? (
        <EmptyState
          icon={UserCog}
          title="Henüz kullanıcı yok"
          description="Kayıt olan kullanıcılar burada listelenir."
        />
      ) : (
        <div className="overflow-hidden glass rounded-[22px]">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Ad</TableHead>
                <TableHead>E-posta</TableHead>
                <TableHead>Rol</TableHead>
                <TableHead>Kayıt tarihi</TableHead>
                <TableHead className="w-[160px]">Rol değiştir</TableHead>
                <TableHead className="w-[60px] text-right"></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableSkeleton columns={6} />
              ) : (
                users?.map((user) => (
                  <TableRow key={user.id}>
                    <TableCell className="font-medium">
                      <span className="inline-flex items-center gap-2">
                        {user.name}
                        {isLocked(user) ? (
                          <Badge variant="warning" className="gap-1" title="Art arda hatalı şifre denemesi">
                            <Lock className="h-3 w-3" /> Kilitli
                          </Badge>
                        ) : null}
                      </span>
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {user.email}
                    </TableCell>
                    <TableCell>
                      <Badge variant={getRoleBadgeVariant(user.role)}>
                        {getRoleLabel(user.role)}
                      </Badge>
                      {user.role === "FACTORY" && user.factoryAccess?.length ? (
                        <p className="mt-1 max-w-[220px] truncate text-xs text-muted-foreground">
                          {user.factoryAccess.map((a) => a.project.ad).join(", ")}
                        </p>
                      ) : null}
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {formatDate(user.createdAt)}
                    </TableCell>
                    <TableCell>
                      {user.role === "FACTORY" ? (
                        <Button
                          variant="outline"
                          size="sm"
                          className="w-[148px]"
                          onClick={() => {
                            setFactoryTarget(user);
                            setFactoryProjects(user.factoryAccess?.map((a) => a.project.id) ?? []);
                          }}
                        >
                          Projeleri düzenle
                        </Button>
                      ) : user.role === "SUPPLIER" ? (
                        <span className="text-xs text-muted-foreground">Tedarikçi kartından yönetilir</span>
                      ) : (
                        <Select
                          value={user.role}
                          onValueChange={(role) => {
                            if (role && role !== user.role) {
                              updateMutation.mutate({ id: user.id, role });
                            }
                          }}
                          disabled={updateMutation.isPending}
                        >
                          <SelectTrigger className="w-[148px]">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="USER">Kullanıcı</SelectItem>
                            <SelectItem value="MANAGER">Projeci</SelectItem>
                            <SelectItem value="ADMIN">Admin</SelectItem>
                          </SelectContent>
                        </Select>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="İşlemler">
                            <MoreHorizontal className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem
                            onClick={() => {
                              setNewPassword("");
                              setResetTarget(user);
                            }}
                          >
                            <KeyRound /> Şifre sıfırla
                          </DropdownMenuItem>
                          {isLocked(user) ? (
                            <DropdownMenuItem
                              onClick={() => securityMutation.mutate({ id: user.id, body: { action: "unlock" } })}
                            >
                              <Unlock /> Kilidi aç
                            </DropdownMenuItem>
                          ) : null}
                          {session?.user?.id !== user.id ? (
                            <>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                onClick={() => setDeleteId(user.id)}
                                className="text-destructive focus:text-destructive"
                              >
                                <Trash2 className="text-destructive" /> Sil
                              </DropdownMenuItem>
                            </>
                          ) : null}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      )}

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Yeni kullanıcı</DialogTitle>
            <DialogDescription>
              Yeni bir kullanıcı oluşturun ve rolünü belirleyin.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              createMutation.mutate(form);
            }}
            className="space-y-4"
          >
            <div className="space-y-2">
              <Label htmlFor="name">Ad soyad</Label>
              <Input
                id="name"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Ad soyad"
                required
                minLength={2}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="email">E-posta</Label>
              <Input
                id="email"
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="ornek@firma.com"
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">Şifre</Label>
              <Input
                id="password"
                type="password"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                placeholder="En az 10 karakter, harf ve rakam"
                required
                minLength={10}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="role">Rol</Label>
              <Select
                value={form.role}
                onValueChange={(role) => role && setForm({ ...form, role })}
              >
                <SelectTrigger id="role">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="USER">Kullanıcı</SelectItem>
                  <SelectItem value="MANAGER">Projeci</SelectItem>
                  <SelectItem value="ADMIN">Admin</SelectItem>
                  <SelectItem value="FACTORY">Fabrika (portal)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {form.role === "FACTORY" ? (
              <div className="space-y-2">
                <Label>Görebileceği projeler</Label>
                <ProjectChecklist
                  projects={projectOptions}
                  value={form.projectIds ?? []}
                  onChange={(ids) => setForm({ ...form, projectIds: ids })}
                />
                <p className="text-xs text-muted-foreground">
                  Fabrika kullanıcısı yalnızca bu projelerin puantajını fabrika fiyatıyla görür; tedarikçi fiyatı, tedarikçi
                  ve şoför adı görünmez. Ayı onaylayabilir ya da itiraz edebilir.
                </p>
              </div>
            ) : null}
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setCreateOpen(false)}
              >
                İptal
              </Button>
              <Button type="submit" disabled={createMutation.isPending}>
                {createMutation.isPending ? "Oluşturuluyor…" : "Oluştur"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={!!factoryTarget} onOpenChange={(open) => !open && setFactoryTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Projeleri düzenle</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            {factoryTarget?.name} ({factoryTarget?.email}) fabrika portalında hangi projeleri görsün?
          </p>
          <ProjectChecklist projects={projectOptions} value={factoryProjects} onChange={setFactoryProjects} />
          <DialogFooter>
            <Button variant="outline" onClick={() => setFactoryTarget(null)}>İptal</Button>
            <Button
              disabled={factoryProjects.length === 0 || factoryMutation.isPending}
              onClick={() => factoryTarget && factoryMutation.mutate({ id: factoryTarget.id, projectIds: factoryProjects })}
            >
              Kaydet
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!resetTarget} onOpenChange={(open) => !open && setResetTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Şifre sıfırla</DialogTitle>
            <DialogDescription>
              {resetTarget?.name} ({resetTarget?.email}) için yeni şifre belirleyin. Hesabın giriş kilidi de
              açılır. Yeni şifreyi kullanıcıya güvenli bir yolla iletin.
            </DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (!resetTarget) return;
              securityMutation.mutate({
                id: resetTarget.id,
                body: { action: "reset-password", password: newPassword },
              });
            }}
          >
            <div className="space-y-1.5">
              <Label htmlFor="new-password" className="text-xs font-medium">
                Yeni şifre
              </Label>
              <div className="flex gap-2">
                <Input
                  id="new-password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="En az 10 karakter, harf ve rakam"
                  minLength={10}
                  autoComplete="new-password"
                  required
                />
                <Button type="button" variant="outline" onClick={() => setNewPassword(generatePassword())}>
                  Rastgele
                </Button>
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setResetTarget(null)}>
                İptal
              </Button>
              <Button type="submit" disabled={securityMutation.isPending}>
                {securityMutation.isPending ? "Kaydediliyor…" : "Şifreyi sıfırla"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteId} onOpenChange={() => setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Kullanıcıyı sil</AlertDialogTitle>
            <AlertDialogDescription>
              Bu kullanıcı kalıcı olarak silinecek. Bu işlem geri alınamaz.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>İptal</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => deleteId && deleteMutation.mutate(deleteId)}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Sil
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
