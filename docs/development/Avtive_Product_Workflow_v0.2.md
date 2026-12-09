# Avtive Product Workflow — Revised v0.2

## Product scope

Build the Avtive application first. The public marketing landing page is not part of the initial application build because the development team does not currently have access to it. Integrate the completed Avtive application with the landing page in a later phase.

## Application entry and authentication

1. The application opens on the **Welcome Back** screen.
2. Existing users sign in and continue to the dashboard.
3. New users choose the create-account path from the Welcome Back screen.
4. New users complete the approved account creation and email verification steps, then continue through profile setup.
5. After successful setup, the user reaches the dashboard.

## Welcome Back screen visual direction

- Follow the Figma layout.
- Keep the Avtive logo in the brand panel.
- Add the existing hand artwork from the Avtive website to the currently blank visual area.
- Reuse the original website/Figma asset. Do not substitute generic stock imagery or AI-generated artwork.
- Preserve the artwork's aspect ratio and adapt its crop/position for responsive layouts.

## Authenticated application workflows

### Digital business card

Dashboard → Profile and company details → Choose card template → Preview card → Save card → Share by QR, NFC or link → Recipient opens public profile.

### Event attendee card

Dashboard → Create new card → Enter attendee and event details → Generate attendee card → Your Cards → View and download.

The event-card workflow is visible in the supplied Figma screens, but its exact entry point, organizer/attendee roles, approval rules and source of attendee data must be confirmed before backend implementation.

## Later integration phase

After the Avtive application is implemented and tested:

- Connect the existing marketing landing page's login/register calls to the Avtive application.
- Connect the landing page's waitlist/beta-access flow only according to its approved existing requirements.
- Confirm production domains, redirect URLs, cookies/session behavior and environment configuration.
- Do not rebuild or modify the marketing landing page during the initial application implementation without access and approval.

## Out of scope for initial application work

- Rebuilding the marketing landing page.
- Adding new products or unrelated modules.
- Adding AI-generated content or features not explicitly approved for the application.
- Inventing event registration, attendee verification, payment or team-permission rules that are not established in the approved product requirements.

## Implementation order

1. Repository and design audit.
2. Project foundation, shared layout and design tokens.
3. Welcome Back screen, create-account screen and authentication.
4. Profile setup and dashboard.
5. Personal/company profile management.
6. Digital card creation, templates, preview and saving.
7. QR/link sharing and NFC integration where supported and approved.
8. Event attendee-card workflow after its business rules are confirmed.
9. End-to-end, responsive, security and deployment testing.
10. Landing-page integration as a separate later phase.
