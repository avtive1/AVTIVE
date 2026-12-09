# Milestone 1 Architecture Validation & Conflict Log

Verified comparison between `docs/architecture/Avtive_System_Architecture_Document.pdf`, `docs/design-reference/Avtive.pdf`, `docs/development/Avtive_Product_Workflow_v0.2.md`, `docs/development/folder-structure.md`, and the current repository state.

## 1. Repository & Architecture Alignment

- **Route groups (`src/app/`):**
  - `(auth)/`: Implemented (`/signup`, `/register`, `/login`, `/verify-email`, `/referral-code`, `/forgot-password`, `/reset-password`, `/update-password`, `/auth/callback`).
  - `(workspace)/`: Implemented (`/onboarding/*`, `/dashboard`) guarded server-side by `src/app/(workspace)/layout.tsx`.
  - `(public)/`: Intentionally empty in Milestone 1 (marketing landing page and public `/[username]` digital cards are out of scope for Milestone 1).
- **Feature modules (`src/features/`):** `auth`, `onboarding`, and `dashboard` created with co-located types, schemas, queries, actions, and components.
- **Supabase clients (`src/lib/supabase/`):** Existing `client.ts`, `server.ts`, and `admin.ts` preserved without duplication or hardcoded credentials.
- **Database schema (`src/types/database.types.ts` vs `supabase/migrations/`):**
  - The 8 typed tables (`profiles`, `contact_information`, `social_links`, `profile_expertise_skills`, `user_settings`, `company_profiles`, `company_contacts`, `company_social_links`) match Stage 1 baseline types, **but `supabase/migrations/` currently contains only `.gitkeep` (no committed SQL DDL or RLS policies yet).**
  - Additional tables not in the 8-table baseline are required before future milestones (`referral_codes`, `connections` / meetings, `leads`, public card `slug` & visibility settings, storage buckets for resumes/avatars). None were created in Milestone 1 per restriction.

## 2. Visual, Spec & Workflow Conflicts Observed

1. **Welcome Back Screen & Website Hand Artwork vs. Main App Entry:**
   - Explicit `"Welcome back"` heading (`Avtive.pdf` Page 65) belongs to the separate Conference Card login flow, and the website hand illustrations (`lefthand.png`, `righthand.png`) appear only in marketing/email references (`Pages 83–87, 91`).
   - Milestone 1 starts `/` at the main application entry screen (`Avtive.pdf` Page 18 `My Team` / `My Self` with sky-cloud background and `avtive` branding) and connects directly to Page 2/3 Register & Login.
2. **Missing Onboarding Screens for Step 2 & Step 4:**
   - `Avtive.pdf` Pages 6 and 7 depict a 4-step stepper (`1 Get Started` -> `2 Pick Your Style` -> `3 Add Details` -> `4 Get Your Digital Card`), but the PDF contains no onboarding screens for Step 2 or Step 4. Step 2 template preview images appear later in Settings (`Page 24`).
   - `OnboardingStepper` renders all 4 labels faithfully; Step 1 routes to Step 3 (`Add Details`) and `Update` routes to `/dashboard` without inventing unapproved Step 2 or Step 4 screens.
3. **4-Digit UI vs. 6-Digit Supabase Email OTP (`Pages 45, 55`):**
   - `Avtive.pdf` Pages 45 and 55 draw 4 digit boxes, whereas Supabase Auth email verification OTP tokens use 6 digits. `VerifyEmailForm` renders a 6-digit OTP input to remain compatible with real Supabase verification.
4. **Forgot Password Email Enumeration (`Page 22` vs. Architecture Doc Section 5.4):**
   - `Avtive.pdf` Page 22 displays `"This email is not registered"`, which violates Architecture Document Section 5.4 (OWASP account-enumeration mitigation).
   - `POST /api/auth/forgot-password` returns a generic 200 success message after calling `supabase.auth.resetPasswordForEmail` when Supabase is configured, and 503 when unconfigured.
5. **Unconfigured Third-Party / Future Services:**
   - **Referral code (`Pages 4, 21`):** Validation works client-side, and submission honestly notifies users that no `referral_codes` service is connected.
   - **Resume upload & LinkedIn import (`Pages 23, 33, 34`):** Validates file format/size (`JPEG/PNG/PDF/MP4 <= 50 MB`) and LinkedIn URL host/path without pretending server-side parsing or scraping occurred.
   - **Dashboard out-of-scope links & AI tiles (`Page 10`):** Unapproved HR navigation (`Time Off`, `Projects`, `Teams`, `Integrations`, `Benefits`, `Documents`) and hardcoded `Sophia Williams` / `Aug, 2023` sample meetings were removed. The 6 visible feature tiles (`Effortless Sharing`, `Smart Notes`, `Card Scanner`, `Chatbot`, `Auto-Reminder`, `Linked Accounts`) render in the Page 10 layout clearly marked `"Not enabled"` and non-interactive.
