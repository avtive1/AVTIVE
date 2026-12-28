import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  AVTIVE_EMAIL_LOGO_URL,
  buildAvtiveEmailLogoHtml,
  buildConnectionAcceptedContactEmail,
  buildNewConnectionOwnerEmail,
} from "@/features/notifications/connection-emails";

const ROOT = process.cwd();

function readSrc(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), "utf8");
}

describe("AVTIVE V1 — Complete Product Flows", () => {
  it("pins the auth portrait panel with overflow-x-clip instead of overflow-x-hidden", () => {
    const layout = readSrc("src/features/auth/components/AuthSplitLayout.tsx");
    expect(layout).toContain("overflow-x-clip");
    expect(layout).not.toContain("overflow-x-hidden");
    expect(layout).toContain("lg:sticky lg:top-0 lg:h-dvh");
  });

  it("sets no-store Cache-Control headers on protected routes in Supabase proxy", () => {
    const proxy = readSrc("src/lib/supabase/proxy.ts");
    expect(proxy).toContain("no-store, no-cache, must-revalidate, private");
    expect(proxy).toContain('supabaseResponse.headers.set("Pragma", "no-cache")');
  });

  it("locks scroll and blocks dismissal until submission on blocking PublicLeadCaptureModal", () => {
    const client = readSrc("src/features/leads/components/PublicCardClient.tsx");
    const modal = readSrc("src/features/leads/components/PublicLeadCaptureModal.tsx");

    expect(client).toContain("blocking={autoOpenLeadCapture}");
    expect(modal).toContain('document.documentElement.style.overflow = "hidden"');
    expect(modal).toContain('document.body.style.overflow = "hidden"');
    expect(modal).toContain('document.body.style.overscrollBehavior = "none"');
    expect(modal).toContain("Would you like to confirm this connection?");
  });

  it("includes the centralized official Avtive logo in all transactional emails", () => {
    expect(AVTIVE_EMAIL_LOGO_URL).toBe(
      "https://www.avtive.app/images/brand/avtive-logo-transparent.png"
    );
    expect(buildAvtiveEmailLogoHtml()).toContain(AVTIVE_EMAIL_LOGO_URL);

    const ownerEmail = buildNewConnectionOwnerEmail({
      visitorName: "Alex",
      siteUrl: "https://www.avtive.app",
    });
    const acceptedEmail = buildConnectionAcceptedContactEmail({
      contactName: "Alex",
      ownerName: "Sara",
      publicSlug: "sara",
      siteUrl: "https://www.avtive.app",
    });
    expect(ownerEmail.html).toContain(AVTIVE_EMAIL_LOGO_URL);
    expect(acceptedEmail.html).toContain(AVTIVE_EMAIL_LOGO_URL);

    const workspacesActions = readSrc("src/features/workspaces/workspaces.actions.ts");
    expect(workspacesActions).toContain("buildAvtiveEmailLogoHtml()");
  });

  it("mirrors accepted connections atomically and idempotently to Person B inside didTransitionToAccepted", () => {
    const leadsActions = readSrc("src/features/leads/leads.actions.ts");
    expect(leadsActions).toContain("async function mirrorAcceptedConnectionToSubmitter");
    expect(leadsActions).toContain("const dedupeKey = `mirror:${params.ownerConnectionId}`;");
    expect(leadsActions).toContain("matched_avtive_user_id: submitterUserId");
    expect(leadsActions).toContain("relationship_type: \"confirmed_avtive_connection\"");
    expect(leadsActions).toContain("didTransitionToAccepted");
  });

  it("disables Recommendations and Data Export as Coming Soon and provides a profile drop-up menu", () => {
    const sidebar = readSrc("src/features/dashboard/components/DashboardSidebar.tsx");
    expect(sidebar).toContain('aria-disabled="true"');
    expect(sidebar).toContain("Coming Soon");
    expect(sidebar).toContain("Personalize");
    expect(sidebar).toContain('aria-haspopup="menu"');
    expect(sidebar).toContain('bottom-full left-0');
    expect(sidebar).not.toContain('href="/recommendations"');
    expect(sidebar).not.toContain('href="/exports"');
  });

  it("simplifies ChatbotWorkspace to one minimal Ask anything... input without prompt cards or reminder drawer", () => {
    const chatbot = readSrc("src/features/dashboard/components/ChatbotWorkspace.tsx");
    expect(chatbot).toContain('placeholder="Ask anything..."');
    expect(chatbot).not.toContain("QUICK_PROMPTS");
    expect(chatbot).not.toContain("Prepare Reminder");
  });

  it("renders the public profile URL as read-only with a Copy action in UserInfoFormSection", () => {
    const userInfo = readSrc("src/features/profile/components/UserInfoFormSection.tsx");
    expect(userInfo).toContain('aria-readonly="true"');
    expect(userInfo).toContain("Public Profile URL");
    expect(userInfo).toContain("handleCopyPublicUrl");
    expect(userInfo).not.toContain('id="profile-slug"');
  });

  it("removes tag UI from ContactsWorkspace and adds a Disconnect confirmation dialog", () => {
    const contacts = readSrc("src/features/contacts/components/ContactsWorkspace.tsx");
    expect(contacts).not.toContain("Workspace Tags:");
    expect(contacts).not.toContain("Assign Tags");
    expect(contacts).not.toContain("handleCreateTag");
    expect(contacts).not.toContain("or tag");
    expect(contacts).toContain("Disconnect contact?");
    expect(contacts).toContain("disconnectModalRef");
  });

  it("replaces repeated visible Complete text in SectionStatusBadge with accessible icon badges", () => {
    const badge = readSrc("src/features/profile/components/MissingFieldBadge.tsx");
    expect(badge).toContain('aria-label="Complete"');
    expect(badge).toContain('title="Complete"');
    expect(badge).not.toContain("<span>Complete</span>");
  });

  it("uses buildAvtiveEmailLogoHtml in auth-notifications instead of Unicode diamond text", () => {
    const authNotif = readSrc("src/lib/auth/auth-notifications.ts");
    expect(authNotif).toContain("buildAvtiveEmailLogoHtml()");
    expect(authNotif).not.toContain("&#9670;");
  });

  it("enforces session-aware redirects on /, /login, /signup, and /register in proxy", () => {
    const proxy = readSrc("src/lib/supabase/proxy.ts");
    expect(proxy).toContain("isSessionAwareEntryRoute");
    expect(proxy).toContain('new URL("/dashboard", request.url)');
    expect(proxy).toContain('nextParam.startsWith("/workspaces/invite/")');
  });

  it("exposes distinct Sign Up and Log In actions across marketing surfaces", () => {
    for (const rel of [
      "src/features/marketing/components/MarketingNavbar.tsx",
      "src/features/marketing/components/HeroSection.tsx",
      "src/features/marketing/components/BetaAccessSection.tsx",
      "src/features/marketing/components/MarketingFooter.tsx",
    ]) {
      const src = readSrc(rel);
      expect(src).toContain("Sign Up");
      expect(src).toContain("Log In");
      expect(src).not.toContain("Login / Sign Up");
    }
  });

  it("shows the one-time team workspace creation popup ONLY for My Team users after individual onboarding completion", () => {
    const modal = readSrc("src/features/workspaces/components/TeamCreationPromptModal.tsx");
    const addDetails = readSrc("src/features/onboarding/components/AddDetailsForm.tsx");
    const cardStep = readSrc("src/features/onboarding/components/DigitalCardStep.tsx");
    const dashShell = readSrc("src/features/dashboard/components/DashboardShell.tsx");
    const wsActions = readSrc("src/features/workspaces/workspaces.actions.ts");

    expect(modal).toContain("Would you like to create a team workspace?");
    expect(modal).toContain("Create Team");
    expect(modal).toContain("Continue with Personal Account");
    expect(modal).toContain("recordTeamPromptChoiceAction");
    expect(wsActions).toContain("team_prompt_completed: true");
    expect(addDetails).toContain('accountType === "team"');
    expect(addDetails).toContain("TeamCreationPromptModal");
    expect(cardStep).toContain("isTeamSetupIntent &&");
    expect(cardStep).toContain("TeamCreationPromptModal");
    expect(dashShell).toContain('overview.accountType === "team"');
    expect(dashShell).toContain("TeamCreationPromptModal");
  });

  it("displays only the three V1 verification requirements in VerificationWorkspace", () => {
    const verification = readSrc(
      "src/features/verification/components/VerificationWorkspace.tsx"
    );
    expect(verification).toContain("Complete Profile");
    expect(verification).toContain("Valid Email Address");
    expect(verification).toContain("Valid Phone Number");
    expect(verification).toContain("validateAndNormalizePhone");
  });

  it("pauses direct /recommendations and /exports pages with Coming Soon UI", () => {
    const rec = readSrc("src/app/(workspace)/recommendations/page.tsx");
    const exp = readSrc("src/app/(workspace)/exports/page.tsx");
    expect(rec).toContain("Coming Soon");
    expect(rec).not.toContain("RecommendationsWorkspace");
    expect(exp).toContain("Coming Soon");
    expect(exp).not.toContain("ExportsWorkspace");
  });

  it("includes additive migration for owner-controlled invite sharing and join requests", () => {
    const mig = readSrc(
      "supabase/migrations/20261228163000_v1_workspace_join_requests_and_invite_sharing.sql"
    );
    expect(mig).toContain("allow_member_invite_sharing");
    expect(mig).toContain("CREATE TABLE IF NOT EXISTS public.workspace_join_requests");
    expect(mig).toContain("approve_workspace_join_request");
    expect(mig).toContain("reject_workspace_join_request");
    expect(mig).toContain("ENABLE ROW LEVEL SECURITY");
  });
});
