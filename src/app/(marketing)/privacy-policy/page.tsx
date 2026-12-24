import { Suspense } from "react";
import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { MarketingFooter } from "@/features/marketing/components/MarketingFooter";
import { MarketingNavbar } from "@/features/marketing/components/MarketingNavbar";
import {
  getCanonicalMarketingOrigin,
  normalizeHostname,
} from "@/features/marketing/marketing-links";

const marketingOrigin = getCanonicalMarketingOrigin();

export const metadata: Metadata = {
  title: "Privacy Policy | avtive",
  description:
    "Learn how avtive (Avtive (Private) Limited) collects, uses, stores, and protects your information when you use our digital business card platform.",
  alternates: {
    canonical: `${marketingOrigin}/privacy-policy`,
  },
  openGraph: {
    title: "Privacy Policy | avtive",
    description:
      "Learn how avtive collects, uses, stores, and protects your information.",
    url: `${marketingOrigin}/privacy-policy`,
    siteName: "avtive",
    type: "website",
  },
};

const POLICY_SECTIONS = [
  { id: "introduction", number: "1", title: "Introduction" },
  { id: "information-we-collect", number: "2", title: "Information We Collect" },
  { id: "how-we-use-information", number: "3", title: "How We Use Your Information" },
  { id: "google-sign-in", number: "4", title: "Google Sign-In and Authentication" },
  { id: "data-storage-security", number: "5", title: "Data Storage and Security" },
  { id: "cookies-sessions", number: "6", title: "Cookies and Session Management" },
  { id: "third-party-services", number: "7", title: "Third-Party Services" },
  { id: "information-sharing", number: "8", title: "Information Sharing" },
  { id: "data-retention", number: "9", title: "Data Retention" },
  { id: "user-rights-deletion", number: "10", title: "User Rights and Data Deletion" },
  { id: "childrens-privacy", number: "11", title: "Children's Privacy" },
  { id: "policy-changes", number: "12", title: "Changes to This Privacy Policy" },
  { id: "contact-information", number: "13", title: "Contact Information" },
] as const;

export default async function PrivacyPolicyPage() {
  const hdrs = await headers();
  const currentHost = normalizeHostname(
    hdrs.get("x-forwarded-host") || hdrs.get("host")
  );

  return (
    <Suspense fallback={<div className="min-h-screen bg-white" />}>
      <MarketingNavbar currentHost={currentHost} homeHref="/" />

      <main className="bg-white">
        {/* Header Banner */}
        <section className="border-b border-gray-100 bg-[#F8FBFF]">
          <div className="mx-auto max-w-[1160px] px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
            <p className="text-xs font-semibold tracking-wider text-[#0A3E94] uppercase">
              Legal
            </p>
            <h1 className="mt-2 text-3xl font-bold tracking-tight text-gray-900 sm:text-4xl">
              Privacy Policy
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-graphite sm:text-base">
              This Privacy Policy explains how{" "}
              <strong className="font-semibold text-gray-900">
                Avtive (Private) Limited
              </strong>{" "}
              (&ldquo;avtive&rdquo;, &ldquo;we&rdquo;, &ldquo;us&rdquo;, or
              &ldquo;our&rdquo;) collects, uses, stores, and shares information
              when you visit{" "}
              <Link
                href="/"
                className="font-medium text-[#0A3E94] underline underline-offset-2 hover:text-[#335CFF]"
              >
                https://www.avtive.app
              </Link>{" "}
              and use our web application and digital business card services.
            </p>
            <p className="mt-4 text-xs font-medium text-gray-500">
              Last updated: December 24, 2026
            </p>
          </div>
        </section>

        {/* Main Content */}
        <section className="mx-auto max-w-[1160px] px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
            {/* Table of Contents */}
            <aside className="lg:col-span-4 xl:col-span-3">
              <nav
                aria-label="Privacy policy sections"
                className="rounded-2xl border border-gray-200 bg-[#F9FAFB] p-4 lg:sticky lg:top-24"
              >
                <p className="mb-3 text-xs font-semibold tracking-wider text-gray-500 uppercase">
                  Contents
                </p>
                <ol className="space-y-1.5 text-sm">
                  {POLICY_SECTIONS.map((sec) => (
                    <li key={sec.id}>
                      <a
                        href={`#${sec.id}`}
                        className="block rounded-lg px-2 py-1 text-gray-600 transition-colors hover:bg-white hover:text-[#0A3E94]"
                      >
                        {sec.number}. {sec.title}
                      </a>
                    </li>
                  ))}
                </ol>
              </nav>
            </aside>

            {/* Policy Body */}
            <article className="space-y-10 text-sm leading-7 text-gray-700 sm:text-[15px] lg:col-span-8 xl:col-span-9">
              <section id="introduction" className="scroll-mt-24 space-y-3">
                <h2 className="text-xl font-semibold text-gray-900">
                  1. Introduction
                </h2>
                <p>
                  avtive helps individuals and teams create, customize, and
                  share digital business cards using links, QR codes, NFC
                  interactions, and follow-up tools. Protecting your personal
                  information is important to us.
                </p>
                <p>
                  By creating an account, signing in, sharing a digital card, or
                  submitting information through an avtive contact form, you
                  agree to the practices described in this Privacy Policy.
                </p>
              </section>

              <section id="information-we-collect" className="scroll-mt-24 space-y-3">
                <h2 className="text-xl font-semibold text-gray-900">
                  2. Information We Collect
                </h2>
                <p>
                  We collect only the information needed to provide and operate
                  the features you use:
                </p>
                <ul className="list-disc space-y-2 pl-5">
                  <li>
                    <strong className="font-semibold text-gray-900">
                      Account and Registration Information:
                    </strong>{" "}
                    Your full name, email address, password (handled securely by
                    our authentication provider; we do not store plain-text
                    passwords), email verification status, and account-type
                    preference (Individual / My Self or Team / My Team).
                  </li>
                  <li>
                    <strong className="font-semibold text-gray-900">
                      Profile and Digital Business Card Information:
                    </strong>{" "}
                    Display name, job title/role, organization/company, location
                    or address, short bio/about section, contact email(s), phone
                    number(s) and country code, website URL, social profile
                    links, portfolio links, skills, services, cover letter text,
                    card theme, public URL slug, and visibility settings
                    (public or private).
                  </li>
                  <li>
                    <strong className="font-semibold text-gray-900">
                      Uploaded Files, Images, and Documents:
                    </strong>{" "}
                    Profile photos, cover images, custom QR center logos,
                    virtual background images, optional resumes (PDF, DOCX, or
                    TXT), scanned business card images, voice or meeting
                    recordings (if you choose to upload/record them), lead
                    attachments, and identity verification documents (if you
                    voluntarily apply for a verified badge).
                  </li>
                  <li>
                    <strong className="font-semibold text-gray-900">
                      Contacts, Leads, and Workspace Data:
                    </strong>{" "}
                    Details submitted by visitors who exchange contact
                    information through your public card or lead capture form,
                    meeting notes, follow-up reminders, recommendations,
                    workspace memberships and roles, notification preferences,
                    and support messages you send us.
                  </li>
                  <li>
                    <strong className="font-semibold text-gray-900">
                      Language and Basic Technical Information:
                    </strong>{" "}
                    Your selected interface language, authentication session
                    preference (&ldquo;Keep me logged in&rdquo;), and standard
                    server request metadata required for routing, rate limiting,
                    and security.
                  </li>
                </ul>
                <p className="rounded-xl border border-blue-100 bg-blue-50/60 px-4 py-3 text-xs leading-relaxed text-blue-900 sm:text-sm">
                  <strong>Resume and Document Processing:</strong> Uploaded
                  resumes are parsed locally on our server using document text
                  extraction and local OCR libraries so you can review and edit
                  fields before saving. We do not send uploaded resume files to
                  external AI services for parsing.
                </p>
              </section>

              <section id="how-we-use-information" className="scroll-mt-24 space-y-3">
                <h2 className="text-xl font-semibold text-gray-900">
                  3. How We Use Your Information
                </h2>
                <p>We use collected information strictly to:</p>
                <ul className="list-disc space-y-2 pl-5">
                  <li>
                    Create, verify, secure, and manage your avtive account and
                    workspaces.
                  </li>
                  <li>
                    Build, customize, preview, and publish your digital business
                    card, QR codes, event badges, virtual backgrounds, email
                    signatures, and downloadable vCard (<code>.vcf</code>)
                    files.
                  </li>
                  <li>
                    Extract draft profile details when you upload a resume so
                    you can review and edit them during onboarding.
                  </li>
                  <li>
                    Deliver contact-exchange submissions, reminders, workspace
                    invitations, password resets, email verification codes, and
                    support responses.
                  </li>
                  <li>
                    Prevent abuse, enforce access controls, protect public card
                    integrity, and troubleshoot technical issues.
                  </li>
                </ul>
              </section>

              <section id="google-sign-in" className="scroll-mt-24 space-y-3">
                <h2 className="text-xl font-semibold text-gray-900">
                  4. Google Sign-In and Authentication
                </h2>
                <p>
                  When you choose <strong>Continue with Google</strong>, you
                  authenticate directly through Google&apos;s OAuth 2.0 service
                  via our authentication provider (Supabase Auth).
                </p>
                <ul className="list-disc space-y-2 pl-5">
                  <li>
                    We receive basic identity details made available by your
                    Google account during sign-in (such as your email address,
                    name, and profile picture URL, if provided).
                  </li>
                  <li>
                    We use this information solely to create or sign into your
                    avtive account, pre-fill your basic profile details, and
                    keep your session authenticated.
                  </li>
                  <li>
                    We do <strong>not</strong> access your Gmail inbox, Google
                    Drive files, Google Calendar, or Google Contacts unless you
                    explicitly enable a separate integration that requests that
                    permission in the future.
                  </li>
                  <li>
                    We never sell, rent, or use your Google user data for
                    advertising.
                  </li>
                </ul>
              </section>

              <section id="data-storage-security" className="scroll-mt-24 space-y-3">
                <h2 className="text-xl font-semibold text-gray-900">
                  5. Data Storage and Security
                </h2>
                <p>
                  Application data, user authentication records, and uploaded
                  files are stored using <strong>Supabase</strong> (PostgreSQL
                  database, Supabase Auth, and Supabase Storage). The web
                  application is served over HTTPS via <strong>Vercel</strong>.
                </p>
                <ul className="list-disc space-y-2 pl-5">
                  <li>
                    Access to private account, workspace, lead, and file data is
                    restricted using authenticated sessions, role-based access
                    checks, and database Row Level Security (RLS) policies.
                  </li>
                  <li>
                    Public digital business cards expose only the fields you
                    choose to make visible, and only when your card is set to
                    Public and meets the required profile completion check.
                  </li>
                  <li>
                    Sensitive server credentials and tokens are kept on the
                    server and are not exposed to browser clients.
                  </li>
                </ul>
                <p>
                  While we follow practical security controls to protect your
                  information, no internet service or storage system can be
                  guaranteed 100% secure.
                </p>
              </section>

              <section id="cookies-sessions" className="scroll-mt-24 space-y-3">
                <h2 className="text-xl font-semibold text-gray-900">
                  6. Cookies and Session Management
                </h2>
                <p>
                  avtive uses essential cookies and browser storage required to
                  operate the application:
                </p>
                <ul className="list-disc space-y-2 pl-5">
                  <li>
                    <strong className="font-semibold text-gray-900">
                      Authentication Session Cookies:
                    </strong>{" "}
                    Managed by Supabase Auth to keep you signed in securely
                    across page requests.
                  </li>
                  <li>
                    <strong className="font-semibold text-gray-900">
                      Session Persistence Cookie (<code>avtive_session_mode</code>):
                    </strong>{" "}
                    Remembers whether you selected &ldquo;Keep me logged
                    in&rdquo; or session-only login on your current browser.
                  </li>
                  <li>
                    <strong className="font-semibold text-gray-900">
                      Language Preference (<code>avtive_locale</code> cookie and
                      browser storage):
                    </strong>{" "}
                    Saves your chosen interface language (English, Urdu, or
                    Spanish) so your preference persists between visits.
                  </li>
                  <li>
                    <strong className="font-semibold text-gray-900">
                      Temporary Browser Session Storage:
                    </strong>{" "}
                    Temporarily stores in-progress onboarding drafts and pending
                    workspace invitation return paths during your browsing
                    session.
                  </li>
                </ul>
                <p>
                  We do <strong>not</strong> currently use third-party
                  advertising cookies, behavioral ad trackers, or marketing
                  analytics SDKs (such as Google Analytics or Meta Pixel) in the
                  application.
                </p>
              </section>

              <section id="third-party-services" className="scroll-mt-24 space-y-3">
                <h2 className="text-xl font-semibold text-gray-900">
                  7. Third-Party Services
                </h2>
                <p>
                  To operate avtive, we rely on the following service providers
                  where configured and used:
                </p>
                <ul className="list-disc space-y-2 pl-5">
                  <li>
                    <strong className="font-semibold text-gray-900">
                      Supabase:
                    </strong>{" "}
                    Authentication, PostgreSQL database hosting, and file
                    storage.
                  </li>
                  <li>
                    <strong className="font-semibold text-gray-900">
                      Google (OAuth 2.0):
                    </strong>{" "}
                    Sign-in authentication when you choose Continue with Google.
                  </li>
                  <li>
                    <strong className="font-semibold text-gray-900">
                      Vercel:
                    </strong>{" "}
                    Application hosting, HTTPS delivery, and server execution.
                  </li>
                  <li>
                    <strong className="font-semibold text-gray-900">
                      Resend:
                    </strong>{" "}
                    Transactional email delivery (such as notifications,
                    follow-up emails, and unsubscribe confirmations) when
                    configured.
                  </li>
                  <li>
                    <strong className="font-semibold text-gray-900">
                      Otter.ai (Optional):
                    </strong>{" "}
                    Meeting note transcription integration only if enabled and
                    connected for your account/workspace.
                  </li>
                  <li>
                    <strong className="font-semibold text-gray-900">
                      Public DNS-over-HTTPS Lookup Services:
                    </strong>{" "}
                    Used during registration to verify that an email
                    domain&apos;s mail records exist before sending signup
                    verification emails.
                  </li>
                </ul>
              </section>

              <section id="information-sharing" className="scroll-mt-24 space-y-3">
                <h2 className="text-xl font-semibold text-gray-900">
                  8. Information Sharing
                </h2>
                <p>
                  We do <strong>not</strong> sell your personal information. We
                  share data only in these limited cases:
                </p>
                <ul className="list-disc space-y-2 pl-5">
                  <li>
                    <strong className="font-semibold text-gray-900">
                      When You Publish Your Digital Card:
                    </strong>{" "}
                    Card fields you enable are visible to anyone who opens your
                    public card URL, scans your QR code, or downloads your
                    contact file (<code>.vcf</code>). Incomplete or private
                    cards remain restricted from public view.
                  </li>
                  <li>
                    <strong className="font-semibold text-gray-900">
                      Within Team Workspaces:
                    </strong>{" "}
                    If you join a Team workspace, workspace information, shared
                    cards, and authorized leads are accessible to workspace
                    members according to their assigned role. Your Personal
                    Workspace remains separate.
                  </li>
                  <li>
                    <strong className="font-semibold text-gray-900">
                      Service Providers:
                    </strong>{" "}
                    Infrastructure and email providers listed in Section 7
                    process data solely to deliver the service.
                  </li>
                  <li>
                    <strong className="font-semibold text-gray-900">
                      Legal Requirements:
                    </strong>{" "}
                    Where required by law, valid legal process, or to protect
                    users and the security of the platform.
                  </li>
                </ul>
              </section>

              <section id="data-retention" className="scroll-mt-24 space-y-3">
                <h2 className="text-xl font-semibold text-gray-900">
                  9. Data Retention
                </h2>
                <ul className="list-disc space-y-2 pl-5">
                  <li>
                    Account, profile, card, workspace, and contact records are
                    retained while your account remains active so your digital
                    business card and workspace history continue to work.
                  </li>
                  <li>
                    Temporary onboarding resume drafts stored in the database
                    are assigned a 7-day expiration window and are cleaned up
                    when you complete onboarding or discard the draft.
                  </li>
                  <li>
                    When you request account deletion, we deactivate or delete
                    your account data in accordance with our account lifecycle
                    process, except where limited retention is legally required
                    or needed for security logs.
                  </li>
                </ul>
              </section>

              <section id="user-rights-deletion" className="scroll-mt-24 space-y-3">
                <h2 className="text-xl font-semibold text-gray-900">
                  10. User Rights and Data Deletion
                </h2>
                <p>Depending on your location, you may have the right to:</p>
                <ul className="list-disc space-y-2 pl-5">
                  <li>
                    <strong className="font-semibold text-gray-900">
                      Access and Edit Your Data:
                    </strong>{" "}
                    Update your profile, contact info, social links, skills, and
                    settings directly inside your dashboard at any time.
                  </li>
                  <li>
                    <strong className="font-semibold text-gray-900">
                      Control Public Visibility:
                    </strong>{" "}
                    Toggle which fields appear on your card or switch your card
                    between Public and Private visibility in Profile Settings.
                  </li>
                  <li>
                    <strong className="font-semibold text-gray-900">
                      Export Your Data:
                    </strong>{" "}
                    Use the built-in Data Export tool inside your workspace
                    (<code>/exports</code>) to download your records.
                  </li>
                  <li>
                    <strong className="font-semibold text-gray-900">
                      Request Account and Data Deletion:
                    </strong>{" "}
                    Submit a request through Account &amp; Security (
                    <code>/account</code>) or email{" "}
                    <a
                      href="mailto:support@avtive.app"
                      className="font-medium text-[#0A3E94] underline underline-offset-2 hover:text-[#335CFF]"
                    >
                      support@avtive.app
                    </a>{" "}
                    from your registered email address.
                  </li>
                  <li>
                    <strong className="font-semibold text-gray-900">
                      Unsubscribe from Emails:
                    </strong>{" "}
                    Opt out of marketing emails at any time using the{" "}
                    <Link
                      href="/unsubscribe"
                      className="font-medium text-[#0A3E94] underline underline-offset-2 hover:text-[#335CFF]"
                    >
                      unsubscribe page
                    </Link>{" "}
                    or the link in the email.
                  </li>
                </ul>
              </section>

              <section id="childrens-privacy" className="scroll-mt-24 space-y-3">
                <h2 className="text-xl font-semibold text-gray-900">
                  11. Children&apos;s Privacy
                </h2>
                <p>
                  avtive is designed for business and professional networking
                  and is not intended for children under 13 years of age (or the
                  applicable minimum age in your jurisdiction). We do not
                  knowingly collect personal information from children. If you
                  believe a child has provided personal data to us, please
                  contact us so we can remove it.
                </p>
              </section>

              <section id="policy-changes" className="scroll-mt-24 space-y-3">
                <h2 className="text-xl font-semibold text-gray-900">
                  12. Changes to This Privacy Policy
                </h2>
                <p>
                  We may update this Privacy Policy as we add new features,
                  integrations, or legal disclosures. When we make changes, we
                  will update the &ldquo;Last updated&rdquo; date at the top of
                  this page. Continued use of avtive after updates means you
                  accept the revised Privacy Policy.
                </p>
              </section>

              <section id="contact-information" className="scroll-mt-24 space-y-3">
                <h2 className="text-xl font-semibold text-gray-900">
                  13. Contact Information
                </h2>
                <p>
                  If you have questions about this Privacy Policy or your
                  personal data, please contact us:
                </p>
                <div className="rounded-2xl border border-gray-200 bg-[#F9FAFB] p-5 text-sm text-gray-700">
                  <p className="font-semibold text-gray-900">
                    Avtive (Private) Limited
                  </p>
                  <p className="mt-2">
                    <span className="font-medium text-gray-900">
                      General Email:
                    </span>{" "}
                    <a
                      href="mailto:info@avtive.app"
                      className="text-[#0A3E94] underline underline-offset-2 hover:text-[#335CFF]"
                    >
                      info@avtive.app
                    </a>
                  </p>
                  <p className="mt-1">
                    <span className="font-medium text-gray-900">
                      Support &amp; Data Requests:
                    </span>{" "}
                    <a
                      href="mailto:support@avtive.app"
                      className="text-[#0A3E94] underline underline-offset-2 hover:text-[#335CFF]"
                    >
                      support@avtive.app
                    </a>
                  </p>
                  <p className="mt-1">
                    <span className="font-medium text-gray-900">Phone:</span>{" "}
                    <a
                      href="tel:+923223315222"
                      className="text-[#0A3E94] underline underline-offset-2 hover:text-[#335CFF]"
                    >
                      +923223315222
                    </a>
                  </p>
                  <p className="mt-1">
                    <span className="font-medium text-gray-900">
                      Registered Address:
                    </span>{" "}
                    <span className="italic text-gray-500">
                      [Registered business address to be confirmed by Avtive
                      (Private) Limited]
                    </span>
                  </p>
                  <p className="mt-1">
                    <span className="font-medium text-gray-900">
                      Company Registration Number:
                    </span>{" "}
                    <span className="italic text-gray-500">
                      [Company registration number to be confirmed if required]
                    </span>
                  </p>
                </div>
              </section>
            </article>
          </div>
        </section>
      </main>

      <MarketingFooter currentHost={currentHost} homeHref="/" />
    </Suspense>
  );
}
