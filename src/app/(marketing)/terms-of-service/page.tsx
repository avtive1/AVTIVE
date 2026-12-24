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
  title: "Terms of Service | avtive",
  description:
    "Read the Terms of Service governing your use of avtive (Avtive (Private) Limited), our digital business card platform, accounts, and sharing tools.",
  alternates: {
    canonical: `${marketingOrigin}/terms-of-service`,
  },
  openGraph: {
    title: "Terms of Service | avtive",
    description:
      "Terms of Service for avtive digital business cards, workspaces, and networking tools.",
    url: `${marketingOrigin}/terms-of-service`,
    siteName: "avtive",
    type: "website",
  },
};

const TERMS_SECTIONS = [
  { id: "acceptance", number: "1", title: "Acceptance of Terms" },
  { id: "service-overview", number: "2", title: "Description of Service" },
  { id: "account-registration", number: "3", title: "Account Registration" },
  { id: "google-sign-in", number: "4", title: "Google Sign-In" },
  { id: "user-responsibilities", number: "5", title: "User Responsibilities" },
  { id: "acceptable-use", number: "6", title: "Acceptable Use" },
  { id: "user-content", number: "7", title: "User-Generated Content" },
  { id: "workspaces-sharing", number: "8", title: "Workspaces and Public Sharing" },
  { id: "third-party-services", number: "9", title: "Third-Party Services" },
  { id: "service-availability", number: "10", title: "Service Availability" },
  { id: "account-termination", number: "11", title: "Account Suspension and Termination" },
  { id: "liability-limitations", number: "12", title: "Disclaimers and Limitations of Liability" },
  { id: "governing-law", number: "13", title: "Governing Law" },
  { id: "changes-to-terms", number: "14", title: "Changes to These Terms" },
  { id: "contact-information", number: "15", title: "Contact Information" },
] as const;

export default async function TermsOfServicePage() {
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
              Terms of Service
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-graphite sm:text-base">
              These Terms of Service (&ldquo;Terms&rdquo;) govern your access to
              and use of{" "}
              <Link
                href="/"
                className="font-medium text-[#0A3E94] underline underline-offset-2 hover:text-[#335CFF]"
              >
                https://www.avtive.app
              </Link>{" "}
              and the digital business card platform provided by{" "}
              <strong className="font-semibold text-gray-900">
                Avtive (Private) Limited
              </strong>{" "}
              (&ldquo;avtive&rdquo;, &ldquo;we&rdquo;, &ldquo;us&rdquo;, or
              &ldquo;our&rdquo;).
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
                aria-label="Terms of service sections"
                className="rounded-2xl border border-gray-200 bg-[#F9FAFB] p-4 lg:sticky lg:top-24"
              >
                <p className="mb-3 text-xs font-semibold tracking-wider text-gray-500 uppercase">
                  Contents
                </p>
                <ol className="space-y-1.5 text-sm">
                  {TERMS_SECTIONS.map((sec) => (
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

            {/* Terms Body */}
            <article className="space-y-10 text-sm leading-7 text-gray-700 sm:text-[15px] lg:col-span-8 xl:col-span-9">
              <section id="acceptance" className="scroll-mt-24 space-y-3">
                <h2 className="text-xl font-semibold text-gray-900">
                  1. Acceptance of Terms
                </h2>
                <p>
                  By accessing avtive, creating an account, publishing a digital
                  business card, or submitting information through a shared
                  avtive link, you agree to be bound by these Terms and our{" "}
                  <Link
                    href="/privacy-policy"
                    className="font-medium text-[#0A3E94] underline underline-offset-2 hover:text-[#335CFF]"
                  >
                    Privacy Policy
                  </Link>
                  . If you do not agree to these Terms, please do not use the
                  service.
                </p>
              </section>

              <section id="service-overview" className="scroll-mt-24 space-y-3">
                <h2 className="text-xl font-semibold text-gray-900">
                  2. Description of Service
                </h2>
                <p>
                  avtive is a web-based digital business card and networking
                  platform currently offered in Web Beta. Features include
                  account creation, optional resume parsing during onboarding
                  (processed locally on our server), card style customization,
                  QR codes, event badges, virtual backgrounds, email signatures,
                  downloadable vCard (<code>.vcf</code>) files, contact/lead
                  exchange forms, reminders, smart notes, personal and team
                  workspaces, and identity verification requests.
                </p>
                <p>
                  During Web Beta, available V1 card themes are unlocked at no
                  charge. We reserve the right to introduce optional paid plans,
                  limits, or updated features in the future with appropriate
                  notice.
                </p>
              </section>

              <section id="account-registration" className="scroll-mt-24 space-y-3">
                <h2 className="text-xl font-semibold text-gray-900">
                  3. Account Registration
                </h2>
                <ul className="list-disc space-y-2 pl-5">
                  <li>
                    You may register using a valid email address and password
                    (with email verification) or via supported third-party
                    authentication.
                  </li>
                  <li>
                    During signup, you may choose an onboarding intent for{" "}
                    <strong>My Self</strong> (individual card) or{" "}
                    <strong>My Team</strong> (team workspace setup).
                  </li>
                  <li>
                    You agree to provide accurate, current information when
                    creating and updating your account and to keep your login
                    credentials confidential.
                  </li>
                  <li>
                    You are responsible for activity that occurs under your
                    account and should notify us promptly at{" "}
                    <a
                      href="mailto:support@avtive.app"
                      className="font-medium text-[#0A3E94] underline underline-offset-2 hover:text-[#335CFF]"
                    >
                      support@avtive.app
                    </a>{" "}
                    if you suspect unauthorized access.
                  </li>
                </ul>
              </section>

              <section id="google-sign-in" className="scroll-mt-24 space-y-3">
                <h2 className="text-xl font-semibold text-gray-900">
                  4. Google Sign-In
                </h2>
                <p>
                  If you choose <strong>Continue with Google</strong>, you
                  authorize avtive (through Supabase Auth) to receive basic
                  profile details made available by Google OAuth 2.0 (such as
                  your email address, name, and profile photo URL, if provided)
                  solely to authenticate and manage your avtive account.
                </p>
                <p>
                  Your use of Google Sign-In is also subject to Google&apos;s
                  terms and privacy policies. You may disconnect or manage your
                  Google account permissions from your Google Account security
                  settings at any time.
                </p>
              </section>

              <section id="user-responsibilities" className="scroll-mt-24 space-y-3">
                <h2 className="text-xl font-semibold text-gray-900">
                  5. User Responsibilities
                </h2>
                <ul className="list-disc space-y-2 pl-5">
                  <li>
                    Review and confirm all extracted profile details before
                    saving or publishing them, including details imported from
                    an uploaded resume or LinkedIn URL.
                  </li>
                  <li>
                    Only share contact details, images, resumes, recordings, and
                    links that you have the legal right and permission to use.
                  </li>
                  <li>
                    Configure your Public/Private card visibility and field
                    toggles appropriately before sharing your card URL or QR
                    code.
                  </li>
                  <li>
                    If you collect leads or contact submissions from event
                    visitors, comply with applicable privacy and electronic
                    communication laws when contacting them.
                  </li>
                </ul>
              </section>

              <section id="acceptable-use" className="scroll-mt-24 space-y-3">
                <h2 className="text-xl font-semibold text-gray-900">
                  6. Acceptable Use
                </h2>
                <p>You agree not to use avtive to:</p>
                <ul className="list-disc space-y-2 pl-5">
                  <li>
                    Impersonate any person or organization, create fake or
                    misleading digital cards, or submit fraudulent verification
                    documents.
                  </li>
                  <li>
                    Send spam, phishing links, unsolicited bulk messages, or
                    deceptive lead-capture forms.
                  </li>
                  <li>
                    Upload malware, harmful scripts, illegal material, or
                    content that infringes someone else&apos;s copyright,
                    trademark, or privacy rights.
                  </li>
                  <li>
                    Attempt to bypass authentication, Row Level Security (RLS),
                    workspace permissions, rate limits, or profile-completion
                    sharing gates, or scrape private data from the platform.
                  </li>
                  <li>
                    Harass, threaten, or abuse other users, visitors, or team
                    members.
                  </li>
                </ul>
              </section>

              <section id="user-content" className="scroll-mt-24 space-y-3">
                <h2 className="text-xl font-semibold text-gray-900">
                  7. User-Generated Content
                </h2>
                <p>
                  You retain ownership of the content you upload or enter on
                  avtive — including profile information, photos, cover images,
                  custom QR logos, virtual backgrounds, resumes, meeting notes,
                  recordings, recommendations, and portfolio links (&ldquo;User
                  Content&rdquo;).
                </p>
                <p>
                  You grant avtive a limited, non-exclusive, worldwide license
                  to host, store, process, display, and format your User Content
                  solely as needed to operate the platform and display cards you
                  choose to publish. We reserve the right to review or remove
                  reported content that violates these Terms.
                </p>
              </section>

              <section id="workspaces-sharing" className="scroll-mt-24 space-y-3">
                <h2 className="text-xl font-semibold text-gray-900">
                  8. Workspaces and Public Sharing
                </h2>
                <ul className="list-disc space-y-2 pl-5">
                  <li>
                    Public digital business cards are only shared externally
                    when visibility is set to Public, a persisted URL slug
                    exists, and the profile meets the platform&apos;s 100%
                    completion requirement.
                  </li>
                  <li>
                    Personal Workspaces remain separate from Team Workspaces. In
                    a Team Workspace, owners and authorized admins manage
                    invitations, roles, and shared workspace cards.
                  </li>
                  <li>
                    Public cards include a report mechanism so visitors can flag
                    suspected impersonation, spam, or policy violations for
                    platform review.
                  </li>
                </ul>
              </section>

              <section id="third-party-services" className="scroll-mt-24 space-y-3">
                <h2 className="text-xl font-semibold text-gray-900">
                  9. Third-Party Services
                </h2>
                <p>
                  avtive relies on third-party providers to deliver core
                  infrastructure and optional features, including{" "}
                  <strong>Supabase</strong> (authentication, database, and
                  storage), <strong>Google</strong> (OAuth sign-in),{" "}
                  <strong>Vercel</strong> (hosting), <strong>Resend</strong>{" "}
                  (transactional email delivery when configured), and{" "}
                  <strong>Otter.ai</strong> (optional meeting note transcription
                  when connected).
                </p>
                <p>
                  Your public card may also link to external websites or social
                  networks chosen by you or other users. We are not responsible
                  for the content, availability, or practices of third-party
                  services or external websites.
                </p>
              </section>

              <section id="service-availability" className="scroll-mt-24 space-y-3">
                <h2 className="text-xl font-semibold text-gray-900">
                  10. Service Availability
                </h2>
                <p>
                  We aim to keep avtive reliable and accessible, but because the
                  service is operated over the internet and currently offered as
                  Web Beta, we do not guarantee uninterrupted, error-free, or
                  always-available operation. Features may be updated,
                  suspended for maintenance, or discontinued as the product
                  evolves.
                </p>
                <p>
                  We recommend keeping your own backup copies of important
                  resumes, contact lists, and exported data (available via{" "}
                  <code>/exports</code>).
                </p>
              </section>

              <section id="account-termination" className="scroll-mt-24 space-y-3">
                <h2 className="text-xl font-semibold text-gray-900">
                  11. Account Suspension and Termination
                </h2>
                <ul className="list-disc space-y-2 pl-5">
                  <li>
                    You may stop using avtive at any time and request account
                    deactivation or deletion through Account &amp; Security (
                    <code>/account</code>) or by emailing{" "}
                    <a
                      href="mailto:support@avtive.app"
                      className="font-medium text-[#0A3E94] underline underline-offset-2 hover:text-[#335CFF]"
                    >
                      support@avtive.app
                    </a>
                    .
                  </li>
                  <li>
                    We may suspend or terminate access to an account or remove
                    public cards if we reasonably believe these Terms have been
                    violated, in response to verified abuse reports, or to
                    protect users and platform security.
                  </li>
                  <li>
                    Suspended accounts lose access to workspace actions and
                    public card exposure while under review. If you believe a
                    suspension was made in error, contact{" "}
                    <a
                      href="mailto:support@avtive.app"
                      className="font-medium text-[#0A3E94] underline underline-offset-2 hover:text-[#335CFF]"
                    >
                      support@avtive.app
                    </a>
                    .
                  </li>
                </ul>
              </section>

              <section id="liability-limitations" className="scroll-mt-24 space-y-3">
                <h2 className="text-xl font-semibold text-gray-900">
                  12. Disclaimers and Limitations of Liability
                </h2>
                <p>
                  To the fullest extent permitted by applicable law, avtive is
                  provided on an &ldquo;as is&rdquo; and &ldquo;as
                  available&rdquo; basis without warranties of any kind, whether
                  express or implied, including merchantability, fitness for a
                  particular purpose, accuracy of automatically extracted
                  resume/card text, or non-infringement.
                </p>
                <p>
                  To the fullest extent permitted by applicable law, Avtive
                  (Private) Limited will not be liable for any indirect,
                  incidental, special, consequential, or punitive damages, or
                  any loss of data, business opportunities, revenue, or goodwill
                  arising out of or related to your use of or inability to use
                  the service.
                </p>
                <p className="text-xs italic text-gray-500">
                  [Final legal review of disclaimers, liability caps, and
                  indemnification wording to be confirmed by Avtive&apos;s legal
                  counsel prior to formal publication.]
                </p>
              </section>

              <section id="governing-law" className="scroll-mt-24 space-y-3">
                <h2 className="text-xl font-semibold text-gray-900">
                  13. Governing Law
                </h2>
                <p>
                  These Terms will be governed by and construed in accordance
                  with the laws of{" "}
                  <span className="italic text-gray-500">
                    [Governing jurisdiction and courts to be confirmed by Avtive
                    (Private) Limited]
                  </span>
                  , without regard to conflict-of-law rules.
                </p>
              </section>

              <section id="changes-to-terms" className="scroll-mt-24 space-y-3">
                <h2 className="text-xl font-semibold text-gray-900">
                  14. Changes to These Terms
                </h2>
                <p>
                  We may update these Terms as avtive evolves. When we do, we
                  will update the &ldquo;Last updated&rdquo; date at the top of
                  this page. Continuing to use avtive after updated Terms are
                  posted constitutes acceptance of the revised Terms.
                </p>
              </section>

              <section id="contact-information" className="scroll-mt-24 space-y-3">
                <h2 className="text-xl font-semibold text-gray-900">
                  15. Contact Information
                </h2>
                <p>
                  If you have questions about these Terms of Service, please
                  contact us:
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
                      Support &amp; Account Requests:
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
