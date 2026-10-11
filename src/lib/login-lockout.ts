// Giriş kilidi: aynı hesaba art arda MAX_FAILED_LOGINS hatalı şifre denemesinde
// hesap LOCK_MINUTES dakika kilitlenir. Upstash gibi harici servise ihtiyaç duymaz (DB'de tutulur).

export const MAX_FAILED_LOGINS = 5;
export const LOCK_MINUTES = 15;
export const ACCOUNT_LOCKED_ERROR = "ACCOUNT_LOCKED";

export function isAccountLocked(lockedUntil: Date | null | undefined, now = new Date()): boolean {
  return Boolean(lockedUntil && lockedUntil > now);
}

/** Hatalı denemeden sonra kullanıcıya yazılacak yeni durum */
export function stateAfterFailedLogin(failedLoginAttempts: number, now = new Date()) {
  const attempts = failedLoginAttempts + 1;
  if (attempts >= MAX_FAILED_LOGINS) {
    return { failedLoginAttempts: 0, lockedUntil: new Date(now.getTime() + LOCK_MINUTES * 60_000) };
  }
  return { failedLoginAttempts: attempts, lockedUntil: null };
}

export const MAX_VERIFICATION_ATTEMPTS = 5;
