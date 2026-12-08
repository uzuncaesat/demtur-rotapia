"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { useSession } from "next-auth/react";
import { motion } from "framer-motion";
import {
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Lock,
  Pencil,
  Plus,
  Trash2,
  TrendingUp,
  Unlock,
  type LucideIcon,
} from "lucide-react";
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis } from "recharts";
import { Skeleton } from "@/components/ui/skeleton";
import { cn, formatCurrency } from "@/lib/utils";

interface Overview {
  period: { yil: number; ay: number };
  stats: {
    tripsThisMonth: number;
    tripsLastMonth: number;
    /** Doluysa önceki ay yalnızca bu güne kadar sayıldı (ay devam ediyor) */
    compareUntilDay?: number | null;
    activeVehicles: number;
    vehiclesTotal: number;
    ownedVehicles: number;
    openTimesheets: number;
    lockedTimesheets: number;
    expiring30: number;
    expiring7: number;
    expiredDocs?: number;
  };
  trend: {
    days: number;
    points: { date: string; current: number; previous: number }[];
    currentTotal: number;
    previousTotal: number;
  };
  projectShare: { ad: string; sefer: number; oran: number }[];
  timesheets: {
    id: string;
    proje: string;
    plaka: string;
    tedarikci: string;
    sefer: number;
    tutar: number;
    kilitli: boolean;
  }[];
  finance: null | {
    gelir: number;
    tedarikciGideri: number;
    ozmalGider: number;
    kar: number;
    marj: number | null;
    eksikFabrikaFiyati: number;
    activity: { id: string; action: string; entity: string; summary: string; userName: string; createdAt: string }[];
  };
}

const MONTHS = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];
const ANA_RENK = "#4cc3c7"; // HollyDem turkuaz
const IKINCI_RENK = "#f2b632"; // HollyDem güneş sarısı
const SHARE_COLORS = ["#4cc3c7", "#f2b632", "#ec4899", "#22c55e", "#a78bfa"];

type Period = { yil: number; ay: number };

async function fetchOverview(days: number, period: Period | null): Promise<Overview> {
  const qs = new URLSearchParams({ days: String(days) });
  if (period) {
    qs.set("yil", String(period.yil));
    qs.set("ay", String(period.ay));
  }
  const res = await fetch(`/api/dashboard/overview?${qs}`, { cache: "no-store" });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.error || "Veriler yüklenemedi");
  return body;
}

function percentChange(current: number, previous: number): number | null {
  if (previous === 0) return current > 0 ? 100 : null;
  return ((current - previous) / previous) * 100;
}

function formatPercent(value: number) {
  return `${value > 0 ? "+" : ""}${value.toLocaleString("tr-TR", { maximumFractionDigits: 1 })}%`;
}

/* ---------- Küçük yapı taşları ---------- */

function Glass({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <div
      className={cn(
        "glass rounded-[22px] shadow-[inset_0_1px_0_rgba(255,255,255,0.05),0_30px_60px_-35px_rgba(0,0,0,0.9)]",
        className
      )}
    >
      {children}
    </div>
  );
}

type ChipTone = "marka" | "green" | "orange" | "red" | "violet" | "neutral";
const CHIP_TONES: Record<ChipTone, string> = {
  green: "bg-emerald-500/15 text-emerald-400",
  marka: "bg-marka-500/15 text-marka-300",
  orange: "bg-orange-500/15 text-orange-400",
  red: "bg-red-500/15 text-red-400",
  violet: "bg-violet-500/15 text-violet-300",
  neutral: "bg-white/[0.07] text-white/60",
};

function Chip({ tone = "neutral", className, children }: { tone?: ChipTone; className?: string; children: React.ReactNode }) {
  return (
    <span className={cn("inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-semibold", CHIP_TONES[tone], className)}>
      {children}
    </span>
  );
}

function StatCard({
  label,
  value,
  sub,
  chip,
  loading,
  href,
}: {
  label: string;
  value: string;
  sub: string;
  chip?: { text: string; tone: ChipTone };
  loading?: boolean;
  href: string;
}) {
  return (
    <Link href={href} className="group">
      <Glass className="h-full p-4 transition-colors group-hover:border-white/15">
        <div className="flex items-start justify-between gap-2">
          <p className="text-[11px] font-medium text-white/50">{label}</p>
          {chip && !loading ? <Chip tone={chip.tone}>{chip.text}</Chip> : null}
        </div>
        {loading ? (
          <Skeleton className="mt-3 h-7 w-24 bg-white/10" />
        ) : (
          <p className="mt-2 text-[26px] font-semibold leading-none tracking-tight tabular-nums">{value}</p>
        )}
        <p className="mt-2 text-[11px] text-white/40">{loading ? " " : sub}</p>
      </Glass>
    </Link>
  );
}

function PillTabs<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <div className="glass inline-flex items-center gap-0.5 rounded-full p-1">
      {options.map((o) => (
        <button
          key={o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            "relative rounded-full px-3 py-1 text-[11px] font-medium transition-colors",
            value === o.value ? "text-white" : "text-white/50 hover:text-white/80"
          )}
        >
          {value === o.value ? (
            <motion.span
              layoutId={`pill-${options.map((x) => x.value).join("-")}`}
              className="absolute inset-0 rounded-full border border-white/10 bg-white/[0.1]"
              transition={{ type: "spring", stiffness: 400, damping: 32 }}
            />
          ) : null}
          <span className="relative">{o.label}</span>
        </button>
      ))}
    </div>
  );
}

/* ---------- Sefer trendi (turuncu: bu dönem, mor: önceki dönem) ---------- */

function TrendCard({
  data,
  loading,
  days,
  onDaysChange,
}: {
  data?: Overview["trend"];
  loading: boolean;
  days: number;
  onDaysChange: (d: number) => void;
}) {
  const points = data?.points ?? [];
  const change = data ? percentChange(data.currentTotal, data.previousTotal) : null;
  const peakIndex = points.reduce((best, p, i) => (p.current > (points[best]?.current ?? -1) ? i : best), 0);

  return (
    <Glass className="flex flex-col p-5 lg:col-span-2">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-2">
          <Chip tone="marka" className="uppercase tracking-wider">Sefer hacmi</Chip>
          <h2 className="text-[17px] font-semibold tracking-tight">Günlük Sefer Trendi</h2>
        </div>
        <PillTabs
          value={String(days)}
          onChange={(v) => onDaysChange(Number(v))}
          options={[
            { value: "7", label: "7G" },
            { value: "30", label: "30G" },
            { value: "90", label: "90G" },
          ]}
        />
      </div>

      <div className="relative mt-4 h-[260px]">
        {loading ? (
          <Skeleton className="h-full w-full rounded-xl bg-white/5" />
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={points} margin={{ top: 34, right: 18, left: 8, bottom: 0 }}>
              <defs>
                <linearGradient id="fillCurrent" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={ANA_RENK} stopOpacity={0.35} />
                  <stop offset="100%" stopColor={ANA_RENK} stopOpacity={0} />
                </linearGradient>
                <linearGradient id="fillPrevious" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={IKINCI_RENK} stopOpacity={0.28} />
                  <stop offset="100%" stopColor={IKINCI_RENK} stopOpacity={0} />
                </linearGradient>
              </defs>
              <XAxis dataKey="date" hide />
              <Tooltip
                cursor={{ stroke: "rgba(255,255,255,0.12)", strokeWidth: 1 }}
                contentStyle={{
                  background: "rgba(14,14,20,0.92)",
                  border: "1px solid rgba(255,255,255,0.1)",
                  borderRadius: 12,
                  fontSize: 12,
                  color: "#fff",
                  backdropFilter: "blur(12px)",
                }}
                labelFormatter={(label) =>
                  new Date(label as string).toLocaleDateString("tr-TR", { day: "2-digit", month: "short" })
                }
                formatter={(value: number, name: string) => [value, name === "current" ? "Bu dönem" : "Önceki dönem"]}
              />
              <Area
                type="monotone"
                dataKey="previous"
                stroke={IKINCI_RENK}
                strokeWidth={2.5}
                fill="url(#fillPrevious)"
                dot={false}
                activeDot={{ r: 4, fill: IKINCI_RENK, stroke: "#fff", strokeWidth: 2 }}
                animationDuration={1100}
              />
              <Area
                type="monotone"
                dataKey="current"
                stroke={ANA_RENK}
                strokeWidth={2.5}
                fill="url(#fillCurrent)"
                activeDot={{ r: 5, fill: ANA_RENK, stroke: "#fff", strokeWidth: 2 }}
                animationDuration={1100}
                dot={(props: { cx?: number; cy?: number; index?: number }) => {
                  const { cx, cy, index } = props;
                  if (index !== peakIndex || cx == null || cy == null || !points[peakIndex]?.current) {
                    return <g key={`dot-${index}`} />;
                  }
                  const label = change != null ? `${formatPercent(change)} önceki döneme göre` : "Zirve";
                  const width = label.length * 6.2 + 18;
                  return (
                    <g key="peak">
                      <circle cx={cx} cy={cy} r={6} fill="#fff" stroke={ANA_RENK} strokeWidth={3} />
                      <rect x={cx - width / 2} y={cy - 32} width={width} height={20} rx={10} fill={ANA_RENK} />
                      <text x={cx} y={cy - 18} textAnchor="middle" fontSize={10.5} fontWeight={700} fill="#fff">
                        {label}
                      </text>
                    </g>
                  );
                }}
              />
            </AreaChart>
          </ResponsiveContainer>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-5 text-[11px] text-white/50">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full" style={{ background: ANA_RENK }} />
          Bu dönem ({data?.currentTotal.toLocaleString("tr-TR") ?? "—"} sefer)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full" style={{ background: IKINCI_RENK }} />
          Önceki dönem ({data?.previousTotal.toLocaleString("tr-TR") ?? "—"} sefer)
        </span>
      </div>
    </Glass>
  );
}

function ProjectShareCard({ rows, loading }: { rows?: Overview["projectShare"]; loading: boolean }) {
  return (
    <Glass className="p-5">
      <h2 className="text-[17px] font-semibold tracking-tight">Proje Dağılımı</h2>
      <p className="mt-0.5 text-[11px] text-white/45">Seçili aydaki seferlerin projelere göre payı</p>
      <div className="mt-5 space-y-4">
        {loading
          ? Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-7 w-full bg-white/5" />)
          : rows && rows.length > 0
          ? rows.map((row, i) => (
              <div key={row.ad} className="space-y-1.5">
                <div className="flex items-center justify-between gap-3 text-[12px]">
                  <span className="inline-flex min-w-0 items-center gap-2 text-white/80">
                    <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: SHARE_COLORS[i] }} />
                    <span className="truncate">{row.ad}</span>
                  </span>
                  <span className="shrink-0 tabular-nums text-white/60">%{Math.round(row.oran)}</span>
                </div>
                <div className="h-1 overflow-hidden rounded-full bg-white/[0.07]">
                  <motion.div
                    className="h-full rounded-full"
                    style={{ background: SHARE_COLORS[i] }}
                    initial={{ width: 0 }}
                    animate={{ width: `${row.oran}%` }}
                    transition={{ duration: 0.9, delay: 0.1 * i, ease: [0.22, 1, 0.36, 1] }}
                  />
                </div>
              </div>
            ))
          : <p className="py-8 text-center text-xs text-white/40">Bu dönemde sefer girilmemiş.</p>}
      </div>
    </Glass>
  );
}

function TimesheetsCard({ rows, loading, period }: { rows?: Overview["timesheets"]; loading: boolean; period: string }) {
  return (
    <Glass className="p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h2 className="text-[17px] font-semibold tracking-tight">Dönem Puantajları</h2>
          <Chip>{period}</Chip>
        </div>
        <Link
          href="/puantaj"
          className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-1.5 text-[12px] font-semibold text-black transition-transform hover:scale-[1.03]"
        >
          <Plus className="h-3.5 w-3.5" /> Puantaj aç
        </Link>
      </div>

      <div className="mt-4 hidden grid-cols-[2.2fr_1.4fr_0.7fr_0.8fr_1fr] gap-3 px-3 text-[11px] text-white/40 md:grid">
        <span>Proje / Araç</span>
        <span>Tedarikçi</span>
        <span>Sefer</span>
        <span>Durum</span>
        <span className="text-right">Tutar (net)</span>
      </div>
      <div className="mt-2 space-y-1.5">
        {loading
          ? Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-12 w-full rounded-xl bg-white/5" />)
          : rows && rows.length > 0
          ? rows.map((row, i) => (
              <motion.div
                key={row.id}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.04 * i }}
              >
                <Link
                  href={`/puantaj/${row.id}`}
                  className="grid grid-cols-2 items-center gap-3 rounded-xl border border-white/[0.04] bg-white/[0.025] px-3 py-2.5 text-[12px] transition-colors hover:border-white/10 hover:bg-white/[0.05] md:grid-cols-[2.2fr_1.4fr_0.7fr_0.8fr_1fr]"
                >
                  <span className="col-span-2 flex min-w-0 items-center gap-3 md:col-span-1">
                    <span className="h-8 w-8 shrink-0 rounded-lg bg-white/[0.06]" />
                    <span className="min-w-0">
                      <span className="block truncate font-medium text-white/90">{row.proje}</span>
                      <span className="block text-[10px] text-white/40">{row.plaka}</span>
                    </span>
                  </span>
                  <span className="truncate">
                    <Chip>{row.tedarikci}</Chip>
                  </span>
                  <span className="tabular-nums text-white/80">{row.sefer}</span>
                  <span>
                    {row.kilitli ? (
                      <Chip tone="orange">Kilitli</Chip>
                    ) : (
                      <Chip tone="green">Açık</Chip>
                    )}
                  </span>
                  <span className="text-right font-medium tabular-nums text-white/90">{formatCurrency(row.tutar)}</span>
                </Link>
              </motion.div>
            ))
          : <p className="py-8 text-center text-xs text-white/40">Bu dönem için puantaj açılmamış.</p>}
      </div>
    </Glass>
  );
}

/* ---------- Finans (sadece ADMIN) ---------- */

const ACTIVITY_STYLE: Record<string, { icon: LucideIcon; className: string; label: string }> = {
  CREATE: { icon: Plus, className: "bg-emerald-500/15 text-emerald-400", label: "Ekleme" },
  UPDATE: { icon: Pencil, className: "bg-violet-500/15 text-violet-300", label: "Güncelleme" },
  DELETE: { icon: Trash2, className: "bg-red-500/15 text-red-400", label: "Silme" },
  LOCK: { icon: Lock, className: "bg-orange-500/15 text-orange-400", label: "Kilitleme" },
  UNLOCK: { icon: Unlock, className: "bg-sky-500/15 text-sky-300", label: "Kilit açma" },
  APPROVE: { icon: Check, className: "bg-emerald-500/15 text-emerald-400", label: "Onay" },
};

function relativeTime(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const minutes = Math.round(diff / 60000);
  if (minutes < 1) return "Az önce";
  if (minutes < 60) return `${minutes} dk önce`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} sa önce`;
  return new Date(iso).toLocaleDateString("tr-TR", { day: "2-digit", month: "short", year: "numeric" });
}

function FinancePanel({ finance, period }: { finance: NonNullable<Overview["finance"]>; period: string }) {
  return (
    <div className="space-y-4">
      <Glass className="p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <Chip tone="green" className="uppercase tracking-wider">Fabrika geliri · {period}</Chip>
            <p className="mt-3 text-[40px] font-semibold leading-none tracking-tight tabular-nums">
              {formatCurrency(finance.gelir)}
            </p>
          </div>
          <Link
            href="/kar-analizi"
            className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500 px-5 py-2 text-[13px] font-semibold text-black shadow-[0_8px_24px_-8px_rgba(16,185,129,0.6)] transition-transform hover:scale-[1.03]"
          >
            Kâr analizi <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
        <div className="mt-6 grid gap-4 border-t border-white/[0.06] pt-5 sm:grid-cols-3">
          <div>
            <p className="text-[11px] text-white/45">Tedarikçi gideri</p>
            <p className="mt-1 text-xl font-semibold tabular-nums">{formatCurrency(finance.tedarikciGideri)}</p>
            <p className="text-[11px] text-white/35">Kiralık araç hakedişleri</p>
          </div>
          <div>
            <p className="text-[11px] text-white/45">Net kâr</p>
            <p className={cn("mt-1 text-xl font-semibold tabular-nums", finance.kar < 0 ? "text-red-400" : "text-emerald-400")}>
              {formatCurrency(finance.kar)}
            </p>
            <p className="text-[11px] text-white/35">
              {finance.marj != null ? `Marj %${finance.marj.toLocaleString("tr-TR", { maximumFractionDigits: 1 })}` : "Marj —"}
            </p>
          </div>
          <div>
            <p className="text-[11px] text-white/45">Kendi araç giderleri</p>
            <p className="mt-1 text-xl font-semibold tabular-nums">{formatCurrency(finance.ozmalGider)}</p>
            <p className="text-[11px] text-white/35">
              {finance.eksikFabrikaFiyati > 0 ? `${finance.eksikFabrikaFiyati} kalemde fabrika fiyatı eksik` : "Tüm fiyatlar tanımlı"}
            </p>
          </div>
        </div>
      </Glass>

      <Glass className="p-5">
        <div className="flex items-center justify-between">
          <h2 className="text-[17px] font-semibold tracking-tight">Son İşlemler</h2>
          <Link href="/islem-gecmisi" className="text-[11px] text-white/45 hover:text-white">
            Tümünü gör
          </Link>
        </div>
        <div className="mt-4 space-y-1.5">
          {finance.activity.length === 0 ? (
            <p className="py-8 text-center text-xs text-white/40">Henüz kayıtlı işlem yok.</p>
          ) : (
            finance.activity.map((item) => {
              const style = ACTIVITY_STYLE[item.action] ?? ACTIVITY_STYLE.UPDATE;
              const Icon = style.icon;
              return (
                <div
                  key={item.id}
                  className="flex items-center gap-3 rounded-xl border border-white/[0.04] bg-white/[0.025] px-3 py-2.5"
                >
                  <span className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-lg", style.className)}>
                    <Icon className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] text-white/90">{item.summary}</p>
                    <p className="text-[11px] text-white/40">
                      {relativeTime(item.createdAt)} • {item.userName}
                    </p>
                  </div>
                  <span className="hidden shrink-0 text-[11px] text-white/45 sm:block">{style.label}</span>
                </div>
              );
            })
          )}
        </div>
      </Glass>
    </div>
  );
}

/* ---------- Sayfa ---------- */

export default function DashboardPage() {
  const { data: session } = useSession();
  const [days, setDays] = useState(30);
  const [tab, setTab] = useState<"ops" | "finance">("ops");
  // null: sunucu verisi olan en son ayı seçer
  const [selectedPeriod, setSelectedPeriod] = useState<Period | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ["dashboard-stats", "overview", days, selectedPeriod?.yil, selectedPeriod?.ay],
    queryFn: () => fetchOverview(days, selectedPeriod),
    placeholderData: (prev) => prev,
  });

  const shiftMonth = (delta: number) => {
    const base = selectedPeriod ?? data?.period;
    if (!base) return;
    const d = new Date(base.yil, base.ay - 1 + delta, 1);
    setSelectedPeriod({ yil: d.getFullYear(), ay: d.getMonth() + 1 });
  };
  const nowDate = new Date();
  const atCurrentMonth =
    data?.period.yil === nowDate.getFullYear() && data?.period.ay === nowDate.getMonth() + 1;

  const s = data?.stats;
  const period = data ? `${MONTHS[data.period.ay - 1]} ${data.period.yil}` : "";
  const tripChange = s ? percentChange(s.tripsThisMonth, s.tripsLastMonth) : null;
  const firstName = session?.user?.name?.split(" ")[0];
  // Saat tarayıcıda hesaplanır (sunucu UTC ile farklı olur → hydration uyuşmazlığı)
  const [greeting, setGreeting] = useState("");
  useEffect(() => {
    const hour = new Date().getHours();
    setGreeting(hour < 12 ? "Günaydın" : hour < 18 ? "İyi günler" : "İyi akşamlar");
  }, []);

  return (
    <div className="space-y-5">

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-[26px] font-semibold tracking-tight">Genel Bakış</h1>
          {data?.finance ? (
            <PillTabs
              value={tab}
              onChange={setTab}
              options={[
                { value: "ops", label: "Operasyon" },
                { value: "finance", label: "Finans" },
              ]}
            />
          ) : null}
        </div>
        <div className="flex items-center gap-3">
          <p className="hidden min-h-[1.25rem] text-[13px] text-white/50 sm:block">
            {greeting}
            {greeting && firstName ? (
              <>
                , <span className="font-semibold text-white">{firstName}</span>
              </>
            ) : null}
          </p>
          <div className="glass inline-flex items-center gap-1 rounded-full p-1">
            <button
              onClick={() => shiftMonth(-1)}
              aria-label="Önceki ay"
              className="flex h-7 w-7 items-center justify-center rounded-full text-white/60 transition-colors hover:bg-white/10 hover:text-white"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="min-w-[96px] rounded-full bg-gradient-to-r from-marka-400 to-marka-600 px-3 py-1 text-center text-[11px] font-semibold text-white shadow-[0_6px_18px_-6px_rgba(47,160,164,0.7)]">
              {period || "…"}
            </span>
            <button
              onClick={() => shiftMonth(1)}
              disabled={atCurrentMonth}
              aria-label="Sonraki ay"
              className="flex h-7 w-7 items-center justify-center rounded-full text-white/60 transition-colors hover:bg-white/10 hover:text-white disabled:pointer-events-none disabled:opacity-30"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          href="/puantaj"
          label="Toplam sefer"
          value={s ? s.tripsThisMonth.toLocaleString("tr-TR") : "—"}
          sub={
            s
              ? s.compareUntilDay
                ? `Geçen ayın ilk ${s.compareUntilDay} günü: ${s.tripsLastMonth.toLocaleString("tr-TR")} sefer`
                : `Önceki ay ${s.tripsLastMonth.toLocaleString("tr-TR")} sefer`
              : ""
          }
          chip={tripChange != null ? { text: formatPercent(tripChange), tone: tripChange >= 0 ? "green" : "red" } : undefined}
          loading={isLoading}
        />
        <StatCard
          href="/araclar"
          label="Aktif araç"
          value={s ? `${s.activeVehicles} / ${s.vehiclesTotal}` : "—"}
          sub="Bu dönemde seferi olan araçlar"
          chip={s ? { text: `${s.ownedVehicles} özmal`, tone: "violet" } : undefined}
          loading={isLoading}
        />
        <StatCard
          href="/puantaj"
          label="Puantajlar"
          value={s ? `${s.openTimesheets + s.lockedTimesheets}` : "—"}
          sub={s ? `${s.openTimesheets} açık, ${s.lockedTimesheets} kilitli` : ""}
          chip={s && s.lockedTimesheets > 0 && s.openTimesheets === 0 ? { text: "Ay kapandı", tone: "green" } : s ? { text: "Açık", tone: "neutral" } : undefined}
          loading={isLoading}
        />
        <StatCard
          href="/araclar"
          label="Evrak uyarısı"
          value={s ? `${s.expiring30 + (s.expiredDocs ?? 0)}` : "—"}
          sub={
            s?.expiredDocs
              ? `${s.expiredDocs} süresi geçmiş · ${s.expiring30} yaklaşıyor`
              : "Önümüzdeki 30 günde bitecek"
          }
          chip={
            !s
              ? undefined
              : s.expiredDocs
                ? { text: `${s.expiredDocs} süresi geçti`, tone: "red" }
                : s.expiring7 > 0
                  ? { text: `${s.expiring7} kritik`, tone: "orange" }
                  : s.expiring30 > 0
                    ? { text: "Takipte", tone: "neutral" }
                    : { text: "Sorun yok", tone: "green" }
          }
          loading={isLoading}
        />
      </div>

      {/* Sekme geçişi: yalnızca CSS giriş animasyonu (AnimatePresence çıkışı takılabiliyordu) */}
      {tab === "finance" && data?.finance ? (
          <div key="finance" className="animate-rise-in">
            <FinancePanel finance={data.finance} period={period} />
          </div>
        ) : (
          <div key="ops" className="animate-rise-in space-y-4">
            <div className="grid gap-4 lg:grid-cols-3">
              <TrendCard data={data?.trend} loading={isLoading} days={days} onDaysChange={setDays} />
              <ProjectShareCard rows={data?.projectShare} loading={isLoading} />
            </div>
            <TimesheetsCard rows={data?.timesheets} loading={isLoading} period={period} />
          </div>
        )}

      {!isLoading && !data ? (
        <Glass className="p-6 text-sm text-white/60">
          <TrendingUp className="mb-2 h-5 w-5" />
          Veriler yüklenemedi. Sayfayı yenileyin.
        </Glass>
      ) : null}
    </div>
  );
}
