import { expect, test } from "@playwright/test";

const RESPONSIVE_VIEWPORTS = [
  { name: "320px", width: 320, height: 640 },
  { name: "360px", width: 360, height: 800 },
  { name: "375px", width: 375, height: 812 },
  { name: "390px", width: 390, height: 844 },
  { name: "430px", width: 430, height: 932 },
  { name: "768px", width: 768, height: 1024 },
  { name: "1024px", width: 1024, height: 768 },
  { name: "1280px", width: 1280, height: 800 },
  { name: "1366px", width: 1366, height: 768 },
  { name: "1440px", width: 1440, height: 900 },
  { name: "1600px", width: 1600, height: 900 },
  { name: "1920px", width: 1920, height: 1080 },
] as const;

const ZOOM_LEVELS = [80, 90, 100, 110, 125, 150, 175, 200] as const;

const PUBLIC_AUTH_ROUTES = [
  { path: "/", heading: /Avtive helps you collect and share/i },
  { path: "/signup", heading: /Avtive helps you collect and share/i },
  { path: "/register", heading: /Create a new account/i },
  { path: "/login", heading: /Login to your account/i },
  { path: "/forgot-password", heading: /Reset Password/i },
] as const;

test.describe("Public, One-Account Auth & Workspace Invite Smoke Flows", () => {
  test("home page presents one Avtive account flow (no Team vs Self radio gate) and navigates to register/login", async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/", { waitUntil: "networkidle" });
    await expect(
      page.getByRole("heading", { name: /Avtive helps you collect and share/i })
    ).toBeVisible();
    // Legacy My Team / My Self account-type selector must be removed
    await expect(page.getByRole("radio")).toHaveCount(0);
    // Original Avtive hand artwork must load cleanly on the Welcome Back screen
    const handArtworkImgs = page.locator('[data-testid="welcome-hand-artwork"] img');
    await expect(handArtworkImgs).toHaveCount(2);
    const loadedWidths = await handArtworkImgs.evaluateAll((els) =>
      els.map((el) => (el as HTMLImageElement).naturalWidth)
    );
    expect(loadedWidths.every((w) => w > 0)).toBe(true);
    await expect(page.getByRole("link", { name: /Create Account/i })).toBeVisible();
    await expect(page.getByRole("link", { name: /^Login$/i })).toBeVisible();

    await page.getByRole("link", { name: /^Login$/i }).click();
    await expect(page).toHaveURL(/\/login$/);
    await expect(
      page.getByRole("heading", { name: /Login to your account/i })
    ).toBeVisible();
    expect(pageErrors).toEqual([]);
  });

  test("Welcome Back -> Create Account -> My Team / My Self -> Register preserves selection and Back navigation", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/", { waitUntil: "networkidle" });

    // Create Account routes to Figma PDF Page 18 My Team / My Self screen
    await page.getByRole("link", { name: /Create Account/i }).click();
    await expect(page).toHaveURL(/\/signup$/);
    await expect(page.getByText(/Who will be using Avtive\?/i)).toBeVisible();

    const teamRadio = page.getByRole("radio", { name: /My Team/i });
    const selfRadio = page.getByRole("radio", { name: /My Self/i });
    await expect(teamRadio).toBeVisible();
    await expect(selfRadio).toBeVisible();
    // Figma reference defaults to My Self selected initially
    await expect(selfRadio).toHaveAttribute("aria-checked", "true");
    await expect(teamRadio).toHaveAttribute("aria-checked", "false");

    // Selecting My Team updates active state
    await teamRadio.click();
    await expect(teamRadio).toHaveAttribute("aria-checked", "true");
    await expect(selfRadio).toHaveAttribute("aria-checked", "false");

    // Get Started carries accountType=team into /register
    await page.getByRole("button", { name: /^Get Started$/i }).click();
    await expect(page).toHaveURL(/\/register\?accountType=team$/);
    await expect(page.getByText(/Selected:\s*My Team/i)).toBeVisible();

    // Direct /register revisit preserves prior Team selection without silently losing it
    await page.goto("/register", { waitUntil: "networkidle" });
    await expect(page.getByText(/Selected:\s*My Team/i)).toBeVisible();

    // Real Back navigation from / -> /signup -> /register -> Back -> /signup -> Back -> /
    await page.goto("/", { waitUntil: "networkidle" });
    await page.getByRole("link", { name: /Create Account/i }).click();
    await expect(page).toHaveURL(/\/signup$/);
    await expect(
      page.getByRole("radio", { name: /My Team/i })
    ).toHaveAttribute("aria-checked", "true");
    await page.getByRole("button", { name: /^Get Started$/i }).click();
    await expect(page).toHaveURL(/\/register\?accountType=team$/);

    await page.getByRole("button", { name: /^Back$/i }).click();
    await expect(page).toHaveURL(/\/signup$/);
    await expect(
      page.getByRole("radio", { name: /My Team/i })
    ).toHaveAttribute("aria-checked", "true");

    await page.getByRole("button", { name: /^Back$/i }).click();
    await expect(page).toHaveURL(/\/$/);

    // Already have an account? Login on /signup bypasses selection cleanly
    await page.goto("/signup", { waitUntil: "networkidle" });
    await page.getByRole("link", { name: /^Login$/i }).click();
    await expect(page).toHaveURL(/\/login$/);
  });

  test("registration page validates required fields and password policy (including lowercase) locally", async ({
    page,
  }) => {
    await page.goto("/register");
    await expect(
      page.getByRole("heading", { name: /Create a new account/i })
    ).toBeVisible();

    await page.getByRole("button", { name: /^Register$/i }).click();
    await expect(page.getByText(/full name/i).first()).toBeVisible();

    await page.getByLabel(/Full Name/i).fill("QA Tester");
    await page.getByLabel(/Email Address/i).fill("qa-tester@example.com");
    await page.getByLabel(/^Password/i).fill("PASSWORD123");
    await page.getByRole("button", { name: /^Register$/i }).click();
    await expect(
      page.getByText(/Password must contain at least 1 lowercase letter\./i)
    ).toBeVisible();
  });

  test("registration rejects non-deliverable Null MX domain (abcemail.com) inline before signup", async ({
    page,
  }) => {
    await page.goto("/register");
    await page.getByLabel(/Full Name/i).fill("QA Tester");
    await page.getByLabel(/Email Address/i).fill("qa.tester@abcemail.com");
    await page.getByLabel(/^Password/i).fill("ValidPass123");
    await page.getByRole("button", { name: /^Register$/i }).click();

    await expect(
      page.getByText(/does not accept incoming email|cannot receive email|domain/i).first()
    ).toBeVisible({ timeout: 15_000 });
    await expect(page).toHaveURL(/\/register/);
  });

  test("standardized ISO 639-1 language selector is searchable across auth pages", async ({
    page,
  }) => {
    await page.goto("/login");
    await page.getByRole("button", { name: /Select language/i }).click();
    const search = page.getByRole("searchbox", { name: /Search languages/i });
    await expect(search).toBeVisible();
    await search.fill("Urdu");
    await expect(page.getByRole("option", { name: /Urdu/i }).first()).toBeVisible();
  });

  test("public workspace invite link renders gracefully without forcing immediate login redirect", async ({
    page,
  }) => {
    const res = await page.goto("/workspaces/invite/sample-invite-token-12345678");
    expect(res?.status()).toBe(200);
    await expect(page).toHaveURL(/\/workspaces\/invite\/sample-invite-token-12345678$/);
    await expect(
      page.getByRole("heading", { name: /Invitation Unavailable/i })
    ).toBeVisible();
  });

  test("protected route redirect preserves ?next= across login, signup, and register navigation", async ({
    page,
  }) => {
    await page.goto("/contacts");
    await expect(page).toHaveURL(/\/login\?next=%2Fcontacts/);
    await page.getByRole("link", { name: /Register/i }).click();
    await expect(page).toHaveURL(/\/signup\?next=%2Fcontacts/);
    await page.getByRole("button", { name: /^Get Started$/i }).click();
    await expect(page).toHaveURL(/\/register\?accountType=self&next=%2Fcontacts/);
  });

  test("verify-email persists resend cooldown across full page reload", async ({
    page,
  }) => {
    await page.goto("/verify-email?email=cooldown-qa%40avtive.app");
    const futureExpiry = Date.now() + 45_000;
    await page.evaluate(
      ([key, val]) => {
        window.localStorage.setItem(key, String(val));
      },
      ["avtive_otp_resend_until:cooldown-qa@avtive.app", futureExpiry] as const
    );

    await page.reload();
    await expect(
      page.getByRole("button", { name: /Resend code \(\d+s\)/i })
    ).toBeDisabled();
  });

  test("verify-email uses honest copy, survives browser refresh, and recovers missing email", async ({
    page,
  }) => {
    await page.goto("/verify-email?email=qa-user%40example.com");
    await expect(
      page.getByRole("heading", { name: /Enter Verification Code/i })
    ).toBeVisible();
    await expect(
      page.getByText(/verification code has been requested for/i)
    ).toBeVisible();
    await expect(page.getByText(/qa-user@example\.com/i)).toBeVisible();
    await expect(
      page.getByRole("link", { name: /Register with a different address/i })
    ).toBeVisible();

    await page.goto("/verify-email");
    await expect(page.getByLabel(/Registered Email Address/i)).toHaveValue(
      "qa-user@example.com"
    );
  });

  test("suspended account screen renders cleanly with support guidance", async ({
    page,
  }) => {
    const res = await page.goto("/suspended");
    expect(res?.status()).toBe(200);
    await expect(
      page.getByRole("heading", { name: /Account Suspended/i })
    ).toBeVisible();
    await expect(page.getByText(/support@avtive\.app/i)).toBeVisible();
  });

  test("login page renders Keep me logged in checkbox and validates empty submit", async ({
    page,
  }) => {
    await page.goto("/login");
    const keepLoggedIn = page.getByRole("checkbox", {
      name: /Keep me logged in/i,
    });
    await expect(keepLoggedIn).toBeVisible();
    await expect(keepLoggedIn).toHaveAttribute("aria-checked", "false");
    await keepLoggedIn.click();
    await expect(keepLoggedIn).toHaveAttribute("aria-checked", "true");

    await page.getByRole("button", { name: /^Login$/i }).click();
    await expect(page.getByText(/Email address is required\./i)).toBeVisible();
    await expect(page.getByText(/Please enter your password\./i)).toBeVisible();

    await page.getByLabel(/Email Address/i).fill("not-an-email");
    await page.getByRole("button", { name: /^Login$/i }).click();
    await expect(page.getByText(/^Incorrect Email$/i)).toBeVisible();
  });

  test("forgot password page renders publicly and validates email", async ({
    page,
  }) => {
    await page.goto("/forgot-password");
    await expect(
      page.getByRole("heading", { name: /Reset Password/i })
    ).toBeVisible();
    await page.getByRole("button", { name: /Reset Password/i }).click();
    await expect(
      page.getByText(/Please enter your email address\./i)
    ).toBeVisible();
  });

  test("protected workspace routes redirect unauthenticated users to /login", async ({
    page,
  }) => {
    const protectedPaths = [
      "/dashboard",
      "/profile",
      "/settings",
      "/settings/notifications",
      "/sharing/qr-code",
      "/leads/capture",
      "/contacts",
      "/workspaces",
      "/recommendations",
      "/verification",
      "/exports",
      "/support",
      "/account",
      "/admin",
    ];

    for (const target of protectedPaths) {
      await page.goto(target);
      await expect(page).toHaveURL(/\/login/);
    }
  });

  test("invalid public recommendation token renders a graceful unavailable state without 500", async ({
    page,
  }) => {
    const response = await page.goto("/r/invalid-recommendation-token-qa-check");
    expect(response?.status()).toBe(200);
    await expect(
      page.getByRole("heading", { name: /Recommendation Link Unavailable/i })
    ).toBeVisible();
  });

  test("unknown public digital card returns HTTP 404 cleanly", async ({
    page,
  }) => {
    const response = await page.goto("/p/nonexistent-card-qa-check-9999");
    expect(response?.status()).toBe(404);
  });
});

test.describe("Multi-Viewport Responsive Smoke Suite (320px–1920px)", () => {
  for (const vp of RESPONSIVE_VIEWPORTS) {
    test(`no horizontal overflow or broken images at ${vp.name}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });

      for (const route of PUBLIC_AUTH_ROUTES) {
        const pageErrors: string[] = [];
        page.on("pageerror", (err) => pageErrors.push(err.message));

        const res = await page.goto(route.path, { waitUntil: "networkidle" });
        expect(res?.status()).toBe(200);
        await expect(
          page.getByRole("heading", { name: route.heading })
        ).toBeVisible();

        const metrics = await page.evaluate(() => {
          const doc = document.documentElement;
          const imgs = Array.from(document.querySelectorAll("img"));
          const brokenImgs = imgs
            .filter((img) => !img.complete || img.naturalWidth === 0)
            .map((img) => img.getAttribute("src") || "unknown");
          return {
            scrollWidth: doc.scrollWidth,
            innerWidth: window.innerWidth,
            brokenImgs,
          };
        });

        expect(
          metrics.scrollWidth,
          `${route.path} overflowed horizontally at ${vp.name}`
        ).toBeLessThanOrEqual(metrics.innerWidth);
        expect(
          metrics.brokenImgs,
          `${route.path} has broken images at ${vp.name}`
        ).toEqual([]);
        expect(pageErrors).toEqual([]);
      }
    });
  }
});

test.describe("Browser Zoom Verification Suite (80%–200% real browser zoom on 1440×900 desktop)", () => {
  for (const zoomPct of ZOOM_LEVELS) {
    test(`no horizontal overflow and controls remain accessible at ${zoomPct}% desktop browser zoom`, async ({
      browser,
      baseURL,
    }) => {
      // Create a dedicated context with exact inverse CSS viewport + deviceScaleFactor
      // matching Chrome's real desktop browser zoom engine on a 1440×900 screen, and
      // explicitly verify window.innerWidth & devicePixelRatio before checking overflow.
      const scale = zoomPct / 100;
      const effectiveWidth = Math.round(1440 / scale);
      const effectiveHeight = Math.round(900 / scale);
      const ctx = await browser.newContext({
        baseURL,
        viewport: { width: effectiveWidth, height: effectiveHeight },
        deviceScaleFactor: scale,
      });
      const page = await ctx.newPage();

      try {
        for (const route of PUBLIC_AUTH_ROUTES) {
          await page.goto(route.path, { waitUntil: "networkidle" });
          await expect(
            page.getByRole("heading", { name: route.heading })
          ).toBeVisible();
          const metrics = await page.evaluate(() => ({
            innerWidth: window.innerWidth,
            dpr: window.devicePixelRatio,
            overflow: document.documentElement.scrollWidth - window.innerWidth,
          }));
          expect(metrics.innerWidth).toBe(effectiveWidth);
          expect(metrics.dpr).toBeCloseTo(scale, 2);
          expect(
            metrics.overflow,
            `${route.path} overflowed at ${zoomPct}% browser zoom (${effectiveWidth}×${effectiveHeight} CSS px @ ${scale}x)`
          ).toBeLessThanOrEqual(0);
        }
      } finally {
        await ctx.close();
      }
    });
  }
});

const e2eEmail = process.env.E2E_TEST_EMAIL?.trim();
const e2ePassword = process.env.E2E_TEST_PASSWORD?.trim();

test.describe("Authenticated Workspace, Onboarding, Free-Beta & Zoom E2E (BLOCKED when E2E_TEST_EMAIL/PASSWORD unset)", () => {
  test.skip(
    !e2eEmail || !e2ePassword,
    "BLOCKED (not PASS): Set dedicated non-production E2E_TEST_EMAIL and E2E_TEST_PASSWORD to execute live authenticated onboarding, Personal/Team workspace switching, and dashboard zoom E2E."
  );

  test("signs in and verifies Dashboard, Onboarding Style/Card, Free-Beta Settings, Sharing, Workspaces, and real browser zoom", async ({
    page,
  }) => {
    await page.goto("/login");
    await page.getByLabel(/Email Address/i).fill(e2eEmail!);
    await page.getByLabel(/^Password/i).fill(e2ePassword!);
    await page.getByRole("button", { name: /^Login$/i }).click();
    await page.waitForURL(/\/(dashboard|onboarding)/, { timeout: 20_000 });

    const workspaceRoutes = [
      "/dashboard",
      "/onboarding/style",
      "/onboarding/card",
      "/profile",
      "/settings",
      "/sharing/qr-code",
      "/leads/follow-up-email",
      "/workspaces",
      "/contacts",
    ];

    // Confirm Free-Beta themes show zero commercial Lock badges in Settings
    await page.goto("/settings", { waitUntil: "networkidle" });
    await expect(page.getByText(/upgrade required/i)).toHaveCount(0);

    for (const vp of [
      { width: 390, height: 844 },
      { width: 768, height: 1024 },
      { width: 1440, height: 900 },
      { width: 1600, height: 900 },
      { width: 1920, height: 1080 },
    ]) {
      await page.setViewportSize(vp);
      for (const route of workspaceRoutes) {
        await page.goto(route, { waitUntil: "networkidle" });
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth
        );
        expect(overflow, `${route} overflowed at ${vp.width}px`).toBeLessThanOrEqual(0);
      }
    }

    const cdp = await page.context().newCDPSession(page);
    for (const zoomPct of ZOOM_LEVELS) {
      const scale = zoomPct / 100;
      const effectiveWidth = Math.round(1440 / scale);
      const effectiveHeight = Math.round(900 / scale);
      await page.setViewportSize({ width: effectiveWidth, height: effectiveHeight });
      await cdp.send("Emulation.setDeviceMetricsOverride", {
        width: effectiveWidth,
        height: effectiveHeight,
        deviceScaleFactor: scale,
        mobile: false,
      });
      await page.goto("/dashboard", { waitUntil: "networkidle" });
      const metrics = await page.evaluate(() => ({
        innerWidth: window.innerWidth,
        overflow: document.documentElement.scrollWidth - window.innerWidth,
      }));
      expect(metrics.innerWidth).toBe(effectiveWidth);
      expect(metrics.overflow, `/dashboard overflowed at ${zoomPct}% browser zoom`).toBeLessThanOrEqual(0);
    }
    await cdp.detach();
  });
});
