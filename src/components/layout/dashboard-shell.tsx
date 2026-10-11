"use client";

import { Sidebar, SidebarRail } from "@/components/layout/sidebar";
import { useSidebar } from "@/components/layout/sidebar-provider";
import { Button } from "@/components/ui/button";
import { Menu, Truck } from "lucide-react";
import { PageTransition } from "@/components/motion/page-transition";

export function DashboardShell({ children }: { children: React.ReactNode }) {
  const { open, setOpen } = useSidebar();

  return (
    <div className="app-glow flex h-screen">
      {/* Mobil çekmece menü */}
      {open && (
        <div
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm md:hidden"
          onClick={() => setOpen(false)}
          aria-hidden="true"
        />
      )}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-border transition-transform duration-200 ease-out md:hidden ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <Sidebar onNavigate={() => setOpen(false)} />
      </aside>

      {/* Masaüstü: cam ikon şeridi */}
      <aside className="hidden shrink-0 py-4 pl-4 md:flex">
        <SidebarRail />
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 items-center justify-between gap-2 border-b border-border bg-black/30 px-4 backdrop-blur-xl md:hidden">
          <Button variant="ghost" size="icon" onClick={() => setOpen(true)} aria-label="Menüyü aç">
            <Menu className="h-5 w-5" />
          </Button>
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-white text-[hsl(var(--background))]">
              <Truck className="h-4 w-4" />
            </div>
            <span className="text-sm font-semibold tracking-tight">UZHAN</span>
          </div>
          <div className="w-9" />
        </header>

        <main className="scrollbar-thin flex-1 overflow-y-auto">
          <div className="mx-auto w-full max-w-screen-2xl px-4 py-6 sm:px-6 lg:px-8 lg:py-6">
            <PageTransition>{children}</PageTransition>
          </div>
        </main>
      </div>
    </div>
  );
}
