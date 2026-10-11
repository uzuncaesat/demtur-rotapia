import { describe, expect, it } from "vitest";
import { isAccountLocked, LOCK_MINUTES, MAX_FAILED_LOGINS, stateAfterFailedLogin } from "./login-lockout";

describe("login-lockout", () => {
  const now = new Date("2026-10-11T10:00:00Z");

  it("eşiğe kadar sayacı artırır, kilitlemez", () => {
    expect(stateAfterFailedLogin(0, now)).toEqual({ failedLoginAttempts: 1, lockedUntil: null });
    expect(stateAfterFailedLogin(MAX_FAILED_LOGINS - 2, now).lockedUntil).toBeNull();
  });

  it(`${MAX_FAILED_LOGINS}. hatalı denemede ${LOCK_MINUTES} dakika kilitler ve sayacı sıfırlar`, () => {
    const state = stateAfterFailedLogin(MAX_FAILED_LOGINS - 1, now);
    expect(state.failedLoginAttempts).toBe(0);
    expect(state.lockedUntil!.getTime() - now.getTime()).toBe(LOCK_MINUTES * 60_000);
  });

  it("kilit süresi dolunca hesap açılır", () => {
    const lockedUntil = new Date(now.getTime() + 60_000);
    expect(isAccountLocked(lockedUntil, now)).toBe(true);
    expect(isAccountLocked(lockedUntil, new Date(now.getTime() + 120_000))).toBe(false);
    expect(isAccountLocked(null, now)).toBe(false);
  });
});
