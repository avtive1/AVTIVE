# Avtive Database Schema, RLS & Storage Architecture

Verified schema specification aligning `docs/architecture/Avtive_System_Architecture_Document.pdf` (`AVT-ARCH-001`), **AVTIVE V1 Product Definition and Development Blueprint (Version 1.0)**, existing queries in `src/features/`, and all versioned SQL migrations under `supabase/migrations/` for the connected Supabase project (`https://qjcrakuoeuwczqklinba.supabase.co`).

## 1. Versioned Migration Inventory

| # | Migration File | Remote Status | Summary |
|---|---|---|---|
| 1 | `202612090001_core_application_tables.sql` | **Applied Remotely** | 8 core tables (`profiles`, `contact_information`, `social_links`, `profile_expertise_skills`, `user_settings`, `company_profiles`, `company_contacts`, `company_social_links`) + owner RLS |
| 2 | `202612090002_private_resumes_storage.sql` | **Applied Remotely** | Private `resumes` Storage bucket (10 MB, PDF/DOCX/TXT) + `<auth.uid()>/...` RLS |
| 3 | `20261210083524_individual_profile_and_entitlements.sql` | **Applied Remotely** | Additive columns on `profiles`, `contact_information`, `user_settings`; server-managed `user_entitlements`; DB trigger `enforce_subscription_entitlement()`; column-allowlisted `get_public_card(p_slug)` RPC |
| 4 | `20261210083722_individual_media_storage.sql` | **Applied Remotely** | `profile-media` bucket (5 MB, JPEG/PNG/WebP — no SVG) and private `card-scans` bucket (10 MB) |
| 5 | `20261210091749_individual_sharing_configs.sql` | **Applied Remotely** | `sharing_configs` (1:1 per user) for QR code, Event Badge, Virtual Background, and Email Signature presets |
| 6 | `20261210093507_individual_leads_connections_scheduler.sql` | **Applied Remotely** | `connections`, `lead_capture_configs`, `lead_submissions`, `follow_up_configs`, `reminders`, `scheduled_jobs`, `notifications`, server-only `public_rate_limits`; cancellation triggers; `submit_public_lead`, `get_connection_invite_summary`, `respond_to_connection` RPCs |
| 7 | `20261210102522_individual_dashboard_integrations.sql` | **Applied Remotely** | `meeting_notes`, `linked_accounts`, and server-only `linked_account_secrets` |
| 8 | `20261212074436_card_scan_matching_and_handle.sql` | **Applied Remotely** | `connections.contact_handle`, phone normalization indexes, and `match_public_profile_from_card` RPC |
| 9 | `20261212150000_individual_workspaces_and_otter.sql` | **Applied Remotely** | `workspaces`, `workspace_members`, `workspace_invitations`, `workspace_cards`, and Otter idempotency columns on `meeting_notes` |
| 10 | `20261213071043_production_qa_security_hardening.sql` | **Applied Remotely** | `service_role`-only grants on `submit_public_lead`/`respond_to_connection`/`check_public_rate_limit`, ownership triggers, cross-table slug uniqueness, and profile-media listing fix |
| 11 | `20261213165640_incoming_connections_realtime_and_notifications.sql` | **Applied Remotely** | Updated incoming connection notification copy + Realtime publication for `connections` & `notifications` |
| 12 | `20261219123705_v1_workspaces_rbac_lifecycle_and_scoping.sql` | **Applied Remotely** | V1 4 workspace types, lifecycle columns (`active`/`deactivated`/`pending_deletion`, 30-day recovery), 5 predefined roles (`owner`/`admin`/`manager`/`member`/`viewer`), atomic 3-workspace cap (`pg_advisory_xact_lock` + `create_workspace_enforced` + trigger), `workspace_removed_members`, `workspace_viewer_shares`, GUC-protected `transfer_workspace_ownership` & `set_workspace_lifecycle_state`, `visibility_config` on `profiles` & `workspace_cards`, workspace-scoped `lead_capture_configs`/`follow_up_configs`/`scheduled_jobs` partial unique indexes, and private `follow-up-attachments` bucket |
| 13 | `20261219123711_v1_contacts_notetaker_recommendations_verification_admin.sql` | **Applied Remotely** | V1 `contacts`, `contact_tags`, `contact_tag_assignments`, `meeting_recordings` (with `consent_confirmed = true` check & 90-day retention), `ai_action_items`, `recommendation_requests`, `recommendations`, `identity_verifications`, `notification_preferences`, `export_requests`, read-only `platform_admins`, `account_suspensions`, `profile_reports`, `platform_admin_actions`, `account_lifecycle_requests`; private buckets (`meeting-recordings`, `identity-documents`, `data-exports`); updated `get_public_card`, `submit_public_lead`, and `service_role`-only recommendation RPCs |
| 14 | `20261220120000_v1_qa_security_rbac_and_schema_hardening.sql` | **Applied Remotely** | QA hardening: fixes `auth_rls_initplan` on `workspace_invitations_select_authorized`, revokes `anon`/`authenticated` EXECUTE on `rls_auto_enable()` & `is_user_suspended(uuid)`, blocks `viewer` writes on `connections`/`meeting_notes`, prevents Admin `workspace_members` bypass/`data_access_since` tampering, adds `UPDATE` RLS on `workspace_removed_members`, aligns `recommendation_requests` RLS, restricts direct `scheduled_jobs` inserts against spam forgery, scopes `connections` `dedupe_key` per workspace, adds `'composite'` to `identity_verifications`, and hardens `match_public_profile_from_card` & `get_workspace_invitation_preview` |

### Verified Supabase CLI Commands (Dry-Run First)

```bash
.\node_modules\.bin\supabase.cmd migration list --remote
"" | .\node_modules\.bin\supabase.cmd db push --remote --dry-run
# Run only after explicit owner review & approval:
"" | .\node_modules\.bin\supabase.cmd db push --remote
```

## 2. V1 New Tables, Ownership & RLS Matrix

Every table enables `ROW LEVEL SECURITY`. Direct `public` and `anon` privileges are revoked across all tables.

| Table | Scope & Isolation | Client Grants | Security Notes |
|---|---|---|---|
| `workspace_removed_members` | Workspace Owner/Admin read; Owner-only rejoin control | `authenticated` scoped by RLS | Enforces prior-data cutoff (`data_access_since`) upon rejoin |
| `workspace_viewer_shares` | Workspace Owner/Admin manage; Viewer reads own active shares | `authenticated` scoped by RLS | Immediate revocation (`revoked_at`) removes RLS visibility |
| `contacts`, `contact_tags`, `contact_tag_assignments` | Personal (`workspace_id IS NULL`) or active workspace via `is_workspace_record_visible_to_caller` | `authenticated` CRUD under RLS | Separates `confirmed_avtive_connection` vs `captured_contact` |
| `meeting_recordings` | Personal or active workspace owner/member | `authenticated` CRUD under RLS | Enforces `consent_confirmed = true` check constraint + 90-day `retention_expires_at`; private bucket only |
| `ai_action_items` | Owner, workspace scope, or `assigned_to_user_id` | `authenticated` CRUD under RLS | Supports Blueprint commitment responsibility assignment |
| `recommendation_requests`, `recommendations` | Personal (`owner_user_id`) or workspace (`workspace_id`) | `authenticated` CRUD under RLS | Public submission strictly via `service_role` RPC; only `published_on_profile` exposed by `get_public_card` |
| `identity_verifications` | `user_id = auth.uid()` | `authenticated` SELECT + INSERT (`status = 'pending'` only) | Users can NEVER self-approve; reviews executed via `service_role` Platform Admin actions |
| `notification_preferences` | `user_id = auth.uid()` | `authenticated` CRUD | Independent In-App & Email toggles for Workspace and Networking events |
| `export_requests` | `user_id = auth.uid()` + active workspace | `authenticated` CRUD | Private expiring download tracking |
| `platform_admins` | `user_id = auth.uid()` | `authenticated` **SELECT ONLY** | Zero client writes; NEVER trusts `user_metadata`; bootstrap via `service_role`/SQL |
| `account_suspensions` | `user_id = auth.uid()` read-only | `authenticated` **SELECT ONLY** | Managed strictly by Platform Admins via `service_role` |
| `profile_reports`, `platform_admin_actions` | Server-only (`service_role`) | **NONE** for `anon`/`authenticated` | Admin governance log is distinct from deferred workspace activity logs |
| `account_lifecycle_requests` | `user_id = auth.uid()` | `authenticated` SELECT/INSERT/UPDATE | Temporary deactivation & permanent deletion request tracking |

## 3. Storage Buckets & Policies

| Bucket | Public Read | Size Limit | Purpose & RLS Isolation |
|---|---|---|---|
| `resumes` | `false` (Private) | 10 MB | Onboarding resume files (`<auth.uid()>/...` only) |
| `profile-media` | `true` (Direct URL) | 5 MB | Avatar/cover images (JPG/PNG/WebP; SVG blocked; listing restricted to owner) |
| `card-scans` | `false` (Private) | 10 MB | Business card scan uploads (`<auth.uid()>/...` only) |
| `follow-up-attachments` | `false` (Private) | 10 MB | Workspace follow-up email attachments (`<auth.uid()>/...` only) |
| `meeting-recordings` | `false` (Private) | 25 MB | Consented AI Notetaker audio clips (`<auth.uid()>/...` only; never public) |
| `identity-documents` | `false` (Private) | 10 MB | Private KYC/ID verification files (`<auth.uid()>/...`; Admin reads via 60s signed URLs) |
| `data-exports` | `false` (Private) | 50 MB | Generated CSV/PDF/ZIP export files (`<auth.uid()>/...`; short-lived signed downloads) |
