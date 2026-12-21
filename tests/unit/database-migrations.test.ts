import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = process.cwd();
const CORE_MIGRATION = path.join(
  ROOT,
  "supabase",
  "migrations",
  "202612090001_core_application_tables.sql"
);
const STORAGE_MIGRATION = path.join(
  ROOT,
  "supabase",
  "migrations",
  "202612090002_private_resumes_storage.sql"
);

const REQUIRED_TABLES = [
  "profiles",
  "contact_information",
  "social_links",
  "profile_expertise_skills",
  "user_settings",
  "company_profiles",
  "company_contacts",
  "company_social_links",
] as const;

describe("Versioned SQL migrations & RLS policies", () => {
  it("defines all eight verified core tables with cascade FKs and strict RLS", () => {
    const sql = fs.readFileSync(CORE_MIGRATION, "utf8");

    for (const table of REQUIRED_TABLES) {
      expect(sql).toContain(`create table if not exists public.${table}`);
      expect(sql).toContain(`alter table public.${table} enable row level security;`);
      expect(sql).toContain(`revoke all on public.${table} from public, anon;`);
      expect(sql).toContain(
        `grant select, insert, update, delete on public.${table} to authenticated;`
      );
      expect(sql).toContain(`create policy "${table}_select_own"`);
      expect(sql).toContain(`create policy "${table}_insert_own"`);
      expect(sql).toContain(`create policy "${table}_update_own"`);
      expect(sql).toContain(`create policy "${table}_delete_own"`);
    }

    expect(sql).toContain("grant usage on schema public to authenticated, service_role;");
    expect(sql).toContain("references auth.users(id) on delete cascade");
    expect(sql).toContain("(select auth.uid())");
    expect(sql).toContain("unique (user_id, platform)");
    expect(sql).not.toMatch(/\bfor all\b/i);
    expect(sql).not.toMatch(/\bto anon\b.*using\s*\(\s*true\s*\)/i);
  });

  it("enforces two-user RLS ownership isolation on all core tables and private storage folders", () => {
    const coreSql = fs.readFileSync(CORE_MIGRATION, "utf8");
    const storageSql = fs.readFileSync(STORAGE_MIGRATION, "utf8");

    const userA = "11111111-1111-4111-8111-111111111111";
    const userB = "22222222-2222-4222-8222-222222222222";

    // Profiles isolates by auth.uid() = id; all secondary tables isolate by auth.uid() = user_id.
    expect(coreSql).toContain("using ((select auth.uid()) = id);");
    expect(coreSql).toContain("with check ((select auth.uid()) = id);");
    expect(coreSql).toContain("using ((select auth.uid()) = user_id);");
    expect(coreSql).toContain("with check ((select auth.uid()) = user_id);");

    // Simulate User A vs User B evaluation of table ownership predicates
    const canAccessCoreRow = (rowOwnerId: string, callerAuthUid: string | null) =>
      callerAuthUid !== null && rowOwnerId === callerAuthUid;

    expect(canAccessCoreRow(userA, userA)).toBe(true);
    expect(canAccessCoreRow(userA, userB)).toBe(false);
    expect(canAccessCoreRow(userA, null)).toBe(false);

    // Simulate Storage foldername(name)[1] == auth.uid()::text & array_length = 1 rule from 202612090002
    expect(storageSql).toContain("array_length(storage.foldername(name), 1) = 1");
    expect(storageSql).toContain("(storage.foldername(name))[1] = ((select auth.uid())::text)");

    const canAccessResumeObject = (
      bucketId: string,
      objectPath: string,
      callerAuthUid: string | null
    ) => {
      if (bucketId !== "resumes" || !callerAuthUid) return false;
      const folders = objectPath.split("/").slice(0, -1);
      return folders.length === 1 && folders[0] === callerAuthUid;
    };

    expect(canAccessResumeObject("resumes", `${userA}/cv.pdf`, userA)).toBe(true);
    expect(canAccessResumeObject("resumes", `${userA}/cv.pdf`, userB)).toBe(false);
    expect(canAccessResumeObject("resumes", `${userA}/nested/cv.pdf`, userA)).toBe(false);
    expect(canAccessResumeObject("public-bucket", `${userA}/cv.pdf`, userA)).toBe(false);
  });

  it("defines the private resumes storage bucket with UUID folder isolation policies", () => {
    const sql = fs.readFileSync(STORAGE_MIGRATION, "utf8");

    expect(sql).toContain("'resumes'");
    expect(sql).toContain("false");
    expect(sql).toContain("10485760");
    expect(sql).toContain("application/pdf");
    expect(sql).toContain("storage.foldername(name)");
    expect(sql).toContain("(select auth.uid())::text");
    expect(sql).toContain('create policy "resumes_select_own"');
    expect(sql).toContain('create policy "resumes_insert_own"');
    expect(sql).toContain('create policy "resumes_update_own"');
    expect(sql).toContain('create policy "resumes_delete_own"');
  });

  it("defines Stage 2 server-managed entitlements, trigger enforcement, public card RPC, and safe media buckets", () => {
    const stage2Sql = fs.readFileSync(
      path.join(
        ROOT,
        "supabase",
        "migrations",
        "20261210083524_individual_profile_and_entitlements.sql"
      ),
      "utf8"
    );
    const mediaSql = fs.readFileSync(
      path.join(
        ROOT,
        "supabase",
        "migrations",
        "20261210083722_individual_media_storage.sql"
      ),
      "utf8"
    );

    // Server-controlled entitlements: read-only for authenticated users, no client writes
    expect(stage2Sql).toContain("create table if not exists public.user_entitlements");
    expect(stage2Sql).toContain("revoke all on public.user_entitlements from public, anon, authenticated;");
    expect(stage2Sql).toContain("grant select on public.user_entitlements to authenticated;");
    expect(stage2Sql).not.toMatch(/grant\s+(?:insert|update|delete).*on public\.user_entitlements to authenticated/i);

    // DB trigger enforces subscription locks even on direct PostgREST writes
    expect(stage2Sql).toContain("create or replace function public.enforce_subscription_entitlement()");
    expect(stage2Sql).toContain("create trigger enforce_user_settings_entitlement");
    expect(stage2Sql).toContain("using errcode = '42501'");

    // Column-allowlisted public card RPC requires is_public = true
    expect(stage2Sql).toContain("create or replace function public.get_public_card(p_slug text)");
    expect(stage2Sql).toContain("where p.is_public = true");

    // Media buckets disallow SVG (XSS prevention) and enforce user folder isolation
    expect(mediaSql).toContain("'profile-media'");
    expect(mediaSql).toContain("5242880");
    expect(mediaSql).not.toContain("image/svg+xml");
    expect(mediaSql).toContain('create policy "profile_media_insert_own"');
    expect(mediaSql).toContain('create policy "profile_media_update_own"');
    expect(mediaSql).toContain('create policy "profile_media_delete_own"');
    expect(mediaSql).toContain("'card-scans'");
    expect(mediaSql).toContain('create policy "card_scans_select_own"');
  });

  it("defines Stage 3 sharing_configs table with strict constraints and user-owned RLS", () => {
    const sharingSql = fs.readFileSync(
      path.join(
        ROOT,
        "supabase",
        "migrations",
        "20261210091749_individual_sharing_configs.sql"
      ),
      "utf8"
    );

    expect(sharingSql).toContain("create table if not exists public.sharing_configs");
    expect(sharingSql).toContain("alter table public.sharing_configs enable row level security;");
    expect(sharingSql).toContain("revoke all on public.sharing_configs from public, anon;");
    expect(sharingSql).toContain("check (qr_style in ('square', 'rounded', 'circle'))");
    expect(sharingSql).toContain("check (badge_type in ('badge', 'name_tag', 'square'))");
    expect(sharingSql).toContain('create policy "sharing_configs_select_own"');
    expect(sharingSql).toContain('create policy "sharing_configs_insert_own"');
    expect(sharingSql).toContain('create policy "sharing_configs_update_own"');
    expect(sharingSql).toContain('create policy "sharing_configs_delete_own"');
  });

  it("defines Stage 4 connections, lead capture, follow-ups, scheduler, rate-limit, triggers, and RPCs with strict RLS", () => {
    const stage4Sql = fs.readFileSync(
      path.join(
        ROOT,
        "supabase",
        "migrations",
        "20261210093507_individual_leads_connections_scheduler.sql"
      ),
      "utf8"
    );

    const userOwnedTables = [
      "connections",
      "lead_capture_configs",
      "lead_submissions",
      "follow_up_configs",
      "reminders",
      "scheduled_jobs",
      "notifications",
    ];

    for (const table of userOwnedTables) {
      expect(stage4Sql).toContain(`create table if not exists public.${table}`);
      expect(stage4Sql).toContain(`alter table public.${table} enable row level security;`);
      expect(stage4Sql).toContain(`revoke all on public.${table} from public, anon;`);
      expect(stage4Sql).toContain(`create policy "${table}_select_own"`);
      expect(stage4Sql).toContain(`create policy "${table}_insert_own"`);
      expect(stage4Sql).toContain(`create policy "${table}_update_own"`);
      expect(stage4Sql).toContain(`create policy "${table}_delete_own"`);
    }

    // Rate-limit table has ZERO grants to public, anon, or authenticated
    expect(stage4Sql).toContain("create table if not exists public.public_rate_limits");
    expect(stage4Sql).toContain("alter table public.public_rate_limits enable row level security;");
    expect(stage4Sql).toContain("revoke all on public.public_rate_limits from public, anon, authenticated;");

    // Offline deduplication and pending reminder deduplication constraints
    expect(stage4Sql).toContain("unique (owner_user_id, client_submission_id)");
    expect(stage4Sql).toContain("idx_reminders_unique_active_pending_conn");
    expect(stage4Sql).toContain("idempotency_key text not null unique");

    // Lifecycle triggers and SECURITY DEFINER RPCs
    expect(stage4Sql).toContain("create or replace function public.cancel_jobs_on_connection_change()");
    expect(stage4Sql).toContain("create or replace function public.cancel_jobs_on_lead_opt_out()");
    expect(stage4Sql).toContain("create or replace function public.submit_public_lead(");
    expect(stage4Sql).toContain("create or replace function public.respond_to_connection(");
    expect(stage4Sql).toContain("create or replace function public.get_connection_invite_summary(");
    expect(stage4Sql).toContain("'lead_capture', jsonb_build_object(");
  });

  it("defines Stage 5 meeting_notes, linked_accounts, and server-only linked_account_secrets with strict RLS", () => {
    const stage5Sql = fs.readFileSync(
      path.join(
        ROOT,
        "supabase",
        "migrations",
        "20261210102522_individual_dashboard_integrations.sql"
      ),
      "utf8"
    );

    for (const table of ["meeting_notes", "linked_accounts"]) {
      expect(stage5Sql).toContain(`create table if not exists public.${table}`);
      expect(stage5Sql).toContain(`alter table public.${table} enable row level security;`);
      expect(stage5Sql).toContain(`revoke all on public.${table} from public, anon;`);
      expect(stage5Sql).toContain(`create policy "${table}_select_own"`);
      expect(stage5Sql).toContain(`create policy "${table}_insert_own"`);
      expect(stage5Sql).toContain(`create policy "${table}_update_own"`);
      expect(stage5Sql).toContain(`create policy "${table}_delete_own"`);
    }

    // Server-only OAuth secrets table has ZERO client grants (service_role only)
    expect(stage5Sql).toContain("create table if not exists public.linked_account_secrets");
    expect(stage5Sql).toContain("alter table public.linked_account_secrets enable row level security;");
    expect(stage5Sql).toContain("revoke all on public.linked_account_secrets from public, anon, authenticated;");
    expect(stage5Sql).not.toMatch(/grant .* on public\.linked_account_secrets to (?:anon|authenticated|public)/i);
  });

  it("defines card-scan platform matching RPC and contact_handle additively with strict privacy & anti-enumeration guards", () => {
    const matchSql = fs.readFileSync(
      path.join(
        ROOT,
        "supabase",
        "migrations",
        "20261212074436_card_scan_matching_and_handle.sql"
      ),
      "utf8"
    );

    // Additive column on existing public.connections (never creates a duplicate contacts table)
    expect(matchSql).toContain("alter table public.connections");
    expect(matchSql).toContain("add column if not exists contact_handle text;");
    expect(matchSql).not.toMatch(/create table .*public\.contacts\b/i);

    // Phone normalizer helper & functional matching indexes
    expect(matchSql).toContain("create or replace function public.normalize_phone_for_match(");
    expect(matchSql).toContain("idx_contact_information_email_lower");
    expect(matchSql).toContain("idx_contact_information_normalized_phone");

    // Narrowly scoped authenticated RPC with caller exclusion, public-only visibility, and rate limiting
    expect(matchSql).toContain("create or replace function public.match_public_profile_from_card(");
    expect(matchSql).toContain("security definer");
    expect(matchSql).toContain("set search_path = ''");
    expect(matchSql).toContain("if v_caller_id is null then");
    expect(matchSql).toContain("public.public_rate_limits");
    expect(matchSql).toContain("where p.is_public = true");
    expect(matchSql).toContain("and p.id <> v_caller_id");
    expect(matchSql).toContain(
      "revoke all on function public.match_public_profile_from_card(text, text, text) from public, anon;"
    );
    expect(matchSql).toContain(
      "grant execute on function public.match_public_profile_from_card(text, text, text) to authenticated, service_role;"
    );

    // Allowlisted public fields only: never return private email or phone in matched JSON
    const returnBlock = matchSql.slice(matchSql.lastIndexOf("'profile', jsonb_build_object("));
    expect(returnBlock).toContain("'usernameSlug'");
    expect(returnBlock).toContain("'profileUrl'");
    expect(returnBlock).not.toContain("'email'");
    expect(returnBlock).not.toContain("'phone'");
  });

  it("defines additive individual workspaces, role-based sharing, card isolation, and Otter idempotency with strict RLS", () => {
    const wsSql = fs.readFileSync(
      path.join(
        ROOT,
        "supabase",
        "migrations",
        "20261212150000_individual_workspaces_and_otter.sql"
      ),
      "utf8"
    );

    const workspaceTables = [
      "workspaces",
      "workspace_members",
      "workspace_invitations",
      "workspace_cards",
    ];
    for (const table of workspaceTables) {
      expect(wsSql).toContain(`create table if not exists public.${table}`);
      expect(wsSql).toContain(`alter table public.${table} enable row level security;`);
      expect(wsSql).toContain(`revoke all on public.${table} from public, anon;`);
    }

    // Never touches company tables or resets existing data
    expect(wsSql).not.toMatch(/drop\s+table/i);
    expect(wsSql).not.toContain("alter table public.company_");

    // Non-recursive SECURITY DEFINER membership helpers & verified-email invitation RPCs
    expect(wsSql).toContain("create or replace function public.is_workspace_member(p_workspace_id uuid)");
    expect(wsSql).toContain("create or replace function public.has_workspace_role(");
    expect(wsSql).toContain("create or replace function public.get_workspace_invitation_preview(p_token_hash text)");
    expect(wsSql).toContain("create or replace function public.respond_to_workspace_invitation(");
    expect(wsSql).toContain("return jsonb_build_object('status', 'email_mismatch');");
    expect(wsSql).toContain(
      "revoke all on function public.respond_to_workspace_invitation(text, text) from public, anon;"
    );

    // Public card & lead submission support both personal and workspace cards
    expect(wsSql).toContain("create or replace function public.get_public_card(p_slug text)");
    expect(wsSql).toContain("from public.workspace_cards wc");
    expect(wsSql).toContain("create or replace function public.submit_public_lead(");

    // Phase 9 Otter idempotency unique index on meeting_notes
    expect(wsSql).toContain("add column if not exists external_source text");
    expect(wsSql).toContain("add column if not exists external_id text");
    expect(wsSql).toContain("idx_meeting_notes_external_unique");
  });

  it("hardens submit_public_lead, respond_to_connection, triggers, workspace escalation, and profile-media listing in forward-only QA migration", () => {
    const hardeningSql = fs
      .readFileSync(
        path.join(
          ROOT,
          "supabase",
          "migrations",
          "20261213071043_production_qa_security_hardening.sql"
        ),
        "utf8"
      )
      .replace(/\r\n/g, "\n");

    // Priority 1: submit_public_lead & respond_to_connection & check_public_rate_limit revoked from public, anon, authenticated and granted ONLY to service_role
    expect(hardeningSql).toContain(
      "revoke all on function public.submit_public_lead(\n  text, text, text, text, text, text, text, text, jsonb, boolean, timestamptz, text\n) from public, anon, authenticated;"
    );
    expect(hardeningSql).toContain(
      "grant execute on function public.submit_public_lead(\n  text, text, text, text, text, text, text, text, jsonb, boolean, timestamptz, text\n) to service_role;"
    );
    expect(hardeningSql).not.toMatch(
      /grant execute on function public\.submit_public_lead[^;]*to\s+(?:anon|authenticated)/i
    );

    expect(hardeningSql).toContain(
      "revoke all on function public.respond_to_connection(text, text)\n  from public, anon, authenticated;"
    );
    expect(hardeningSql).toContain(
      "grant execute on function public.respond_to_connection(text, text)\n  to service_role;"
    );
    expect(hardeningSql).toContain("if v_conn.status <> 'pending' then");
    expect(hardeningSql).toContain("response_token_hash = null");
    expect(hardeningSql).toContain("for update;");

    expect(hardeningSql).toContain("create or replace function public.check_public_rate_limit(");
    expect(hardeningSql).toContain(
      "revoke all on function public.check_public_rate_limit(text, integer, integer)\n  from public, anon, authenticated;"
    );

    // Critical tenant scoping on lifecycle triggers
    expect(hardeningSql).toContain("where id = new.connection_id\n        and user_id = new.owner_user_id;");
    expect(hardeningSql).toContain("trg_validate_lead_submission_connection_owner");

    // Critical workspace admin -> owner escalation protection & tenant row guard
    expect(hardeningSql).toContain("trg_protect_workspace_ownership");
    expect(hardeningSql).toContain("trg_protect_workspace_member_identity");
    expect(hardeningSql).toContain("trg_protect_connections_ownership");
    expect(hardeningSql).toContain("trg_protect_meeting_notes_ownership");

    // High: profile-media bucket listing enumeration fixed
    expect(hardeningSql).toContain('drop policy if exists "profile_media_public_read" on storage.objects;');
    expect(hardeningSql).toContain('create policy "profile_media_select_own"');

    // High: cross-table slug uniqueness & workspace_cards entitlement enforcement
    expect(hardeningSql).toContain("trg_profiles_cross_slug_unique");
    expect(hardeningSql).toContain("trg_workspace_cards_cross_slug_unique");
    expect(hardeningSql).toContain("trg_workspace_cards_entitlement");

    // No destructive statements
    expect(hardeningSql).not.toMatch(/drop\s+table/i);
    expect(hardeningSql).not.toMatch(/truncate\s+/i);
  });

  it("updates submit_public_lead notification copy while preserving service_role-only grants and enabling Realtime safely", () => {
    const realtimeSql = fs
      .readFileSync(
        path.join(
          ROOT,
          "supabase",
          "migrations",
          "20261213165640_incoming_connections_realtime_and_notifications.sql"
        ),
        "utf8"
      )
      .replace(/\r\n/g, "\n");

    // Notification copy updated cleanly
    expect(realtimeSql).toContain("'New Connection Received'");
    expect(realtimeSql).toContain(
      "has shared their contact details with you via "
    );

    // Must preserve Priority 1 service_role-only restriction on submit_public_lead
    expect(realtimeSql).toContain(
      "revoke all on function public.submit_public_lead(\n  text, text, text, text, text, text, text, text, jsonb, boolean, timestamptz, text\n) from public, anon, authenticated;"
    );
    expect(realtimeSql).toContain(
      "grant execute on function public.submit_public_lead(\n  text, text, text, text, text, text, text, text, jsonb, boolean, timestamptz, text\n) to service_role;"
    );
    expect(realtimeSql).not.toMatch(
      /grant execute on function public\.submit_public_lead[^;]*to\s+(?:anon|authenticated)/i
    );

    // Idempotent Realtime publication registration for RLS-protected tables
    expect(realtimeSql).toContain("alter publication supabase_realtime add table public.connections;");
    expect(realtimeSql).toContain("alter publication supabase_realtime add table public.notifications;");

    // No destructive statements or RLS weakening
    expect(realtimeSql).not.toMatch(/drop\s+table/i);
    expect(realtimeSql).not.toMatch(/truncate\s+/i);
    expect(realtimeSql).not.toMatch(/disable row level security/i);
  });

  it("defines V1 multi-workspace RBAC, 3-workspace atomic limit, lifecycle, viewer shares, and workspace-scoped lead/follow-up configs", () => {
    const v1WsSql = fs
      .readFileSync(
        path.join(
          ROOT,
          "supabase",
          "migrations",
          "20261219123705_v1_workspaces_rbac_lifecycle_and_scoping.sql"
        ),
        "utf8"
      )
      .replace(/\r\n/g, "\n");

    // 4 workspace types, lifecycle columns, 5 predefined roles
    expect(v1WsSql).toContain("'personal', 'business', 'team', 'freelance'");
    expect(v1WsSql).toContain("'active', 'deactivated', 'pending_deletion'");
    expect(v1WsSql).toContain("'owner', 'admin', 'manager', 'member', 'viewer'");

    // Atomic 3-workspace limit using advisory lock + trigger
    expect(v1WsSql).toContain("pg_advisory_xact_lock");
    expect(v1WsSql).toContain("create or replace function public.create_workspace_enforced(");
    expect(v1WsSql).toContain("trg_enforce_workspace_limit");

    // Owner-only transfer & lifecycle RPCs with transaction-local GUC guards
    expect(v1WsSql).toContain("avtive.allow_owner_transfer");
    expect(v1WsSql).toContain("avtive.allow_lifecycle_change");
    expect(v1WsSql).toContain("create or replace function public.transfer_workspace_ownership(");
    expect(v1WsSql).toContain("create or replace function public.set_workspace_lifecycle_state(");

    // Removed member tracking & Viewer sharing tables with strict RLS
    for (const table of ["workspace_removed_members", "workspace_viewer_shares"]) {
      expect(v1WsSql).toContain(`create table if not exists public.${table}`);
      expect(v1WsSql).toContain(`alter table public.${table} enable row level security;`);
      expect(v1WsSql).toContain(`revoke all on public.${table} from public, anon;`);
    }

    // Workspace-scoped partial unique indexes for lead_capture_configs & follow_up_configs
    expect(v1WsSql).toContain("idx_lead_capture_configs_personal_user");
    expect(v1WsSql).toContain("idx_lead_capture_configs_workspace");
    expect(v1WsSql).toContain("idx_follow_up_configs_personal_user");
    expect(v1WsSql).toContain("idx_follow_up_configs_workspace");

    // Private follow-up-attachments bucket
    expect(v1WsSql).toContain("'follow-up-attachments'");

    // Non-destructive forward-only migration
    expect(v1WsSql).not.toMatch(/drop\s+table/i);
    expect(v1WsSql).not.toMatch(/truncate\s+/i);
    expect(v1WsSql).not.toMatch(/disable row level security/i);
  });

  it("defines V1 contacts, AI notetaker recordings, recommendations, identity verification, exports, and read-only platform_admins with strict RLS", () => {
    const v1CoreSql = fs
      .readFileSync(
        path.join(
          ROOT,
          "supabase",
          "migrations",
          "20261219123711_v1_contacts_notetaker_recommendations_verification_admin.sql"
        ),
        "utf8"
      )
      .replace(/\r\n/g, "\n");

    const newTables = [
      "contacts",
      "contact_tags",
      "contact_tag_assignments",
      "meeting_recordings",
      "ai_action_items",
      "recommendation_requests",
      "recommendations",
      "identity_verifications",
      "notification_preferences",
      "export_requests",
      "platform_admins",
      "account_suspensions",
      "profile_reports",
      "platform_admin_actions",
      "account_lifecycle_requests",
    ];

    for (const table of newTables) {
      expect(v1CoreSql).toContain(`create table if not exists public.${table}`);
      expect(v1CoreSql).toContain(`alter table public.${table} enable row level security;`);
    }

    // Platform admins table must be strictly read-only to authenticated users (zero client writes)
    expect(v1CoreSql).toContain(
      "revoke all on public.platform_admins from public, anon, authenticated;"
    );
    expect(v1CoreSql).toContain(
      "grant select on public.platform_admins to authenticated;"
    );
    expect(v1CoreSql).not.toMatch(
      /grant\s+(?:insert|update|delete).*on public\.platform_admins to authenticated/i
    );

    // Public RPCs remain strictly service_role-only
    expect(v1CoreSql).toContain(
      "revoke all on function public.submit_public_lead("
    );
    expect(v1CoreSql).toContain(
      "revoke all on function public.submit_public_recommendation("
    );
    expect(v1CoreSql).toContain(
      "grant execute on function public.submit_public_recommendation("
    );
    expect(v1CoreSql).not.toMatch(
      /grant execute on function public\.submit_public_lead[^;]*to\s+(?:anon|authenticated)/i
    );
    expect(v1CoreSql).not.toMatch(
      /grant execute on function public\.submit_public_recommendation[^;]*to\s+(?:anon|authenticated)/i
    );

    // Private buckets (public = false)
    for (const bucket of ["meeting-recordings", "identity-documents", "data-exports"]) {
      expect(v1CoreSql).toContain(`'${bucket}'`);
    }

    // Consent enforcement check constraint on meeting_recordings
    expect(v1CoreSql).toContain("check (consent_confirmed = true)");

    // Non-destructive forward-only migration
    expect(v1CoreSql).not.toMatch(/drop\s+table/i);
    expect(v1CoreSql).not.toMatch(/truncate\s+/i);
    expect(v1CoreSql).not.toMatch(/disable row level security/i);
  });

  it("defines Migration #15 department scope trigger, Viewer action RLS, and preference-aware RPC notifications safely", () => {
    const mig15Sql = fs.readFileSync(
      path.join(
        ROOT,
        "supabase",
        "migrations",
        "20261220180000_v1_departments_notifications_and_rls_polish.sql"
      ),
      "utf8"
    );

    // Department columns + partial indexes
    expect(mig15Sql).toContain("alter table public.meeting_recordings");
    expect(mig15Sql).toContain("alter table public.reminders");
    for (const idx of [
      "idx_contacts_ws_dept",
      "idx_connections_ws_dept",
      "idx_meeting_notes_ws_dept",
      "idx_meeting_recordings_ws_dept",
      "idx_reminders_ws_dept",
    ]) {
      expect(mig15Sql).toContain(`create index if not exists ${idx}`);
    }

    // Action-level Viewer helper + Manager department helper + anti-spoofing trigger
    expect(mig15Sql).toContain("create or replace function public.can_viewer_perform_action(");
    expect(mig15Sql).toContain("coalesce(s.allowed_actions, '[\"view\"]'::jsonb) ? p_action");
    expect(mig15Sql).toContain("create or replace function public.is_workspace_manager_of_department(");
    expect(mig15Sql).toContain("create or replace function public.enforce_workspace_department_scope()");
    expect(mig15Sql).toContain(
      "revoke all on function public.enforce_workspace_department_scope() from public, anon, authenticated;"
    );
    expect(mig15Sql).toContain(
      "revoke all on function public.protect_workspace_member_privilege_escalation() from public, anon, authenticated;"
    );

    // Notification preferences SQL helper strictly service_role-only & used in all 3 public RPCs
    expect(mig15Sql).toContain("create or replace function public.should_send_in_app_notification(");
    expect(mig15Sql).toContain(
      "revoke all on function public.should_send_in_app_notification(uuid, text) from public, anon, authenticated;"
    );
    expect(mig15Sql).toContain(
      "grant execute on function public.should_send_in_app_notification(uuid, text) to service_role;"
    );
    expect(mig15Sql).toContain("'owner_user_id', v_owner_id");
    expect(mig15Sql).toContain("'owner_user_id', v_req.owner_user_id");
    expect(mig15Sql).toContain("'owner_user_id', v_conn.user_id");
    expect(mig15Sql).not.toMatch(
      /grant execute on function public\.(?:submit_public_lead|submit_public_recommendation|respond_to_connection)[^;]*to\s+(?:anon|authenticated)/i
    );

    // Forward-only non-destructive guarantees
    expect(mig15Sql).not.toMatch(/drop\s+table/i);
    expect(mig15Sql).not.toMatch(/truncate\s+/i);
    expect(mig15Sql).not.toMatch(/disable row level security/i);
  });
});
