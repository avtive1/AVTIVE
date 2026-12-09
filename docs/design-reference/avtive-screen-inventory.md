# Avtive Screen Inventory & PDF Page Classification

**Source Design Reference:** `docs/design-reference/Avtive.pdf` (91 pages total)  
**Technical Architecture Reference:** `docs/architecture/Avtive_System_Architecture_Document.pdf` (`AVT-ARCH-001`)  
**Product Workflow Reference:** `docs/development/Avtive_Product_Workflow_v0.2.md`  
**Folder Structure Reference:** `docs/development/folder-structure.md`

---

## Summary by Category

| Category | Scope | PDF Pages |
|---|---|---|
| **A. Main Avtive Application** | Core application screens (Auth, Onboarding, Dashboard, Profile, Company, Digital Cards, Sharing, Leads, Public Profile) | Pages 2–7, 9–14, 16, 18, 24–27, 30, 35–37, 40, 45–46, 50, 53, 56–58, 61 |
| **B. Separate Event-Attendee Card Workflow** | Standalone `Your Conference Card` sub-flow (out of scope for Milestone 1) | Pages 63–68 |
| **C. Marketing Landing-Page References** | Public website screens, feature cards, diagrams, icons, Launching Soon page (deferred to final phase) | Pages 69–84, 89–91 |
| **D. Email Templates & Marketing Materials** | Waitlist confirmation & event co-branded email templates + inbox preview | Pages 85–88 |
| **E. Duplicate, Validation, Mobile, Modal & Spacer Frames** | Error/validation states, modal overlays, mobile variants, Share popover states, gradient spacer frames | Pages 1, 8, 15, 17, 19–23, 28–29, 31–34, 38–39, 41–44, 47–49, 51–52, 54–55, 59–60, 62 |

> **Page Coverage Check:** Every page `1` through `91` of `Avtive.pdf` is mapped above and detailed below.

---

## A. Main Avtive Application

### A1. Authentication
| Screen | PDF Page(s) | Visual & Functional Notes | Milestone 1 Status |
|---|---|---|---|
| **Register (`Create a new account`)** | Page 2 | Split 50/50 layout: light `#F9FAFB` left branding panel (`avtive` top-left logo, `© 2026 Avtive (Private) Limited`), right form with icon, title, social login buttons (Apple/Google/LinkedIn), `OR` divider, Full Name*, Email Address*, Password* (eye toggle + `Must contain 1 uppercase letter, 1 number, min. 8 characters.`), `Register` button, Back + `Login` header link, ENG selector | **In Milestone 1** (social buttons shown only when providers configured) |
| **Login (`Login to your account`)** | Page 3 | Split 50/50 layout: `#F9FAFB` left panel, right form with social buttons, `OR` divider, Email Address*, Password* (eye toggle), `Keep me logged in` checkbox, `Forgot password?` link, `Login` button, Back + `Register` header link | **In Milestone 1** (social buttons shown only when providers configured) |
| **Referral Code (`Enter Refferal Code`)** | Page 4 | Split layout: 4-digit code boxes (`Enter Refferal Code` typo in PDF, `We've sent a code to ...`, `Submit Code`, `Resend code`) | **In Milestone 1** (UI + honest validation; no referral verification service configured yet) |
| **Reset Password (`Reset Password`)** | Page 5 | Split layout: lock/key icon, `Reset Password`, `Enter your email to reset your password.`, Email Address field, `Reset Password` button, `Try another method` link | **In Milestone 1** (wired to Supabase recovery flow) |
| **Verification Code (`Enter Verification Code`)** | Page 45 | Split layout: mail-check icon, `Enter Verification Code`, `We've sent a code to ...`, 4-digit boxes in PDF (vs. 6-digit Supabase OTP token), `Submit Code`, `Resend code` | **In Milestone 1** (adapted honestly to Supabase Auth OTP token rules; no fake code sending) |

### A2. Onboarding & Account Selection
| Screen | PDF Page(s) | Visual & Functional Notes | Milestone 1 Status |
|---|---|---|---|
| **Account Type Entry (`My Team` / `My Self`)** | Page 18 | Split layout: sky/pastel cloud background left panel with centered `avtive` logo (`© 2026 Avtive (Private) Limited`), right panel `"Avtive helps you collect and share your business info at every event."`, `"Who will be using Avtive?"`, `My Team` / `My Self` radio cards, `Get Started`, `"Already have an account? Login"` | **In Milestone 1** |
| **Virtual World Welcome** | Page 9 | Full-screen soft pastel radial gradient, circular avatar, `avtive` + `Redefining Networking`, `"Welcome to the Virtual World !"`, `Continue` CTA | **In Milestone 1** |
| **Onboarding Step 1 (`Get Started`)** | Page 6 | Top bar (`S` badge, 4-step progress: `1 Get Started` active, `2 Pick Your Style`, `3 Add Details`, `4 Get Your Digital Card`, close `×`), Back button, `Welcome <Name>!`, `Upload your Resume` card, `Import from LinkedIn` card, `Enter Manually` CTA, ENG selector | **In Milestone 1** |
| **Onboarding Step 3 (`Add Details` — `Where do you work?`)** | Page 7 | 4-step progress (`1`, `2` green check, `3 Add Details` active, `4`), `"Where do you work?"`, `Title *`, `Organization *`, `Cancel`, `Update` | **In Milestone 1** |

> **Missing Onboarding Frames in PDF:** `Avtive.pdf` contains no screen for **Step 2 (`Pick Your Style`)** or **Step 4 (`Get Your Digital Card`)** inside the onboarding stepper.

### A3. Dashboard
| Screen | PDF Page(s) | Visual & Functional Notes | Milestone 1 Status |
|---|---|---|---|
| **Dashboard Shell & Home** | Page 10 | Left sidebar (`avtive` logo, Workspace pill, `Tools`: Dashboard, My Card, plus unapproved AlignUI placeholder items Time Off / Projects / Teams / Integrations / Benefits / Documents; bottom Settings, Support, User Card); Top header (User name, `Welcome to Avtive 👋`, completion bar, `Profile Completed` pill, Search, Notifications, `Preview`, `+ New`); Content: `My Cards` card, `V-Card` card, 6 feature tiles (`Effortless Sharing`, `Smart Notes`, `Card Scanner`, `Chatbot`, `Auto-Reminder`, `Linked Accounts`), `Connection History` right panel | **In Milestone 1** (genuine user data / empty states; unsupported & AI tiles clearly non-functional; unapproved HR items excluded) |

### A4. Profile Settings (Deferred Beyond Milestone 1)
| Screen | PDF Page(s) | Notes |
|---|---|---|
| **Profile Settings — User Info** | Page 12 | Avatar + cover upload, Name*, Title*, About (0/200), Live Card Preview |
| **Profile Settings — Contact Information** | Page 25 | Email*, Phone with country flag/code, Address, Live Card Preview |
| **Profile Settings — Social Links** | Page 35 | Facebook, Instagram, Behance/LinkedIn rows, `+ Add Social Link`, Live Card Preview |
| **Profile Settings — Expertise & Skills** | Page 40 | Services chips, Portfolio Links, Cover Letter (0/200), Skills chips; tab label typo `Notification Settings` in PDF |

### A5. Company Settings (Deferred Beyond Milestone 1)
| Screen | PDF Page(s) | Notes |
|---|---|---|
| **Company Settings — User Info** | Page 13 | Logo upload (`Min 400x400px`), Company Name*, Website URL*, Title, Company Description, Live Card Preview |
| **Company Settings — Contact Information** | Page 26 | Official Email*, Phone, Address, Live Card Preview |
| **Company Settings — Social Links** | Page 36 | Official Facebook, Instagram, Behance/LinkedIn, `+ Add Social Link`, Live Card Preview |

### A6. Digital Cards & Settings (Deferred Beyond Milestone 1)
| Screen | PDF Page(s) | Notes |
|---|---|---|
| **General Settings — Subscription Theme & Language** | Page 11 | Language selector, Basic/Standard/Premium/Platinum selection, `Discard` / `Apply Changes`, Live Card Preview |
| **General Settings — V-Card Templates** | Page 24 | 2×2 card template chooser + Live Card Preview |

### A7. Sharing (Deferred Beyond Milestone 1)
| Screen | PDF Page(s) | Notes |
|---|---|---|
| **Generate QR Code** | Page 14 | Custom center logo upload, URL + Copy, Color swatches, Shape (`square`/`rounded`/`circle`), QR preview |
| **Create Event Badge (`Badge`)** | Page 27 | Type selector (`Badge`/`Name Tag`/`Square`), field checkboxes, CTA text, Preview + `Download` |
| **Virtual Background (`Browse Library`)** | Page 37 | Color swatches, visibility checkboxes, library image thumbnails, Preview + `Download Background` |
| **Virtual Background (`Upload Image`)** | Page 46 | Custom background upload dropzone + Preview |
| **Email Signature** | Page 50 | Profile picture + Banner upload, Include a Link*, field toggles, Disclaimer, Signature preview + `Download Background` |

### A8. Lead Management (Deferred Beyond Milestone 1)
| Screen | PDF Page(s) | Notes |
|---|---|---|
| **Follow Up Message** | Page 16 | Toggle, Platform select, From Header*, Message, Call to action*, Schedule delay, Preview + `Send Message` |
| **Lead Capture** | Page 30 | Toggle, From Header*, Disclaimer*, Contact Button Text*, Form Fields, Live Lead Capture Preview |
| **Follow Up Email** | Page 53 | Toggle, To*, Cc Recipients*, Subject*, Message, Schedule delay, Preview + `Send Email` |

### A9. Public Digital Profile (Deferred Beyond Milestone 1)
| Screen | PDF Page(s) | Notes |
|---|---|---|
| **Public Profile — Dark/Minimal Card (`Basic`)** | Page 56 | Cover photo, split name/portrait block, `Save Contact` / `Exchange Contact`, About, Social, Portfolio, Services, Skills, Contact Info |
| **Public Profile — Teal Circular Avatar Card** | Page 57 | Teal header, circular portrait, `06 Active Social Links` + inline QR code, Portfolio, Services icon tiles, Skills, Contact Info |
| **Public Profile — Skyline Circular Avatar Card** | Page 58 | Building backdrop, circular portrait, numbered `01/02/03` Services cards |
| **Public Profile — Full Personal + Company Card** | Page 61 | Includes `Company Overview`, `Official Contact Info`, and `Avtive Socials` sections |

---

## B. Separate Event-Attendee Card Workflow (Out of Scope for Milestone 1)

| Screen | PDF Page(s) | Notes |
|---|---|---|
| **Conference Card Landing (`Your Conference Card`)** | Page 63 | `CONFIRMED ATTENDEE` hero, `Create your card >`, `Log in` on pastel gradient |
| **Event Profile Registration (`Create your profile`)** | Page 64 | Standalone white card: Email*, Password*, Conform Password*, LinkedIn URL, `Create account` |
| **Event Card Sign-In (`Welcome back`)** | Page 65 | Standalone white card: `Welcome back`, Email*, Password*, `Sign in`, `No account? Create one` |
| **Event Cards List (`Your Cards`)** | Page 66 | `+ New card`, `Log out`, `leap` (`2026-uae`) + `View & Download` |
| **New Event Card Builder (`New Card`)** | Page 67 | Left form (`Full Name`, `Role/Title`, `Organization`, `Email`, `Event Name`, `Session Date`, `Location`, `Track`, `Photo`, `Save Card`) + live `CONFIRMED ATTENDEE` card preview |
| **Confirmed Event Card View (`Download Card`)** | Page 68 | `← Dashboard`, `Download Card`, rendered attendee card (`Rameel Malik`, `BADGE ID WMKDEV`, QR) |

---

## C. Marketing Landing-Page References (Deferred to Final Phase)

| Asset / Screen | PDF Page(s) | Notes |
|---|---|---|
| **Individual Marketing Icons & Graphic Elements** | Pages 69–77 | 3D red/yellow warning triangle (`69`), blank spacer/transparent asset (`70`), green check badge (`71`), 3D bell pill (`72`), QR (`73`), user-add (`74`), contacts book (`75`), checklist+bell (`76`), notepad+pencil (`77`) |
| **Feature Cards Horizontal Strip** | Page 78 | `Smart Digital Business Card`, `AI Smart Notes and Auto-Reminders`, `Effortless Sharing and Control`, `AI Networking`, `Card Scanner` |
| **Mobile Landing Page Variants** | Pages 79–82 | Problem overlay (`79`), Solution overlay (`80`), Follow-up default hero (`81`), Team flowchart `HOW IT WORKS` (`82`) |
| **Full Desktop Marketing Landing Page** | Page 83 | Full vertical landing page (`DIGITAL BUSINESS CARD FOR SMARTER NETWORKING`, Features, Hands + Diamond composition, How It Works, FAQs, Footer) |
| **Early Access Waitlist Modal** | Page 84 | Blurred landing page + `EARLY ACCESS!` modal (Name, Email, Phone, `Request Early Access`) |
| **How It Works Diagrams** | Pages 89–90 | Desktop Individual 3-step arc diagram (`89`) and Team flowchart diagram (`90`) |
| **Launching Soon Page** | Page 91 | `LAUNCHING SOON / SOMETHING POWERFUL IS COMING!` with floral left hand & mustard right hand holding phones |

---

## D. Email Templates & Marketing Materials

| Item | PDF Page(s) | Notes |
|---|---|---|
| **Waitlist Email Template (`Welcome to Avtive Early Access!`)** | Page 85 | Top banner with `avtive` logo & left/right hands, `Hi Syed,`, `Why Avtive?`, `What's Next?`, footer (`f / ig / in`) |
| **Gmail Inbox Preview** | Page 86 | Waitlist email rendered inside Gmail web UI frame |
| **Waitlist Email Template (X Icon Variant)** | Page 87 | Same email layout with Twitter/X bird icon in footer |
| **Event Co-Branded Email (`AdVentures x avtive`)** | Page 88 | `Thank You for Joining / Career Launchpad 2025 | NUST Islamabad` with speaker contact table |

---

## E. Duplicate Screenshots, Validation States, Mobile Variants & Modal States

| Sub-type | PDF Page(s) | Maps To / Notes |
|---|---|---|
| **Canvas Gradient Spacer Frames** | Pages 1, 8 | Pastel gradient background strip (`1`) and single gradient backdrop (`8`) |
| **Register Validation & Password Strength** | Pages 19, 31 | `Email already exists` error (`19`), Weak password strength bar + 3-rule checklist (`31`) |
| **Login Error States** | Pages 20, 32 | `Incorrect Email` (`20`), `Incorrect Password` (`32`) |
| **Referral Code Error State** | Page 21 | Red border error state on 4-digit referral inputs |
| **Reset Password Error State** | Page 22 | `This email is not registered` inline error |
| **Verification Code Error State** | Page 55 | Red border error state on 4-digit verification inputs |
| **Onboarding Modals** | Pages 23, 33, 34 | `Upload Resume` empty dropzone modal (`23`), `Upload Resume` completed file state (`33`), `Link LinkedIn` URL modal (`34`) |
| **Share Popover Modal States** | Pages 15, 28, 39, 42, 47, 51, 52 | `Share` modal overlay on QR Code (`15`), Badge (`28`), Virtual Background Library (`39`), Virtual Background Upload (`42`), Name Tag (`47`), Email Signature (`51`), Square Badge (`52`) |
| **Sharing Radio & Library Sub-States** | Pages 29, 38, 43 | `Create Event Badge` Name Tag (`29`) & Square (`43`); Mobile Virtual Background `Browse Library` grid (`38`) |
| **Mobile Form Variants & Popovers** | Pages 17, 41, 44, 48, 49, 54 | Mobile `Follow Up Message` (`17`), Mobile `Expertise & Skills` (`41`), `Lead Capture` inline `+ Add Field` popover (`44`), `Lead Capture` field toggles (`48`), Mobile `Lead Capture` (`49`), Mobile `Follow Up Email` (`54`) |
| **Public Card Variants / Crops** | Pages 59, 60, 62 | Duplicate dark Basic card (`59`), Contact-above-Social section order (`60`), cropped header view (`62`) |
