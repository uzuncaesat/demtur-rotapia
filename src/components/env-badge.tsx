// Canlı dışındaki ortamlarda köşede ortam rozeti (canlıyla karıştırılmasın).
// Vercel, NEXT_PUBLIC_VERCEL_ENV'i otomatik verir: "production" | "preview" | "development".
export function EnvBadge() {
  const vercelEnv = process.env.NEXT_PUBLIC_VERCEL_ENV;
  const label =
    vercelEnv === "preview"
      ? "STAGING"
      : !vercelEnv && process.env.NODE_ENV === "development"
      ? "GELİŞTİRME"
      : null;
  if (!label) return null;

  return (
    <div
      aria-hidden
      className="pointer-events-none fixed bottom-3 right-3 z-[100] rounded-full border border-amber-300/40 bg-[repeating-linear-gradient(135deg,rgba(245,158,11,0.9)_0_8px,rgba(180,83,9,0.9)_8px_16px)] px-3 py-1 text-[11px] font-bold tracking-wider text-black shadow-[0_8px_24px_-8px_rgba(245,158,11,0.7)]"
    >
      {label}
    </div>
  );
}
