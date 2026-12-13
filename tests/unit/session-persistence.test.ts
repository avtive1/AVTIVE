import { afterEach, describe, expect, it, vi } from "vitest";
import {
  applySessionPersistenceCookieOptions,
  isSessionOnlyModeFromCookies,
  parseDocumentCookies,
  serializeBrowserCookie,
  SESSION_MODE_COOKIE_NAME,
  SESSION_ONLY_VALUE,
  setBrowserSessionMode,
} from "@/lib/supabase/session-persistence";

describe("Keep me logged in — session vs persistent cookie persistence", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("detects session-only mode strictly from the avtive_session_mode cookie", () => {
    expect(isSessionOnlyModeFromCookies([])).toBe(false);
    expect(
      isSessionOnlyModeFromCookies([
        { name: "sb-proj-auth-token", value: "abc" },
      ])
    ).toBe(false);
    expect(
      isSessionOnlyModeFromCookies([
        { name: SESSION_MODE_COOKIE_NAME, value: SESSION_ONLY_VALUE },
      ])
    ).toBe(true);
  });

  it("strips maxAge and expires when session-only mode is active, while keeping persistent cookies when keepLoggedIn is true", () => {
    const futureExpiry = new Date(Date.now() + 3600_000);
    const persistent = applySessionPersistenceCookieOptions(
      "token-value",
      { path: "/", maxAge: 34_560_000, expires: futureExpiry, sameSite: "lax" },
      false
    );
    expect(persistent.maxAge).toBe(34_560_000);
    expect(persistent.expires).toBe(futureExpiry);

    const sessionOnly = applySessionPersistenceCookieOptions(
      "token-value",
      { path: "/", maxAge: 34_560_000, expires: futureExpiry, sameSite: "lax" },
      true
    );
    expect(sessionOnly.maxAge).toBeUndefined();
    expect(sessionOnly.expires).toBeUndefined();
    expect(sessionOnly.path).toBe("/");
    expect(sessionOnly.sameSite).toBe("lax");
  });

  it("preserves cookie deletion options (maxAge=0 or empty value) even in session-only mode", () => {
    const byZeroMaxAge = applySessionPersistenceCookieOptions(
      "old",
      { path: "/", maxAge: 0 },
      true
    );
    expect(byZeroMaxAge.maxAge).toBe(0);

    const byEmptyValue = applySessionPersistenceCookieOptions(
      "",
      { path: "/", maxAge: 0 },
      true
    );
    expect(byEmptyValue.maxAge).toBe(0);
  });

  it("serializes session cookies without Max-Age/Expires and clears marker when keepLoggedIn=true", () => {
    const writes: string[] = [];
    vi.stubGlobal("window", { location: { protocol: "https:" } });
    vi.stubGlobal("document", {
      get cookie() {
        return "";
      },
      set cookie(val: string) {
        writes.push(val);
      },
    });

    setBrowserSessionMode(false);
    expect(writes[0]).toContain(`${SESSION_MODE_COOKIE_NAME}=${SESSION_ONLY_VALUE}`);
    expect(writes[0]).not.toContain("Max-Age=");
    expect(writes[0]).not.toContain("Expires=");
    expect(writes[0]).toContain("SameSite=Lax");
    expect(writes[0]).toContain("Secure");

    setBrowserSessionMode(true);
    expect(writes[1]).toContain(`${SESSION_MODE_COOKIE_NAME}=;`);
    expect(writes[1]).toContain("Max-Age=0");
  });

  it("round-trips cookie parsing and serialization cleanly", () => {
    const serialized = serializeBrowserCookie("sb-test-auth-token", "a=b+c", {
      path: "/",
      sameSite: "lax",
    });
    expect(serialized).toContain("sb-test-auth-token=a%3Db%2Bc");
    const parsed = parseDocumentCookies(
      `foo=bar; ${SESSION_MODE_COOKIE_NAME}=${SESSION_ONLY_VALUE}; sb-test-auth-token=a%3Db%2Bc`
    );
    expect(parsed).toEqual([
      { name: "foo", value: "bar" },
      { name: SESSION_MODE_COOKIE_NAME, value: SESSION_ONLY_VALUE },
      { name: "sb-test-auth-token", value: "a=b+c" },
    ]);
  });
});
