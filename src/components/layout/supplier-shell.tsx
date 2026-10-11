"use client";

import { SupplierSidebar } from "@/components/layout/supplier-sidebar";
import { useSidebar } from "@/components/layout/sidebar-provider";
import { Button } from "@/components/ui/button";
import { Menu } from "lucide-react";
import { RotapiaMark } from "@/components/brand/logo";
import { PageTransition } from "@/components/motion/page-transition";

export function SupplierShell({ children }: { children: React.ReactNode }) {
  const { open, setOpen } = useSidebar();

  return (
    <div className="app-glow flex h-screen">
      {open && (
        <div
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm md:hidden"
          onClick={() => setOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside
        className={`
          fixed md:relative inset-y-0 left-0 z-50 flex w-60 flex-col border-r border-white/[0.06] bg-[hsl(var(--popover))] md:bg-white/[0.02] md:backdrop-blur-xl
          transform transition-transform duration-200 ease-out
          md:translate-x-0
          ${open ? "translate-x-0" : "-translate-x-full md:translate-x-0"}
        `}
      >
        <SupplierSidebar onNavigate={() => setOpen(false)} />
      </aside>

      <div className="flex flex-1 min-w-0 flex-col">
        <header className="md:hidden flex h-14 items-center justify-between gap-2 border-b border-border bg-black/30 px-4 backdrop-blur-xl">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setOpen(true)}
            aria-label="Menüyü aç"
          >
            <Menu className="h-5 w-5" />
          </Button>
          <div className="flex items-center gap-2">
            <RotapiaMark className="h-7 w-7" />
            <span className="text-sm font-semibold tracking-tight">
              Tedarikçi
            </span>
          </div>
          <div className="w-9" />
        </header>

        <main className="flex-1 overflow-y-auto scrollbar-thin">
          <div className="mx-auto w-full max-w-screen-2xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
            <PageTransition>{children}</PageTransition>
          </div>
        </main>
      </div>
    </div>
  );
}
