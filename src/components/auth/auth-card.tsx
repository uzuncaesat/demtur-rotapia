"use client";

import { useRef, useState } from "react";
import { signIn } from "next-auth/react";
import { useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, ArrowRight, Eye, EyeOff, Loader2, Lock, User } from "lucide-react";
import { cn } from "@/lib/utils";
import { BRAND_NAME, RotapiaLogo } from "@/components/brand/logo";

type Mode = "login" | "signup";

const EASE = [0.65, 0, 0.35, 1] as const;
const DURATION = 0.75;

// Eğik ayraç: panelin kart içindeki konumu ve kenar eğimi.
// Giriş modunda panel sağda (sol kenarı eğik), kayıt modunda solda (sağ kenarı eğik).
const PANEL = {
  login: { left: "44%", clipPath: "polygon(6% 0%, 100% 0%, 100% 100%, 17% 100%)" },
  signup: { left: "0%", clipPath: "polygon(0% 0%, 83% 0%, 94% 100%, 0% 100%)" },
};

function GlassInput({
  icon: Icon,
  type = "text",
  trailing,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & {
  icon: React.ComponentType<{ className?: string }>;
  trailing?: React.ReactNode;
}) {
  return (
    <label className="group flex items-center gap-3 border-b border-white/20 pb-2.5 transition-colors focus-within:border-white/60">
      <Icon className="h-4 w-4 shrink-0 text-white/60 transition-colors group-focus-within:text-white" />
      <input
        type={type}
        className="w-full bg-transparent text-sm text-white placeholder:text-white/50 focus:outline-none"
        {...props}
      />
      {trailing}
    </label>
  );
}

function GlassButton({
  children,
  className,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-full border border-white/25",
        "bg-gradient-to-b from-white/15 to-white/[0.04] px-6 py-2.5 text-sm font-semibold text-white",
        "shadow-[inset_0_1px_0_rgba(255,255,255,0.25),0_8px_24px_-8px_rgba(0,0,0,0.8)]",
        "transition-all hover:border-white/45 hover:from-white/25 active:scale-[0.98]",
        "disabled:cursor-not-allowed disabled:opacity-60",
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
}

function Message({ kind, children }: { kind: "error" | "success" | "info"; children: React.ReactNode }) {
  return (
    <p
      className={cn(
        "rounded-lg border px-3 py-2 text-xs",
        kind === "error" && "border-red-400/30 bg-red-500/10 text-red-200",
        kind === "success" && "border-emerald-400/30 bg-emerald-500/10 text-emerald-200",
        kind === "info" && "border-white/15 bg-white/5 text-white/70"
      )}
    >
      {children}
    </p>
  );
}

async function postReset(payload: Record<string, string>) {
  const res = await fetch("/api/password-reset", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.error || "İşlem başarısız");
  return body as { message?: string };
}

const OTP_LENGTH = 6;

// Tek tek kutulu kod girişi: yazınca sonraki kutuya geçer, geri silince öncekine döner, yapıştırma desteklenir
function OtpInput({
  value,
  onChange,
  disabled,
  invalid,
}: {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  invalid?: boolean;
}) {
  const refs = useRef<Array<HTMLInputElement | null>>([]);
  const digits = Array.from({ length: OTP_LENGTH }, (_, i) => value[i] ?? "");

  const focus = (i: number) => refs.current[Math.max(0, Math.min(OTP_LENGTH - 1, i))]?.focus();

  const setFrom = (index: number, raw: string) => {
    const incoming = raw.replace(/\D/g, "");
    if (!incoming) return;
    const next = (value.slice(0, index) + incoming).slice(0, OTP_LENGTH);
    onChange(next);
    focus(next.length);
  };

  return (
    <div className="flex justify-between gap-2" onPaste={(e) => {
      e.preventDefault();
      onChange(e.clipboardData.getData("text").replace(/\D/g, "").slice(0, OTP_LENGTH));
    }}>
      {digits.map((d, i) => (
        <input
          key={i}
          ref={(el) => {
            refs.current[i] = el;
          }}
          type="text"
          inputMode="numeric"
          autoComplete={i === 0 ? "one-time-code" : "off"}
          aria-label={`Kodun ${i + 1}. hanesi`}
          maxLength={OTP_LENGTH}
          value={d}
          disabled={disabled}
          autoFocus={i === 0}
          onFocus={(e) => e.currentTarget.select()}
          onChange={(e) => setFrom(i, e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Backspace") {
              e.preventDefault();
              if (d) onChange(value.slice(0, i) + value.slice(i + 1));
              else if (i > 0) {
                onChange(value.slice(0, i - 1) + value.slice(i));
                focus(i - 1);
              }
            } else if (e.key === "ArrowLeft") focus(i - 1);
            else if (e.key === "ArrowRight") focus(i + 1);
          }}
          className={cn(
            "h-12 w-10 rounded-xl border bg-black/45 text-center text-xl font-semibold text-white caret-orange-400",
            "shadow-[inset_0_1px_0_rgba(255,255,255,0.08),3px_3px_0_-1px_rgba(255,90,31,0.75)]",
            "transition-all focus:-translate-y-0.5 focus:border-orange-400/70 focus:outline-none disabled:opacity-60",
            invalid ? "border-red-400/60" : "border-white/15"
          )}
        />
      ))}
    </div>
  );
}

// Şifremi unuttum: 1) e-posta → kod gönderilir  2) kod (otomatik doğrulanır)  3) yeni şifre
function ForgotPasswordForm({ onDone, onBack }: { onDone: () => void; onBack: () => void }) {
  const [step, setStep] = useState<"email" | "code" | "password">("email");
  const [email, setEmail] = useState("");
  const [kod, setKod] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resent, setResent] = useState(false);

  const requestCode = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setLoading(true);
    setError(null);
    try {
      await postReset({ action: "request", email });
      setKod("");
      setStep("code");
    } catch (err) {
      setError(err instanceof Error ? err.message : "İşlem başarısız");
    } finally {
      setLoading(false);
    }
  };

  const verify = async (code: string) => {
    setLoading(true);
    setError(null);
    try {
      await postReset({ action: "verify", email, kod: code });
      setStep("password");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Kod doğrulanamadı");
      setKod("");
    } finally {
      setLoading(false);
    }
  };

  const changeCode = (code: string) => {
    setKod(code);
    setError(null);
    if (code.length === OTP_LENGTH && !loading) void verify(code);
  };

  const confirm = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const form = new FormData(e.currentTarget);
    try {
      await postReset({
        action: "confirm",
        email,
        kod,
        yeniSifre: String(form.get("yeniSifre") ?? ""),
        yeniSifreTekrar: String(form.get("yeniSifreTekrar") ?? ""),
      });
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : "İşlem başarısız");
    } finally {
      setLoading(false);
    }
  };

  const backLink = (
    <button type="button" onClick={onBack} className="inline-flex items-center gap-1.5 text-xs text-white/60 hover:text-white">
      <ArrowLeft className="h-3.5 w-3.5" /> Girişe dön
    </button>
  );

  if (step === "code") {
    return (
      <div className="w-full max-w-[17rem] space-y-6 text-center">
        <div className="space-y-2">
          <h1 className="text-[1.6rem] font-bold tracking-tight text-white">Kodu doğrulayalım</h1>
          <p className="text-xs leading-relaxed text-white/60">
            <span className="text-white/85">{email}</span> adresine 6 haneli bir kod gönderdik.
            Girdiğinizde otomatik doğrulanır.
          </p>
        </div>
        <OtpInput value={kod} onChange={changeCode} disabled={loading} invalid={Boolean(error)} />
        <div className="min-h-[2.25rem]">
          {loading ? (
            <Loader2 className="mx-auto h-4 w-4 animate-spin text-white/70" />
          ) : error ? (
            <Message kind="error">{error}</Message>
          ) : resent ? (
            <p className="text-xs text-emerald-300/80">Yeni kod gönderildi.</p>
          ) : null}
        </div>
        <p className="text-xs text-white/50">
          Kod gelmedi mi? Gereksiz klasörüne bakın ya da{" "}
          <button
            type="button"
            disabled={loading}
            onClick={async () => {
              await requestCode();
              setResent(true);
            }}
            className="font-semibold text-white hover:underline"
          >
            Yeniden gönder
          </button>
        </p>
        <div className="flex justify-center">{backLink}</div>
      </div>
    );
  }

  if (step === "password") {
    return (
      <form onSubmit={confirm} className="w-full max-w-[17rem] space-y-5">
        <div className="space-y-2">
          <h1 className="text-[1.6rem] font-bold tracking-tight text-white">Yeni şifre</h1>
          <p className="text-xs text-white/60">Kod doğrulandı. Yeni şifrenizi belirleyin.</p>
        </div>
        {/* Şifre yöneticileri yeni şifreyi doğru hesaba kaydetsin */}
        <input type="email" name="username" autoComplete="username" value={email} readOnly hidden />
        <GlassInput icon={Lock} name="yeniSifre" type="password" placeholder="Yeni şifre" autoComplete="new-password" autoFocus required />
        <GlassInput
          icon={Lock}
          name="yeniSifreTekrar"
          type="password"
          placeholder="Yeni şifre (tekrar)"
          autoComplete="new-password"
          required
        />
        <p className="text-[11px] text-white/45">En az 10 karakter, harf ve rakam içermeli.</p>
        {error ? <Message kind="error">{error}</Message> : null}
        <GlassButton type="submit" className="w-full py-3" disabled={loading}>
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          {loading ? "Kaydediliyor…" : "Şifreyi değiştir"}
        </GlassButton>
        {backLink}
      </form>
    );
  }

  return (
    <form onSubmit={requestCode} className="w-full max-w-[17rem] space-y-6">
      <h1 className="text-[1.75rem] font-bold tracking-tight text-white">Şifre Sıfırla</h1>
      <p className="text-xs text-white/60">Hesabınızın e-postasını girin; size 6 haneli bir kod gönderelim.</p>
      <GlassInput
        icon={User}
        type="email"
        placeholder="E-posta"
        autoComplete="email"
        required
        value={email}
        onChange={(e) => setEmail(e.target.value)}
      />
      {error ? <Message kind="error">{error}</Message> : null}
      <GlassButton type="submit" className="w-full py-3" disabled={loading}>
        {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
        {loading ? "Gönderiliyor…" : "Kod gönder"}
      </GlassButton>
      {backLink}
    </form>
  );
}

function LoginForm({ onSwitch, notice }: { onSwitch: () => void; notice: string | null }) {
  const router = useRouter();
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [forgot, setForgot] = useState(false);
  const [resetDone, setResetDone] = useState(false);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const form = new FormData(e.currentTarget);
    try {
      const result = await signIn("credentials", {
        email: form.get("email") as string,
        password: form.get("password") as string,
        redirect: false,
      });
      if (result?.error === "ACCOUNT_LOCKED") {
        setError("Çok fazla hatalı deneme yapıldı. Hesap 15 dakika kilitlendi, daha sonra tekrar deneyin.");
      } else if (result?.error) {
        setError("E-posta veya şifre hatalı");
      } else {
        router.push("/");
        router.refresh();
      }
    } catch {
      setError("Bir hata oluştu");
    } finally {
      setLoading(false);
    }
  };

  if (forgot) {
    return (
      <ForgotPasswordForm
        onBack={() => setForgot(false)}
        onDone={() => {
          setForgot(false);
          setResetDone(true);
          setError(null);
        }}
      />
    );
  }

  return (
    <form onSubmit={handleSubmit} className="w-full max-w-[17rem] space-y-6">
      <h1 className="text-[1.75rem] font-bold tracking-tight text-white">Giriş Yap</h1>
      <div className="space-y-5">
        <GlassInput icon={User} name="email" type="email" placeholder="E-posta" autoComplete="email" required />
        <GlassInput
          icon={Lock}
          name="password"
          type={showPassword ? "text" : "password"}
          placeholder="Şifre"
          autoComplete="current-password"
          required
          trailing={
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              className="text-white/50 transition-colors hover:text-white"
              aria-label={showPassword ? "Şifreyi gizle" : "Şifreyi göster"}
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          }
        />
      </div>

      {resetDone ? (
        <Message kind="success">Şifreniz değiştirildi. Yeni şifrenizle giriş yapabilirsiniz.</Message>
      ) : notice ? (
        <Message kind="success">{notice}</Message>
      ) : null}
      {error ? <Message kind="error">{error}</Message> : null}

      <GlassButton type="submit" className="w-full py-3" disabled={loading}>
        {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
        {loading ? "Giriş yapılıyor…" : "Giriş Yap"}
      </GlassButton>

      <div className="space-y-1.5 text-center text-xs text-white/60">
        <p>
          Hesabınız yok mu?{" "}
          <button type="button" onClick={onSwitch} className="font-semibold text-white underline underline-offset-2">
            Kayıt Ol
          </button>
        </p>
        <button type="button" onClick={() => setForgot(true)} className="text-white/50 hover:text-white/80">
          Şifrenizi mi unuttunuz?
        </button>
        <p>
          <a href="/kvkk" className="text-[11px] text-white/40 underline-offset-2 hover:text-white/70 hover:underline">
            KVKK Aydınlatma Metni
          </a>
        </p>
      </div>
    </form>
  );
}

// Public kayıt yok (müşteri başına ayrı kurulum): hesapları firma yöneticisi açar
function SignupInfo({ onSwitch }: { onSwitch: () => void }) {
  return (
    <div className="w-full max-w-[17rem] space-y-6">
      <h1 className="text-[1.75rem] font-bold tracking-tight text-white">Hesap Oluştur</h1>
      <Message kind="info">
        {BRAND_NAME} hesapları firmanızın yöneticisi tarafından açılır. Erişim için firma yöneticinize başvurun.
      </Message>
      <GlassButton type="button" onClick={onSwitch} className="w-full py-3">
        Giriş ekranına dön
      </GlassButton>
      <p className="text-center text-xs text-white/60">
        Zaten hesabınız var mı?{" "}
        <button type="button" onClick={onSwitch} className="font-semibold text-white underline underline-offset-2">
          Giriş Yap
        </button>
      </p>
    </div>
  );
}

function PanelContent({ mode, onSwitch }: { mode: Mode; onSwitch: () => void }) {
  const isLogin = mode === "login";
  return (
    <motion.div
      key={mode}
      initial={{ opacity: 0, x: isLogin ? 40 : -40 }}
      animate={{ opacity: 1, x: 0, transition: { delay: DURATION * 0.45, duration: 0.45, ease: EASE } }}
      exit={{ opacity: 0, x: isLogin ? -40 : 40, transition: { duration: 0.25 } }}
      className={cn(
        "absolute inset-y-0 flex w-[82%] flex-col justify-center gap-5",
        isLogin ? "right-0 pl-[22%] pr-10" : "left-0 pl-14 pr-[14%]"
      )}
    >
      <h2 className="text-[2.1rem] font-extrabold uppercase leading-[1.05] tracking-tight text-white">
        {isLogin ? (
          <>
            Merhaba,
            <br />
            Hoş Geldin!
          </>
        ) : (
          <>
            Tekrar
            <br />
            Hoş Geldin!
          </>
        )}
      </h2>
      <p className="max-w-[15rem] text-sm leading-relaxed text-white/75">
        {isLogin
          ? `Bilgilerinizi girin ve ${BRAND_NAME} ile yolculuğunuza başlayın.`
          : "Zaten üye misiniz? Bilgilerinizle giriş yapın."}
      </p>
      <div>
        <GlassButton type="button" onClick={onSwitch} className="px-5 py-2">
          {isLogin ? "Hesap Oluştur" : "Giriş Yap"} <ArrowRight className="h-3.5 w-3.5" />
        </GlassButton>
      </div>
    </motion.div>
  );
}

export function AuthCard() {
  const searchParams = useSearchParams();
  const [mode, setMode] = useState<Mode>(searchParams.get("mode") === "signup" ? "signup" : "login");

  const isLogin = mode === "login";
  const toggle = () => setMode((m) => (m === "login" ? "signup" : "login"));

  const formTransition = { duration: DURATION * 0.6, ease: EASE };

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#050506] px-4 py-10">
      {/* Arka plan: kırık siyah karolar + yavaş hareket */}
      <motion.div
        aria-hidden
        className="absolute inset-[-4%] bg-cover bg-center"
        style={{ backgroundImage: "url(/auth-bg.svg)" }}
        initial={{ scale: 1.08, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ duration: 1.6, ease: "easeOut" }}
      />
      <div aria-hidden className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_30%,rgba(0,0,0,0.55)_100%)]" />

      {/* Kart */}
      <div className="relative flex w-full max-w-[47rem] flex-col items-center gap-6">
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, ease: EASE }}
      >
        <RotapiaLogo markClassName="h-10 w-10 drop-shadow-[0_10px_24px_rgba(255,90,31,0.45)]" textClassName="text-2xl" />
      </motion.div>
      <motion.div
        initial={{ opacity: 0, y: 24, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.8, ease: EASE, delay: 0.15 }}
        className={cn(
          "relative w-full max-w-[47rem] overflow-hidden rounded-[1.75rem]",
          "border border-white/15 bg-white/[0.06] shadow-[0_30px_80px_-20px_rgba(0,0,0,0.9)] backdrop-blur-2xl",
          "md:h-[28rem]"
        )}
      >
        {/* Cam yüzeyde hafif ışık yansıması */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-[linear-gradient(115deg,rgba(255,255,255,0.10)_0%,transparent_35%,transparent_60%,rgba(255,255,255,0.05)_100%)]"
        />

        {/* Masaüstü: kayan eğik panel + iki form */}
        <div className="relative hidden h-full md:block">
          <motion.div
            className="absolute inset-y-0 left-0 flex w-1/2 items-center justify-center px-12"
            animate={{ opacity: isLogin ? 1 : 0, x: isLogin ? 0 : -60 }}
            transition={formTransition}
            style={{ pointerEvents: isLogin ? "auto" : "none" }}
            aria-hidden={!isLogin}
          >
            <LoginForm onSwitch={toggle} notice={null} />
          </motion.div>

          <motion.div
            className="absolute inset-y-0 right-0 flex w-1/2 items-center justify-center px-12"
            initial={false}
            animate={{ opacity: isLogin ? 0 : 1, x: isLogin ? 60 : 0 }}
            transition={formTransition}
            style={{ pointerEvents: isLogin ? "none" : "auto" }}
            aria-hidden={isLogin}
          >
            <SignupInfo onSwitch={toggle} />
          </motion.div>

          {/* drop-shadow, clip-path ile kesilen kenarı takip eder → eğik parlak ayraç çizgisi */}
          <motion.div
            className="pointer-events-none absolute inset-y-0 w-[56%] [filter:drop-shadow(-1px_0_0_rgba(255,255,255,0.35))_drop-shadow(1px_0_0_rgba(255,255,255,0.35))]"
            initial={false}
            animate={{ left: PANEL[mode].left }}
            transition={{ duration: DURATION, ease: EASE }}
          >
            <motion.div
              className="pointer-events-auto absolute inset-0 bg-gradient-to-br from-white/[0.13] via-white/[0.07] to-white/[0.03] backdrop-blur-xl"
              initial={false}
              animate={{ clipPath: PANEL[mode].clipPath }}
              transition={{ duration: DURATION, ease: EASE }}
            >
              <AnimatePresence initial={false}>
                <PanelContent mode={mode} onSwitch={toggle} />
              </AnimatePresence>
            </motion.div>
          </motion.div>
        </div>

        {/* Mobil: tek form, yumuşak geçiş */}
        <div className="relative flex min-h-[30rem] items-center justify-center px-8 py-12 md:hidden">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={mode}
              initial={{ opacity: 0, x: isLogin ? -30 : 30 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: isLogin ? 30 : -30 }}
              transition={{ duration: 0.35, ease: EASE }}
              className="flex w-full justify-center"
            >
              {isLogin ? (
                <LoginForm onSwitch={toggle} notice={null} />
              ) : (
                <SignupInfo onSwitch={toggle} />
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      </motion.div>
      </div>
    </div>
  );
}
