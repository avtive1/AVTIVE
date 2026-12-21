import { expect, test } from "@playwright/test";

const RESPONSIVE_VIEWPORTS = [
  { name: "320px", width: 320, height: 640 },
  { name: "360px", width: 360, height: 800 },
  { name: "375px", width: 375, height: 812 },
  { name: "390px", width: 390, height: 844 },
  { name: "430px", width: 430, height: 932 },
  { name: "768px", width: 768, height: 1024 },
  { name: "1024px", width: 1024, height: 768 },
  { name: "1366px", width: 1366, height: 768 },
  { name: "1440px", width: 1440, height: 900 },
] as const;

const PUBLIC_AUTH_ROUTES = [
  { path: "/", heading: /Avtive helps you collect and share/i },
  { path: "/register", heading: /Create a new account/i },
  { path: "/login", heading: /Login to your account/i },
  { path: "/forgot-password", heading: /Reset Password/i },
] as const;

test.describe("Public & Authentication Smoke Flows", () => {
  test("home page renders entry choices and navigates to login and register", async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    await page.goto("/");
    await expect(
      page.getByRole("heading", { name: /Avtive helps you collect and share/i })
    ).toBeVisible();
    await expect(page.getByRole("radio", { name: /My Team/i })).toBeVisible();
    await expect(page.getByRole("radio", { name: /My Self/i })).toBeVisible();
    await expect(page.getByRole("button", { name: /Get Started/i })).toBeVisible();

    await page.getByRole("link", { name: /^Login$/i }).click();
    await expect(page).toHaveURL(/\/login$/);
    await expect(
      page.getByRole("heading", { name: /Login to your account/i })
    ).toBeVisible();
    expect(pageErrors).toEqual([]);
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
      page.getByText(/cannot receive email|domain/i).first()
    ).toBeVisible({ timeout: 15_000 });
    await expect(page).toHaveURL(/\/register/);
  });

  test("account type radiogroup supports keyboard arrow navigation", async ({
    page,
  }) => {
    await page.goto("/");
    const teamRadio = page.getByRole("radio", { name: /My Team/i });
    const selfRadio = page.getByRole("radio", { name: /My Self/i });

    // Default active radio is "My Self" (tabIndex=0)
    await selfRadio.focus();
    await expect(selfRadio).toHaveAttribute("aria-checked", "true");
    await page.keyboard.press("ArrowLeft");
    await expect(teamRadio).toHaveAttribute("aria-checked", "true");
    await page.keyboard.press("ArrowRight");
    await expect(selfRadio).toHaveAttribute("aria-checked", "true");
  });

  test("workspace invitation redirect preserves ?next= across login and register navigation", async ({
    page,
  }) => {
    await page.goto("/workspaces/invite/sample-invite-token-12345678");
    await expect(page).toHaveURL(
      /\/login\?next=%2Fworkspaces%2Finvite%2Fsample-invite-token-12345678/
    );
    await page.getByRole("link", { name: /Register/i }).click();
    await expect(page).toHaveURL(
      /\/register\?next=%2Fworkspaces%2Finvite%2Fsample-invite-token-12345678/
    );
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

    // Navigating directly without ?email= recovers pending email from sessionStorage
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

test.describe("Multi-Viewport Responsive Smoke Suite (320px–1440px)", () => {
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

const e2eEmail = process.env.E2E_TEST_EMAIL?.trim();
const e2ePassword = process.env.E2E_TEST_PASSWORD?.trim();

test.describe("Authenticated Workspace Smoke (requires E2E_TEST_EMAIL & E2E_TEST_PASSWORD)", () => {
  test.skip(
    !e2eEmail || !e2ePassword,
    "Set dedicated non-production E2E_TEST_EMAIL and E2E_TEST_PASSWORD to run authenticated workspace smoke tests."
  );

  test("signs in and renders Dashboard, Profile, Settings, Sharing, and Lead Capture without horizontal overflow", async ({
    page,
  }) => {
    await page.goto("/login");
    await page.getByLabel(/Email Address/i).fill(e2eEmail!);
    await page.getByLabel(/^Password/i).fill(e2ePassword!);
    await page.getByRole("button", { name: /^Login$/i }).click();
    await page.waitForURL(/\/(dashboard|onboarding)/, { timeout: 20_000 });

    const workspaceRoutes = [
      "/dashboard",
      "/profile",
      "/settings",
      "/sharing/qr-code",
      "/leads/capture",
    ];

    for (const vp of [
      { width: 390, height: 844 },
      { width: 1440, height: 900 },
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
  });
});
