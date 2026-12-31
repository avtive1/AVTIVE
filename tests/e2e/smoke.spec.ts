import { expect, test, type Page } from "@playwright/test";

async function waitForVisibleImages(page: Page, label: string, scroll = true) {
  if (scroll) {
    // Step-scroll through the document so native lazy-loading triggers for below-the-fold images without stalling on transformed/offscreen elements
    await page.evaluate(async () => {
      const maxScroll = Math.max(
        0,
        document.documentElement.scrollHeight - window.innerHeight
      );
      if (maxScroll > 0) {
        for (let step = 1; step <= 4; step += 1) {
          window.scrollTo(0, Math.round((maxScroll * step) / 4));
          await new Promise((resolve) => setTimeout(resolve, 60));
        }
      }
      window.scrollTo(0, 0);
    });
  }

  await expect
    .poll(
      async () =>
        page.evaluate((checkAllRendered) => {
          const imgs = Array.from(document.querySelectorAll("img"));
          return imgs
            .filter((img) => {
              const rect = img.getBoundingClientRect();
              const hasLayout = rect.width > 0 && rect.height > 0;
              const inViewport =
                rect.bottom > 0 &&
                rect.right > 0 &&
                rect.top < window.innerHeight &&
                rect.left < window.innerWidth;
              const isVisible = checkAllRendered
                ? hasLayout
                : hasLayout && inViewport;
              return isVisible && (!img.complete || img.naturalWidth === 0);
            })
            .map((img) => img.getAttribute("src") || "unknown");
        }, scroll),
      {
        timeout: 15_000,
        message: `${label} has broken or incomplete images`,
      }
    )
    .toEqual([]);
}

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
  {
    path: "/",
    heading: /Digital Business Card for Smarter Networking/i,
  },
  { path: "/welcome", heading: /Avtive helps you collect and share/i },
  { path: "/signup", heading: /Avtive helps you collect and share/i },
  { path: "/register", heading: /Create a new account/i },
  { path: "/login", heading: /Login to your account/i },
  { path: "/forgot-password", heading: /Reset Password/i },
] as const;

test.describe("Public, One-Account Auth & Workspace Invite Smoke Flows", () => {
  test("root / serves landing page with Log In + #0A3E94 Sign Up, Beta Access, plain-text footer CTAs, +923223315222, and routes directly to /signup (My Self above My Team)", async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/", { waitUntil: "networkidle" });
    await expect(
      page.getByRole("heading", {
        name: /Digital Business Card for Smarter Networking/i,
      })
    ).toBeVisible();

    // Navbar displays Beta Access, Log In, and #0A3E94 Sign Up (no Join Waitlist)
    const banner = page.getByRole("banner");
    const navLoginBtn = banner.getByRole("link", { name: /^Log In$/i });
    const navSignupBtn = banner.getByRole("link", { name: /^Sign Up$/i });
    await expect(navLoginBtn).toBeVisible();
    await expect(navSignupBtn).toBeVisible();
    await expect(banner.getByRole("link", { name: /^Beta Access$/i })).toBeVisible();
    await expect(banner.getByRole("button", { name: /Join Waitlist/i })).toHaveCount(0);
    await expect(
      banner.getByRole("link", { name: /^Create Account$/i })
    ).toHaveCount(0);
    const navBg = await navSignupBtn.evaluate(
      (el) => getComputedStyle(el).backgroundColor
    );
    expect(navBg).toBe("rgb(10, 62, 148)");

    // Footer: plain text Sign Up & Log In links, Beta Access link, and updated phone number
    const footer = page.getByRole("contentinfo");
    const footerSignupLink = footer.getByRole("link", { name: /^Sign Up$/i });
    const footerLoginLink = footer.getByRole("link", { name: /^Log In$/i });
    await expect(footerSignupLink).toBeVisible();
    await expect(footerLoginLink).toBeVisible();
    const footerBg = await footerLoginLink.evaluate(
      (el) => getComputedStyle(el).backgroundColor
    );
    expect(footerBg).toBe("rgba(0, 0, 0, 0)");
    await expect(footer.getByRole("link", { name: /^Beta Access$/i })).toBeVisible();
    await expect(footer.getByText("+923223315222")).toBeVisible();
    await expect(footer.locator('a[href="tel:+923223315222"]')).toBeVisible();
    await expect(footer.locator('a[href="https://wa.me/923223315222"]')).toBeVisible();

    // Clicking "Sign Up" opens /signup directly (NOT /welcome) with tab title "avtive"
    await navSignupBtn.click();
    await expect(page).toHaveURL(/\/signup\?source=marketing_navbar$/);
    await expect(page).toHaveTitle("avtive");
    await expect(
      page.getByRole("heading", { name: /Avtive helps you collect and share/i })
    ).toBeVisible();
    const selfRadio = page.getByRole("radio", { name: /My Self/i });
    const teamRadio = page.getByRole("radio", { name: /My Team/i });
    await expect(selfRadio).toBeVisible();
    await expect(teamRadio).toBeVisible();
    // My Self MUST appear above My Team
    const selfBox = await selfRadio.boundingBox();
    const teamBox = await teamRadio.boundingBox();
    expect(selfBox!.y).toBeLessThan(teamBox!.y);
    const signupHero = page.locator(
      '[data-testid="signup-hero-artwork"] img'
    );
    await expect(signupHero).toHaveCount(1);
    await expect
      .poll(
        async () =>
          signupHero.evaluateAll((els) =>
            els.every((el) => {
              const img = el as HTMLImageElement;
              return img.complete && img.naturalWidth > 0;
            })
          ),
        { timeout: 15_000 }
      )
      .toBe(true);

    // Login option on /signup opens existing /login page preserving attribution
    await page.getByRole("link", { name: /^Login$/i }).click();
    await expect(page).toHaveURL(/\/login\?source=marketing_navbar$/);
    await expect(page).toHaveTitle("avtive");
    await expect(
      page.getByRole("heading", { name: /Login to your account/i })
    ).toBeVisible();
    expect(pageErrors).toEqual([]);
  });

  test("legacy /welcome redirects to /signup preserving attribution; My Self / My Team -> Register preserves selection and Back navigation to unified / root", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/welcome?source=marketing_navbar&utm_source=qa", {
      waitUntil: "networkidle",
    });

    // Legacy /welcome redirects cleanly to /signup preserving attribution params
    await expect(page).toHaveURL(/\/signup\?source=marketing_navbar&utm_source=qa$/);
    await expect(page).toHaveTitle("avtive");
    await expect(page.getByText(/Who will be using Avtive\?/i)).toBeVisible();
    const signupHero = page.locator(
      '[data-testid="signup-hero-artwork"] img'
    );
    await expect(signupHero).toHaveCount(1);
    await expect
      .poll(
        async () =>
          signupHero.evaluateAll((els) =>
            els.every((el) => {
              const img = el as HTMLImageElement;
              return img.complete && img.naturalWidth > 0;
            })
          ),
        { timeout: 15_000 }
      )
      .toBe(true);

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

    // Get Started carries accountType=team into /register (redundant Selected pill removed from /register UI)
    await page.getByRole("button", { name: /^Get Started$/i }).click();
    await expect(page).toHaveURL(/\/register\?accountType=team&source=marketing_navbar&utm_source=qa$/);
    await expect(page).toHaveTitle("avtive");
    await expect(
      page.getByText(/Set up your digital card and team workspace/i)
    ).toBeVisible();

    // Direct /register revisit preserves prior Team selection without silently losing it
    await page.goto("/register", { waitUntil: "networkidle" });
    await expect(
      page.getByText(/Set up your digital card and team workspace/i)
    ).toBeVisible();

    // Back navigation from /signup -> /register -> Back -> /signup -> Back -> /
    await page.goto("/", { waitUntil: "networkidle" });
    await page.goto("/signup", { waitUntil: "networkidle" });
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

  test("V1 website language indicator displays English-only LTR across auth pages", async ({
    page,
  }) => {
    await page.goto("/login");
    const langIndicator = page.getByLabel(/Website language:\s*English/i);
    await expect(langIndicator).toBeVisible();
    await expect(langIndicator).toContainText("English");
    await expect(
      page.getByRole("button", { name: /Select language/i })
    ).toHaveCount(0);
    const docLang = await page.evaluate(() => ({
      lang: document.documentElement.lang,
      dir: document.documentElement.dir,
    }));
    expect(docLang).toEqual({ lang: "en", dir: "ltr" });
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

  test("unknown public digital card returns HTTP 404 cleanly (or graceful unavailable state on CI placeholder backend)", async ({
    page,
  }) => {
    const response = await page.goto("/p/nonexistent-card-qa-check-9999");
    const isCiPlaceholder = Boolean(
      process.env.NEXT_PUBLIC_SUPABASE_URL?.includes("placeholder.supabase.co")
    );
    if (isCiPlaceholder) {
      expect(response?.status()).toBe(200);
      await expect(
        page.getByRole("heading", { name: /Unable to Load Card Right Now/i })
      ).toBeVisible();
    } else {
      expect(response?.status()).toBe(404);
    }
  });
});

test.describe("Integrated Marketing Website & Main App Navigation Suite", () => {
  test("marketing homepage renders all original sections, loads assets cleanly, toggles Individual/Team tabs & FAQs, opens waitlist modal, and connects CTAs to main app auth with attribution", async ({
    page,
  }) => {
    test.setTimeout(60_000);
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 1440, height: 900 });
    // Legacy /marketing path redirects cleanly to unified / root preserving UTM params
    await page.goto(
      "/marketing?utm_source=launch_qa&utm_campaign=integration_test",
      { waitUntil: "load" }
    );
    await expect(page).toHaveURL(
      /\/\?utm_source=launch_qa&utm_campaign=integration_test$/
    );

    // Core sections preserved from devarsl/avtive
    await expect(
      page.getByRole("heading", {
        name: /Digital Business Card for Smarter Networking/i,
      })
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: /EXPLORE OUR POWERFUL FEATURES/i })
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: /^HOW IT WORKS$/i })
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: /Frequently Asked Questions/i })
    ).toBeVisible();

    // Verify Individual / Team tab toggle in How It Works
    await page.getByRole("tab", { name: /^Team$/i }).click();
    await expect(
      page.getByRole("link", { name: /Create Team Account/i })
    ).toBeVisible();
    await expect(page.getByText(/^Role 1$/i).first()).toBeVisible();
    await page.getByRole("tab", { name: /^Individual$/i }).click();
    await expect(
      page.getByRole("link", { name: /Create Your Free Digital Card/i })
    ).toBeVisible();

    // Verify FAQ accordion opens smoothly
    const faqBtn = page.getByRole("button", {
      name: /How can I get early access to the Avtive App/i,
    });
    await faqBtn.click();
    await expect(
      page.getByText(/create your free avtive account directly from the website/i)
    ).toBeVisible();

    // Verify Join Waitlist is removed while Beta Access nav remains restored
    await expect(page.getByRole("button", { name: /Join Waitlist/i })).toHaveCount(0);
    await expect(page.getByRole("banner").getByRole("link", { name: /^Beta Access$/i })).toBeVisible();
    await expect(page.getByRole("contentinfo").getByRole("link", { name: /^Beta Access$/i })).toBeVisible();
    await expect(
      page.getByRole("button", { name: /Join the Digital Business Card Waitlist/i })
    ).toHaveCount(0);

    // Scroll through marketing sections so lazy-loaded ScrollAnimation hands & footer images load
    await page.getByAltText(/Right hand sharing digital business card/i).first().scrollIntoViewIfNeeded();
    await page.getByRole("contentinfo").scrollIntoViewIfNeeded();

    // Verify every visible marketing <img> loads cleanly with naturalWidth > 0 and 0px horizontal overflow
    await expect
      .poll(
        async () =>
          page.evaluate(() => {
            const imgs = Array.from(document.querySelectorAll("img"));
            return imgs
              .filter((img) => {
                const rect = img.getBoundingClientRect();
                const isVisible = rect.width > 0 && rect.height > 0;
                return isVisible && (!img.complete || img.naturalWidth === 0);
              })
              .map((img) => img.getAttribute("src") || "unknown");
          }),
        { timeout: 15_000 }
      )
      .toEqual([]);

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth
    );
    expect(overflow).toBeLessThanOrEqual(0);

    // Scroll back to Hero and verify Sign Up routes directly to /signup preserving attribution -> /register
    await page.evaluate(() => window.scrollTo(0, 0));
    await page
      .locator("main section")
      .first()
      .getByRole("link", { name: /^Sign Up$/i })
      .click();
    await expect(page).toHaveURL(
      /\/signup\?source=marketing_hero&utm_source=launch_qa&utm_campaign=integration_test/
    );
    await page.getByRole("button", { name: /^Get Started$/i }).click();
    await expect(page).toHaveURL(
      /\/register\?accountType=self&source=marketing_hero&utm_source=launch_qa&utm_campaign=integration_test/
    );
    await expect(
      page.getByRole("heading", { name: /Create a new account/i })
    ).toBeVisible();

    // Switching from /register to /login preserves attribution params
    await page.getByRole("link", { name: /^Login$/i }).first().click();
    await expect(page).toHaveURL(
      /\/login\?source=marketing_hero&utm_source=launch_qa&utm_campaign=integration_test/
    );

    expect(pageErrors).toEqual([]);
  });

  test("restored /beta-access renders real page (no redirect to /welcome, no waitlist) and routes CTA to /signup across viewports", async ({
    page,
  }) => {
    test.setTimeout(60_000);
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    for (const vp of [
      { width: 390, height: 844 },
      { width: 768, height: 1024 },
      { width: 1440, height: 900 },
    ]) {
      await page.setViewportSize(vp);

      const betaRes = await page.goto("/beta-access", { waitUntil: "load" });
      expect(betaRes?.status()).toBe(200);
      await expect(page).toHaveURL(/\/beta-access$/);
      await expect(page.getByRole("img", { name: /^Welcome$/i })).toBeVisible();
      await expect(
        page.getByRole("heading", { name: /SOMETHING POWERFUL IS COMING/i })
      ).toBeVisible();
      await expect(page.getByRole("button", { name: /Join Waitlist/i })).toHaveCount(0);
      await expect(
        page.locator("main").getByRole("link", { name: /^Sign Up$/i })
      ).toHaveAttribute("href", /\/signup\?source=marketing_beta_access/);
      await expect(
        page.locator("main").getByRole("link", { name: /^Log In$/i })
      ).toHaveAttribute("href", /\/login\?source=marketing_beta_access/);
      await waitForVisibleImages(page, `/beta-access at ${vp.width}px`);
      const betaOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth
      );
      expect(betaOverflow, `/beta-access overflowed at ${vp.width}px`).toBeLessThanOrEqual(0);

      const rootRes = await page.goto("/", {
        waitUntil: "load",
      });
      expect(rootRes?.status()).toBe(200);
      await expect(
        page.getByRole("heading", {
          name: /Digital Business Card for Smarter Networking/i,
        })
      ).toBeVisible();
      await waitForVisibleImages(page, `/ at ${vp.width}px`);
      const rootOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth
      );
      expect(
        rootOverflow,
        `/ overflowed at ${vp.width}px`
      ).toBeLessThanOrEqual(0);
    }

    const unsubRes = await page.goto("/unsubscribe", {
      waitUntil: "load",
    });
    expect(unsubRes?.status()).toBe(200);
    await expect(
      page.getByRole("heading", { name: /^Unsubscribe$/i })
    ).toBeVisible();
    await page.getByRole("button", { name: /^Unsubscribe$/i }).click();
    await expect(
      page.getByText(/Invalid unsubscribe link/i)
    ).toBeVisible();

    expect(pageErrors).toEqual([]);
  });
});

test.describe("Multi-Viewport Responsive Smoke Suite (320px–1920px)", () => {
  for (const vp of RESPONSIVE_VIEWPORTS) {
    test(`no horizontal overflow or broken images at ${vp.name}`, async ({
      page,
    }) => {
      test.setTimeout(60_000);
      await page.setViewportSize({ width: vp.width, height: vp.height });

      for (const route of PUBLIC_AUTH_ROUTES) {
        const pageErrors: string[] = [];
        const onPageError = (err: Error) => pageErrors.push(err.message);
        page.on("pageerror", onPageError);

        try {
          const res = await page.goto(route.path, { waitUntil: "load" });
          expect(res?.status()).toBe(200);
          await expect(
            page.getByRole("heading", { name: route.heading })
          ).toBeVisible();

          await waitForVisibleImages(page, `${route.path} at ${vp.name}`);

          const metrics = await page.evaluate(() => ({
            scrollWidth: document.documentElement.scrollWidth,
            innerWidth: window.innerWidth,
          }));

          expect(
            metrics.scrollWidth,
            `${route.path} overflowed horizontally at ${vp.name}`
          ).toBeLessThanOrEqual(metrics.innerWidth);
          expect(pageErrors).toEqual([]);
        } finally {
          page.off("pageerror", onPageError);
        }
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
      test.setTimeout(60_000);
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
          const res = await page.goto(route.path, { waitUntil: "load" });
          expect(res?.status()).toBe(200);
          await expect(
            page.getByRole("heading", { name: route.heading })
          ).toBeVisible();
          await waitForVisibleImages(
            page,
            `${route.path} at ${zoomPct}% browser zoom`,
            false
          );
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
