"use client";

import Link from "next/link";
import { signOut, useSession } from "next-auth/react";
import { ChevronDown, KeyRound, LogOut } from "lucide-react";
import { RotapiaLogo } from "@/components/brand/logo";
import { PageTransition } from "@/components/motion/page-transition";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

// Fabrika portalı: tek sayfalık sade düzen (menü çubuğu yok)
export function FactoryShell({ children }: { children: React.ReactNode }) {
  const { data: session } = useSession();
  const name = session?.user?.name || session?.user?.email || "";

  return (
    <div className="app-glow min-h-screen">
      <header className="sticky top-0 z-30 border-b border-white/[0.06] bg-black/40 backdrop-blur-xl">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link href="/fabrika" className="flex items-center gap-3">
            <RotapiaLogo markClassName="h-8 w-8" textClassName="text-base" />
            <span className="hidden rounded-full border border-white/10 px-2.5 py-0.5 text-xs text-muted-foreground sm:inline">
              Fabrika portalı
            </span>
          </Link>
          <DropdownMenu>
            <DropdownMenuTrigger className="flex items-center gap-2 rounded-full px-3 py-1.5 text-sm hover:bg-white/5">
              <span className="max-w-[180px] truncate">{name}</span>
              <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-[220px]">
              <DropdownMenuLabel className="truncate text-xs font-normal text-muted-foreground">
                {session?.user?.email}
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild>
                <Link href="/fabrika/hesabim">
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
      </header>
      <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:py-8">
        <PageTransition>{children}</PageTransition>
      </main>
    </div>
  );
}
