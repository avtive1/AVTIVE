import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { normalizePhone } from "@/features/dashboard/card-scanner.helpers";

type MockProfileRecord = {
  id: string;
  name: string;
  title: string;
  organization: string;
  username_slug: string | null;
  is_public: boolean;
  avatar_url: string | null;
  contacts: Array<{
    email: string | null;
    phone: string | null;
    country_code: string | null;
  }>;
};

type MockConnectionRow = {
  id: string;
  user_id: string;
  contact_name: string;
  contact_title: string | null;
  contact_company: string | null;
  contact_email: string | null;
  contact_phone: string | null;
  contact_website: string | null;
  contact_handle: string | null;
  location: string | null;
  notes: string | null;
  card_scan_image_path: string | null;
  source: string;
  status: string;
  follow_up_status: string;
  dedupe_key: string;
};

const USER_A = { id: "11111111-1111-4111-8111-111111111111", email: "zoya@avtive.app" };
const USER_B = { id: "22222222-2222-4222-8222-222222222222", email: "tariq@avtive.app" };
const USER_PRIVATE = {
  id: "33333333-3333-4333-8333-333333333333",
  email: "hidden@avtive.app",
};

const state = {
  currentUser: null as { id: string; email: string } | null,
  profiles: [] as MockProfileRecord[],
  connections: [] as MockConnectionRow[],
  rpcCallCount: 0,
  lastRpcArgs: null as Record<string, string | null> | null,
  forceRateLimit: false,
  forceUniqueViolationOnInsert: false,
};

function seedProfiles() {
  state.profiles = [
    {
      id: USER_A.id,
      name: "Zoya Hassan",
      title: "Product Lead",
      organization: "Avtive Studio",
      username_slug: "zoya-hassan",
      is_public: true,
      avatar_url: null,
      contacts: [
        { email: "zoya@avtive.app", phone: "415 555 0100", country_code: "+1" },
      ],
    },
    {
      id: USER_B.id,
      name: "Tariq Malik",
      title: "Solutions Architect",
      organization: "Crescent Cloud",
      username_slug: "tariq-malik",
      is_public: true,
      avatar_url: "https://cdn.example.com/tariq.png",
      contacts: [
        { email: "TARIQ.MALIK@CRESCENT.IO", phone: "50 777 8899", country_code: "+971" },
      ],
    },
    {
      id: USER_PRIVATE.id,
      name: "Hidden Member",
      title: "Security Engineer",
      organization: "Vault Labs",
      username_slug: "hidden-member",
      is_public: false,
      avatar_url: null,
      contacts: [
        { email: "hidden@vault.io", phone: "555 222 3333", country_code: "+1" },
      ],
    },
  ];
}

function simulateMatchRpc(args: {
  p_avtive_slug: string | null;
  p_email: string | null;
  p_phone: string | null;
}) {
  state.rpcCallCount += 1;
  state.lastRpcArgs = args;

  if (!state.currentUser) {
    return { data: { status: "unauthenticated" }, error: null };
  }
  if (state.forceRateLimit) {
    return { data: { status: "rate_limited" }, error: null };
  }

  const callerId = state.currentUser.id;
  const eligible = state.profiles.filter(
    (p) =>
      p.is_public &&
      p.id !== callerId &&
      Boolean(p.username_slug)
  );

  let matched: MockProfileRecord | undefined;

  // Priority 1: Explicit Avtive slug
  if (args.p_avtive_slug) {
    const slug = args.p_avtive_slug.trim().toLowerCase();
    matched = eligible.find((p) => p.username_slug?.toLowerCase() === slug);
  }

  // Priority 2: Normalized email in contact_information
  if (!matched && args.p_email) {
    const email = args.p_email.trim().toLowerCase();
    matched = eligible.find((p) =>
      p.contacts.some((c) => c.email?.trim().toLowerCase() === email)
    );
  }

  // Priority 3: Normalized phone + country_code in contact_information
  if (!matched && args.p_phone) {
    const phone = normalizePhone(args.p_phone);
    if (phone) {
      matched = eligible.find((p) =>
        p.contacts.some((c) => normalizePhone(c.phone, c.country_code) === phone)
      );
    }
  }

  if (!matched || !matched.username_slug) {
    return { data: { status: "not_found" }, error: null };
  }

  // Allowlisted public fields ONLY — never private email or phone
  return {
    data: {
      status: "matched",
      profile: {
        name: matched.name,
        title: matched.title,
        organization: matched.organization,
        usernameSlug: matched.username_slug,
        profileUrl: `/p/${matched.username_slug}`,
        avatarUrl: matched.avatar_url,
      },
    },
    error: null,
  };
}

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

vi.mock("@/lib/env", () => ({
  isPublicSupabaseConfigured: () => true,
  getSiteUrl: () => "http://localhost:3000",
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({
    auth: {
      getUser: async () => ({ data: { user: state.currentUser }, error: null }),
    },
    rpc: async (
      fnName: string,
      args: { p_avtive_slug: string | null; p_email: string | null; p_phone: string | null }
    ) => {
      if (fnName === "match_public_profile_from_card") {
        return simulateMatchRpc(args);
      }
      return { data: null, error: { code: "PGRST202", message: "Unknown RPC" } };
    },
    from: (table: string) => {
      if (table === "account_suspensions") {
        const suspChain = {
          eq: () => suspChain,
          order: () => suspChain,
          limit: () => suspChain,
          maybeSingle: async () => ({ data: null, error: null }),
        };
        return { select: () => suspChain };
      }
      if (table === "user_settings" || table === "contacts") {
        const emptyChain = {
          eq: () => emptyChain,
          is: () => emptyChain,
          maybeSingle: async () => ({ data: null, error: null }),
        };
        return {
          select: () => emptyChain,
          insert: async () => ({ error: null }),
        };
      }
      if (table !== "connections") {
        throw new Error(`Unexpected table ${table}`);
      }
      return {
        select: () => {
          const filters: Record<string, string> = {};
          const builder = {
            eq(col: string, val: string) {
              filters[col] = val;
              return builder;
            },
            is() {
              return builder;
            },
            maybeSingle: async () => {
              // Enforce RLS owner isolation (`user_id === currentUser.id`)
              const ownerId = state.currentUser?.id;
              if (!ownerId || filters.user_id !== ownerId) {
                return { data: null, error: null };
              }
              const row = state.connections.find(
                (c) =>
                  c.user_id === ownerId &&
                  (!filters.dedupe_key || c.dedupe_key === filters.dedupe_key)
              );
              return { data: row ? { id: row.id, contact_name: row.contact_name } : null, error: null };
            },
          };
          return builder;
        },
        insert: (payload: Omit<MockConnectionRow, "id">) => ({
          select: () => ({
            single: async () => {
              const ownerId = state.currentUser?.id;
              if (!ownerId || payload.user_id !== ownerId) {
                return { data: null, error: { code: "42501", message: "RLS violation" } };
              }
              const exists = state.connections.some(
                (c) => c.user_id === ownerId && c.dedupe_key === payload.dedupe_key
              );
              if (exists || state.forceUniqueViolationOnInsert) {
                return {
                  data: null,
                  error: { code: "23505", message: "duplicate key value violates unique constraint" },
                };
              }
              const id = `conn-${state.connections.length + 1}`;
              state.connections.push({ id, ...payload });
              return { data: { id }, error: null };
            },
          }),
        }),
      };
    },
  })),
}));

import { POST as matchCardPost } from "@/app/api/dashboard/card-scan/match/route";
import { saveScannedConnectionAction } from "@/features/dashboard/integrations.actions";

function makeMatchRequest(body: Record<string, unknown>) {
  return new NextRequest("http://localhost:3000/api/dashboard/card-scan/match", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("Card Scanner Platform Matching API & External Contact Saving Integration", () => {
  beforeEach(() => {
    seedProfiles();
    state.currentUser = null;
    state.connections = [];
    state.rpcCallCount = 0;
    state.lastRpcArgs = null;
    state.forceRateLimit = false;
    state.forceUniqueViolationOnInsert = false;
  });

  it("rejects unauthenticated requests to /api/dashboard/card-scan/match with 401", async () => {
    const res = await matchCardPost(
      makeMatchRequest({ email: "tariq.malik@crescent.io" })
    );
    expect(res.status).toBe(401);
    expect(state.rpcCallCount).toBe(0);
  });

  it("matches a public Avtive profile by normalized email and returns only public fields", async () => {
    state.currentUser = USER_A;

    const res = await matchCardPost(
      makeMatchRequest({
        name: "Wrong OCR Name",
        email: "  Tariq.Malik@Crescent.io ",
      })
    );
    expect(res.status).toBe(200);
    const json = await res.json();

    expect(json).toEqual({
      matchType: "PLATFORM_USER",
      profile: {
        name: "Tariq Malik",
        title: "Solutions Architect",
        organization: "Crescent Cloud",
        usernameSlug: "tariq-malik",
        profileUrl: "/p/tariq-malik",
        avatarUrl: "https://cdn.example.com/tariq.png",
      },
    });
    // Ensure private contact fields are never returned in PLATFORM_USER payload
    expect(json.profile).not.toHaveProperty("email");
    expect(json.profile).not.toHaveProperty("phone");
  });

  it("matches a public Avtive profile by normalized phone including country code", async () => {
    state.currentUser = USER_A;

    const res = await matchCardPost(
      makeMatchRequest({
        name: "Tariq",
        phone: "+971 (50) 777-8899",
      })
    );
    expect(res.status).toBe(200);
    const json = await res.json();

    expect(json.matchType).toBe("PLATFORM_USER");
    expect(json.profile.usernameSlug).toBe("tariq-malik");
    expect(state.lastRpcArgs?.p_phone).toBe("+971507778899");
  });

  it("matches by explicit Avtive URL/handle while refusing third-party social handles as Avtive slugs", async () => {
    state.currentUser = USER_A;

    // 1. Explicit Avtive handle matches
    const resAvtive = await matchCardPost(
      makeMatchRequest({ handle: "avtive:@tariq-malik" })
    );
    expect(resAvtive.status).toBe(200);
    expect((await resAvtive.json()).matchType).toBe("PLATFORM_USER");

    // 2. Explicit Avtive URL in website matches
    const resUrl = await matchCardPost(
      makeMatchRequest({ website: "https://avtive.app/p/tariq-malik" })
    );
    expect(resUrl.status).toBe(200);
    expect((await resUrl.json()).matchType).toBe("PLATFORM_USER");

    // 3. Instagram handle matching Tariq's slug MUST NOT match as Avtive slug
    const prevRpcCalls = state.rpcCallCount;
    const resInstagram = await matchCardPost(
      makeMatchRequest({
        name: "Tariq Malik",
        handle: "instagram:@tariq-malik",
      })
    );
    expect(resInstagram.status).toBe(200);
    const igJson = await resInstagram.json();
    expect(igJson.matchType).toBe("EXTERNAL_CONTACT");
    expect(igJson.contact.handle).toBe("instagram:@tariq-malik");
    expect(state.rpcCallCount).toBe(prevRpcCalls);

    // 4. LinkedIn URL MUST NOT match as Avtive slug
    const resLinkedIn = await matchCardPost(
      makeMatchRequest({
        name: "Tariq Malik",
        handle: "https://linkedin.com/in/tariq-malik",
      })
    );
    expect(resLinkedIn.status).toBe(200);
    expect((await resLinkedIn.json()).matchType).toBe("EXTERNAL_CONTACT");
    expect(state.rpcCallCount).toBe(prevRpcCalls);
  });

  it("enforces public-only visibility, caller exclusion, no name-only matching, and rate limits", async () => {
    state.currentUser = USER_A;

    // Private profile must NOT match even with exact email & Avtive slug
    const resPrivate = await matchCardPost(
      makeMatchRequest({
        email: "hidden@vault.io",
        handle: "/p/hidden-member",
      })
    );
    expect(resPrivate.status).toBe(200);
    expect((await resPrivate.json()).matchType).toBe("EXTERNAL_CONTACT");

    // Caller scanning their own card must NOT self-match
    const resSelf = await matchCardPost(
      makeMatchRequest({
        email: "zoya@avtive.app",
        handle: "/p/zoya-hassan",
      })
    );
    expect(resSelf.status).toBe(200);
    expect((await resSelf.json()).matchType).toBe("EXTERNAL_CONTACT");

    // Name + company alone returns EXTERNAL_CONTACT without invoking RPC
    const beforeNameOnly = state.rpcCallCount;
    const resNameOnly = await matchCardPost(
      makeMatchRequest({
        name: "Tariq Malik",
        company: "Crescent Cloud",
      })
    );
    expect(resNameOnly.status).toBe(200);
    expect((await resNameOnly.json()).matchType).toBe("EXTERNAL_CONTACT");
    expect(state.rpcCallCount).toBe(beforeNameOnly);

    // Rate limiting returns HTTP 429 cleanly
    state.forceRateLimit = true;
    const resRateLimited = await matchCardPost(
      makeMatchRequest({ email: "tariq.malik@crescent.io" })
    );
    expect(resRateLimited.status).toBe(429);
  });

  it("saves unmatched external contacts, prevents duplicates, and enforces two-user isolation", async () => {
    // Reject unauthenticated save
    const unauth = await saveScannedConnectionAction({
      name: "External Person",
      email: "ext@outside.co",
    });
    expect(unauth.ok).toBe(false);

    // User A saves an external contact
    state.currentUser = USER_A;
    const saved = await saveScannedConnectionAction({
      name: "Elena Rostova",
      title: "Operations Director",
      company: "Meridian Ventures",
      email: "  ELENA@MERIDIAN.CO ",
      phone: "+1 (415) 555-0192",
      website: "meridian.co",
      handle: "IG: @ElenaRostova",
      location: "Tech Summit",
      notes: "Follow up on Q3 partnership",
      cardScanImagePath: `${USER_A.id}/scan-1.png`,
    });

    expect(saved.ok).toBe(true);
    expect(state.connections).toHaveLength(1);
    expect(state.connections[0]).toMatchObject({
      user_id: USER_A.id,
      contact_name: "Elena Rostova",
      contact_email: "elena@meridian.co",
      contact_phone: "+14155550192",
      contact_website: "https://meridian.co",
      contact_handle: "instagram:@elenarostova",
      card_scan_image_path: `${USER_A.id}/scan-1.png`,
      source: "card_scan",
      status: "pending",
      follow_up_status: "none",
      dedupe_key: "card_scan:email:elena@meridian.co",
    });

    // Re-scanning the same contact as User A is blocked as duplicate
    const dup = await saveScannedConnectionAction({
      name: "Elena Rostova",
      email: "elena@meridian.co",
      phone: "+14155550192",
    });
    expect(dup.ok).toBe(false);
    expect(dup.duplicate).toBe(true);
    expect(state.connections).toHaveLength(1);

    // User B (separate account) CAN independently save the same external contact (user isolation)
    state.currentUser = USER_B;
    const savedByUserB = await saveScannedConnectionAction({
      name: "Elena Rostova",
      email: "elena@meridian.co",
      handle: "instagram:@elenarostova",
    });
    expect(savedByUserB.ok).toBe(true);
    expect(state.connections).toHaveLength(2);
    expect(state.connections.filter((c) => c.user_id === USER_A.id)).toHaveLength(1);
    expect(state.connections.filter((c) => c.user_id === USER_B.id)).toHaveLength(1);

    // Concurrent race unique violation (23505) returns duplicate: true cleanly
    state.forceUniqueViolationOnInsert = true;
    const raceDup = await saveScannedConnectionAction({
      name: "Unique Person",
      email: "race@example.com",
    });
    expect(raceDup.ok).toBe(false);
    expect(raceDup.duplicate).toBe(true);
  });
});
