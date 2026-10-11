"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import {
  Building2,
  Car,
  Users,
  UserCog,
  FolderKanban,
  ClipboardList,
  FileText,
  LayoutDashboard,
  LogOut,
  Briefcase,
  Truck,
  Bell,
  CreditCard,
  ChevronDown,
  Fuel,
  Wrench,
  MessageSquare,
  TrendingUp,
  History,
  type LucideIcon,
} from "lucide-react";
import { signOut, useSession } from "next-auth/react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

interface MenuItem {
  href: string;
  label: string;
  icon: LucideIcon;
  adminOnly?: boolean;
}

const menuItems: MenuItem[] = [
  { href: "/", label: "Genel Bakış", icon: LayoutDashboard },
  { href: "/projeler", label: "Projeler", icon: FolderKanban },
  { href: "/tedarikciler", label: "Tedarikçiler", icon: Building2 },
  { href: "/araclar", label: "Araçlar", icon: Car },
  { href: "/soforler", label: "Şoförler", icon: Users },
  { href: "/puantaj", label: "Puantaj", icon: ClipboardList },
  { href: "/ek-is", label: "Ek İş/Mesai", icon: Briefcase },
  { href: "/yakit", label: "Yakıt", icon: Fuel },
  { href: "/giderler", label: "Giderler", icon: Wrench },
  { href: "/sms", label: "SMS", icon: MessageSquare },
  { href: "/raporlar", label: "Raporlar", icon: FileText },
  { href: "/kar-analizi", label: "Kâr Analizi", icon: TrendingUp, adminOnly: true },
  { href: "/ayarlar/abonelik", label: "Abonelik", icon: CreditCard, adminOnly: true },
  { href: "/kullanicilar", label: "Kullanıcılar", icon: UserCog, adminOnly: true },
  { href: "/islem-gecmisi", label: "İşlem Geçmişi", icon: History, adminOnly: true },
];

const notificationsItem: MenuItem = { href: "/bildirimler", label: "Bildirimler", icon: Bell };

function roleLabel(role?: string | null) {
  switch (role) {
    case "ADMIN":
      return "Admin";
    case "MANAGER":
      return "Projeci";
    case "SUPPLIER":
      return "Tedarikçi";
    default:
      return "Kullanıcı";
  }
}

function useMenu() {
  const pathname = usePathname();
  const { data: session } = useSession();
  const items = menuItems.filter((item) => !item.adminOnly || session?.user?.role === "ADMIN");
  const isActive = (href: string) => pathname === href || (href !== "/" && pathname.startsWith(href));
  const initial =
    session?.user?.name?.charAt(0).toUpperCase() || session?.user?.email?.charAt(0).toUpperCase() || "A";
  const displayName = session?.user?.name || session?.user?.email?.split("@")[0] || "Admin";
  return { session, items, isActive, initial, displayName };
}

function UserMenu({
  children,
  side,
  align,
}: {
  children: React.ReactNode;
  side: "top" | "right";
  align: "start" | "end";
}) {
  const { session, displayName } = useMenu();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>{children}</DropdownMenuTrigger>
      <DropdownMenuContent side={side} align={align} className="w-[232px]">
        <DropdownMenuLabel className="space-y-0.5">
          <p className="truncate text-sm">{displayName}</p>
          <p className="truncate text-xs font-normal text-muted-foreground">
            {session?.user?.email} · {roleLabel(session?.user?.role as string | undefined)}
          </p>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onClick={() => signOut({ callbackUrl: "/login" })}
          className="text-destructive focus:text-destructive"
        >
          <LogOut className="text-destructive" /> Çıkış yap
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function RailLink({ item, active }: { item: MenuItem; active: boolean }) {
  const Icon = item.icon;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Link
          href={item.href}
          aria-label={item.label}
          className={cn(
            "flex h-10 w-10 items-center justify-center rounded-xl transition-all duration-200",
            active
              ? "border border-white/15 bg-white/[0.09] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_6px_18px_-6px_rgba(0,0,0,0.9)]"
              : "text-white/55 hover:bg-white/[0.05] hover:text-white"
          )}
        >
          <Icon className="h-[18px] w-[18px]" />
        </Link>
      </TooltipTrigger>
      <TooltipContent side="right" sideOffset={10}>
        {item.label}
      </TooltipContent>
    </Tooltip>
  );
}

/** Masaüstü: dar cam ikon şeridi (etiketler tooltip'te) */
export function SidebarRail() {
  const { items, isActive, initial } = useMenu();
  return (
    <TooltipProvider delayDuration={100}>
      <div className="glass flex h-full w-[68px] flex-col items-center rounded-[28px] py-4 shadow-[0_30px_60px_-30px_rgba(0,0,0,0.9)]">
        <Link
          href="/"
          aria-label="UZHAN ERP"
          className="mb-5 flex h-9 w-9 items-center justify-center rounded-xl bg-white text-[hsl(var(--background))]"
        >
          <Truck className="h-4 w-4" />
        </Link>

        <nav className="scrollbar-hide flex min-h-0 flex-1 flex-col items-center gap-1.5 overflow-y-auto">
          {items.map((item) => (
            <RailLink key={item.href} item={item} active={isActive(item.href)} />
          ))}
        </nav>

        <div className="mt-4 flex flex-col items-center gap-2">
          <RailLink item={notificationsItem} active={isActive(notificationsItem.href)} />
          <UserMenu side="right" align="end">
            <button aria-label="Hesap menüsü" className="rounded-full ring-2 ring-orange-500/70 ring-offset-2 ring-offset-transparent">
              <Avatar className="h-8 w-8">
                <AvatarFallback className="bg-gradient-to-br from-orange-500 to-amber-400 text-xs font-bold text-black">
                  {initial}
                </AvatarFallback>
              </Avatar>
            </button>
          </UserMenu>
        </div>
      </div>
    </TooltipProvider>
  );
}

/** Mobil: etiketli tam menü (çekmece) */
export function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const { session, items, isActive, initial, displayName } = useMenu();
  return (
    <div className="flex h-full w-full flex-col bg-[hsl(var(--popover))] text-foreground">
      <div className="flex h-14 items-center gap-2.5 border-b border-border px-4">
        <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-white text-[hsl(var(--background))]">
          <Truck className="h-4 w-4" />
        </div>
        <div className="flex flex-col leading-tight">
          <span className="text-sm font-semibold tracking-tight">UZHAN</span>
          <span className="text-[11px] text-muted-foreground">Milenyum Lite</span>
        </div>
      </div>

      <nav className="scrollbar-thin min-h-0 flex-1 space-y-0.5 overflow-y-auto px-3 py-3">
        {[...items, notificationsItem].map((item) => {
          const Icon = item.icon;
          const active = isActive(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onNavigate}
              className={cn(
                "flex h-10 items-center gap-3 rounded-xl px-3 text-sm transition-colors",
                active ? "bg-white/[0.08] font-medium text-white" : "text-white/60 hover:bg-white/[0.05] hover:text-white"
              )}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-border p-2">
        <UserMenu side="top" align="start">
          <button className="flex w-full items-center gap-2.5 rounded-xl px-2 py-1.5 text-left transition-colors hover:bg-white/[0.05]">
            <Avatar className="h-8 w-8">
              <AvatarFallback className="bg-gradient-to-br from-orange-500 to-amber-400 text-xs font-bold text-black">
                {initial}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{displayName}</p>
              <p className="truncate text-xs text-muted-foreground">
                {roleLabel(session?.user?.role as string | undefined)}
              </p>
            </div>
            <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
          </button>
        </UserMenu>
      </div>
    </div>
  );
}
