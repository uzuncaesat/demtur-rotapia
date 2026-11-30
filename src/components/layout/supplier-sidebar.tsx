"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { BRAND_NAME, RotapiaMark } from "@/components/brand/logo";
import {
  LayoutDashboard,
  Car,
  ClipboardList,
  KeyRound,
  LogOut,
  Bell,
  FileText,
  ChevronDown,
} from "lucide-react";
import { signOut, useSession } from "next-auth/react";
import { useEffect, useState } from "react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";

const menuItems = [
  { href: "/tedarikci", label: "Dashboard", icon: LayoutDashboard },
  { href: "/tedarikci/araclarim", label: "Araçlarım", icon: Car },
  {
    href: "/tedarikci/puantaj",
    label: "Puantaj / Hakediş",
    icon: ClipboardList,
  },
  { href: "/tedarikci/raporlar", label: "Raporlarım", icon: FileText },
  { href: "/tedarikci/bildirimler", label: "Bildirimler", icon: Bell },
];

interface SupplierSidebarProps {
  onNavigate?: () => void;
}

export function SupplierSidebar({ onNavigate }: SupplierSidebarProps) {
  const pathname = usePathname();
  const { data: session } = useSession();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const initial =
    session?.user?.name?.charAt(0).toUpperCase() ||
    session?.user?.email?.charAt(0).toUpperCase() ||
    "T";
  const displayName =
    session?.user?.name || session?.user?.email?.split("@")[0] || "Tedarikçi";

  return (
    <div className="flex h-full w-full flex-col text-foreground">
      <div className="flex items-center gap-2.5 px-4 h-14 border-b border-border">
        <RotapiaMark className="h-9 w-9" />
        <div className="flex flex-col leading-tight">
          <span className="text-sm font-bold tracking-tight">{BRAND_NAME}</span>
          <span className="text-[11px] text-muted-foreground">
            Tedarikçi Portalı
          </span>
        </div>
      </div>

      <nav className="flex-1 overflow-y-auto scrollbar-thin px-3 py-3 min-h-0">
        <div className="mb-1 px-2">
          <span className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
            Menü
          </span>
        </div>
        <div className="space-y-0.5">
          {menuItems.map((item) => {
            const Icon = item.icon;
            const isActive =
              pathname === item.href ||
              (item.href !== "/tedarikci" && pathname.startsWith(item.href));

            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onNavigate}
                className={cn(
                  "relative flex h-10 items-center gap-2.5 rounded-xl px-3 text-sm transition-colors",
                  isActive
                    ? "border border-white/10 bg-white/[0.09] font-medium text-white"
                    : "border border-transparent text-white/60 hover:bg-white/[0.06] hover:text-white"
                )}
              >
                {isActive ? (
                  <span className="absolute left-0 top-1/2 h-4 w-0.5 -translate-y-1/2 rounded-r bg-orange-500" />
                ) : null}
                <Icon
                  className={cn(
                    "h-4 w-4 shrink-0",
                    isActive ? "text-foreground" : "text-muted-foreground"
                  )}
                />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>

      <div className="border-t border-border p-2">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button className="flex w-full items-center gap-2.5 rounded-xl px-2 py-1.5 text-left transition-colors hover:bg-white/[0.06]">
              <Avatar className="h-8 w-8">
                <AvatarFallback className="bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-semibold">
                  {initial}
                </AvatarFallback>
              </Avatar>
              <div className="flex-1 min-w-0">
                <p className="truncate text-sm font-medium">{displayName}</p>
                <div className="flex items-center gap-1.5">
                  <Badge variant="success" className="px-1 py-0 text-[10px]">
                    Tedarikçi
                  </Badge>
                </div>
              </div>
              <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" side="top" className="w-[232px]">
            <DropdownMenuLabel className="truncate">
              {session?.user?.email}
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <Link href="/tedarikci/hesabim">
                <KeyRound /> Şifre değiştir
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() => signOut({ callbackUrl: "/login" })}
              className="text-destructive focus:text-destructive"
            >
              <LogOut className="text-destructive" /> Çıkış yap
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );
}
