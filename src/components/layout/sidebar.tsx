"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { SMS_ENABLED, TUR_ENABLED } from "@/lib/features";
import {
  Building2,
  Car,
  Users,
  UserCog,
  FolderKanban,
  ClipboardList,
  FileSpreadsheet,
  FileText,
  LayoutDashboard,
  KeyRound,
  LogOut,
  Briefcase,
  Bell,
  ChevronDown,
  Fuel,
  Wrench,
  MessageSquare,
  MinusCircle,
  TrendingUp,
  History,
  Settings,
  Mountain,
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
import { BRAND_NAME, BRAND_TAGLINE, RotapiaMark } from "@/components/brand/logo";

interface MenuItem {
  href: string;
  label: string;
  icon: LucideIcon;
  adminOnly?: boolean;
  hidden?: boolean;
}

const menuItems: MenuItem[] = [
  { href: "/", label: "Genel Bakış", icon: LayoutDashboard },
  { href: "/projeler", label: "Projeler", icon: FolderKanban },
  { href: "/tedarikciler", label: "Tedarikçiler", icon: Building2 },
  { href: "/araclar", label: "Araçlar", icon: Car },
  { href: "/soforler", label: "Şoförler", icon: Users },
  { href: "/puantaj", label: "Puantaj", icon: ClipboardList },
  { href: "/ek-is", label: "Ek İş/Mesai", icon: Briefcase },
  { href: "/turlar", label: "Turlar", icon: Mountain, hidden: !TUR_ENABLED },
  { href: "/kesintiler", label: "Kesintiler", icon: MinusCircle },
  { href: "/yakit", label: "Yakıt", icon: Fuel },
  { href: "/giderler", label: "Giderler", icon: Wrench },
  { href: "/sms", label: "SMS", icon: MessageSquare, hidden: !SMS_ENABLED },
  { href: "/raporlar", label: "Raporlar", icon: FileText },
  { href: "/kar-analizi", label: "Kâr Analizi", icon: TrendingUp, adminOnly: true },
  { href: "/toplu-aktarma", label: "Toplu Aktarma", icon: FileSpreadsheet, adminOnly: true },
  { href: "/kullanicilar", label: "Kullanıcılar", icon: UserCog, adminOnly: true },
  { href: "/islem-gecmisi", label: "İşlem Geçmişi", icon: History, adminOnly: true },
  { href: "/ayarlar", label: "Ayarlar", icon: Settings, adminOnly: true },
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
  const items = menuItems.filter(
    (item) => !item.hidden && (!item.adminOnly || session?.user?.role === "ADMIN")
  );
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
        <DropdownMenuItem asChild>
          <Link href="/hesabim">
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
  );
}

// Şerit üzerine gelince (ya da klavyeyle odaklanınca) genişler; etiketler kayarak belirir
const RAIL_LABEL =
  "whitespace-nowrap opacity-0 -translate-x-2 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover/rail:translate-x-0 group-hover/rail:opacity-100 group-focus-within/rail:translate-x-0 group-focus-within/rail:opacity-100";

function RailLink({ item, active, index }: { item: MenuItem; active: boolean; index: number }) {
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      aria-label={item.label}
      className={cn(
        "flex h-10 w-full items-center gap-3 rounded-xl px-[11px] transition-colors duration-200",
        active
          ? "border border-white/15 bg-white/[0.09] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_6px_18px_-6px_rgba(0,0,0,0.9)]"
          : "border border-transparent text-white/55 hover:bg-white/[0.06] hover:text-white"
      )}
    >
      <Icon className="h-[18px] w-[18px] shrink-0" />
      <span
        className={cn(RAIL_LABEL, "text-[13px] font-medium")}
        // Etiketler sırayla belirsin (kısa kademeli gecikme)
        style={{ transitionDelay: `${Math.min(index, 12) * 18}ms` }}
      >
        {item.label}
      </span>
    </Link>
  );
}

/** Masaüstü: dar cam ikon şeridi; üzerine gelince etiketlerle genişler (içeriğin üzerine biner) */
export function SidebarRail() {
  const { session, items, isActive, initial, displayName } = useMenu();
  return (
    <div className="relative h-full w-[68px] shrink-0">
      <div
        className={cn(
          "group/rail glass absolute inset-y-0 left-0 z-40 flex w-[68px] flex-col overflow-hidden rounded-[28px] px-[14px] py-4",
          "shadow-[0_30px_60px_-30px_rgba(0,0,0,0.9)] transition-[width,background-color,box-shadow] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]",
          "hover:w-[236px] hover:bg-[rgba(14,14,20,0.82)] hover:shadow-[0_40px_80px_-20px_rgba(0,0,0,0.95)]",
          "focus-within:w-[236px] focus-within:bg-[rgba(14,14,20,0.82)]"
        )}
      >
        <Link href="/" aria-label={`${BRAND_NAME} — Genel Bakış`} className="mb-5 flex items-center gap-3 pl-0">
          <RotapiaMark className="h-10 w-10 shrink-0 drop-shadow-[0_8px_18px_rgba(255,90,31,0.45)]" />
          <span className={cn(RAIL_LABEL, "flex flex-col leading-tight")}>
            <span className="text-[15px] font-bold tracking-tight text-white">{BRAND_NAME}</span>
            <span className="text-[11px] text-white/45">{BRAND_TAGLINE}</span>
          </span>
        </Link>

        <nav className="scrollbar-hide flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto overflow-x-hidden">
          {items.map((item, i) => (
            <RailLink key={item.href} item={item} active={isActive(item.href)} index={i} />
          ))}
        </nav>

        <div className="mt-4 flex flex-col gap-2">
          <RailLink item={notificationsItem} active={isActive(notificationsItem.href)} index={items.length} />
          <UserMenu side="right" align="end">
            <button
              aria-label="Hesap menüsü"
              className="flex w-full items-center gap-3 rounded-xl px-[4px] py-1 text-left transition-colors hover:bg-white/[0.06]"
            >
              <span className="shrink-0 rounded-full ring-2 ring-orange-500/70 ring-offset-2 ring-offset-transparent">
                <Avatar className="h-8 w-8">
                  <AvatarFallback className="bg-gradient-to-br from-orange-500 to-amber-400 text-xs font-bold text-black">
                    {initial}
                  </AvatarFallback>
                </Avatar>
              </span>
              <span className={cn(RAIL_LABEL, "min-w-0 leading-tight")}>
                <span className="block truncate text-[13px] font-semibold text-white">{displayName}</span>
                <span className="block text-[11px] text-white/45">
                  {roleLabel(session?.user?.role as string | undefined)}
                </span>
              </span>
            </button>
          </UserMenu>
        </div>
      </div>
    </div>
  );
}

/** Mobil: etiketli tam menü (çekmece) */
export function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const { session, items, isActive, initial, displayName } = useMenu();
  return (
    <div className="flex h-full w-full flex-col bg-[hsl(var(--popover))] text-foreground">
      <div className="flex h-14 items-center gap-2.5 border-b border-border px-4">
        <RotapiaMark className="h-9 w-9" />
        <div className="flex flex-col leading-tight">
          <span className="text-sm font-bold tracking-tight">{BRAND_NAME}</span>
          <span className="text-[11px] text-muted-foreground">{BRAND_TAGLINE}</span>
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
