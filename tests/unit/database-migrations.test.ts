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

    expect(sql).toContain("references auth.users(id) on delete cascade");
    expect(sql).toContain("(select auth.uid())");
    expect(sql).toContain("unique (user_id, platform)");
    expect(sql).not.toMatch(/\bfor all\b/i);
    expect(sql).not.toMatch(/\bto anon\b.*using\s*\(\s*true\s*\)/i);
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
