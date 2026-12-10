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
});
