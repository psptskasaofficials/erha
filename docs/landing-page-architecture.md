# KITAPANDU Platform — PANDU TKA Landing Page Technical Plan

## Brand and product structure

- **KITAPANDU** is the public-facing master brand and multi-program platform/ecosystem.
- **Tagline:** “Bersama Kita Maju”.
- **ERHA** remains the business/operator identity for legal, contractual, invoicing, and operational matters.
- **PANDU TKA** is the first program/product under KITAPANDU. Preserve its existing name, content, visual identity, and working functionality during this rollout.
- Future programs may have their own landing pages, content, lead forms, WhatsApp destinations, and publishing settings under the KITAPANDU platform.
- This brand decision does not authorize a domain purchase, DNS change, trademark claim, or production rebrand. Check domain and trademark availability before making those commitments.

## Decisions

- Repository: `psptskasaofficials/erha`
- Development branch: `feat/pandu-tka-landing-v1` (based on `main`)
- Public site: keep the current PANDU TKA content and visual identity while incrementally modularizing the existing static site. KITAPANDU should be introduced as the parent platform identity without removing PANDU TKA identity.
- Editor: hybrid WYSIWYG — inline editing for text/media plus drag-and-drop ordering and visibility controls for approved page sections.
- Backend: existing Supabase project `panduintka` (`ylwvjdvteqsdudrhuosd`), with a dedicated landing-page data area.
- Publishing: GitHub fine-grained PAT held only as a Supabase Edge Function secret. Never expose it to browser JavaScript, HTML, localStorage, logs, or Git history.
- Leads: Supabase is the durable source of truth; Google Sheets is a secondary operational copy; WhatsApp is the human follow-up channel.

## Existing repository findings

- `index.html` is the current full landing page (about 262 KB), built as a single HTML document with Tailwind CDN and inline JavaScript.
- `index2.html` is an alternative/older iteration.
- The current `index.html` already has inline editable content, a WhatsApp form flow, browser-local drafts, and direct browser-to-GitHub publishing.
- The current GitHub publishing implementation stores the PAT in `localStorage` and sends it from the browser. This must be removed before the new publishing workflow is exposed.
- The current editor PIN is checked in browser-side JavaScript and is not an adequate authentication boundary.
- Google Sheets integration was not found in the inspected HTML files.

## Target architecture

### KITAPANDU platform and program model

- Treat KITAPANDU as the parent platform, not a marketplace in the initial release.
- Keep program-specific content and configuration isolated. Each program can eventually define its own landing page, lead form, WhatsApp destination, SEO metadata, and publishing configuration.
- PANDU TKA remains the first program and must continue to work throughout the migration.
- Use a stable program identifier/slug (initially `pandu-tka`) in the future content model and lead flow.
- The current `landing_leads` table is the isolated PANDU TKA lead store and does not yet contain a program identifier. Before enabling multiple programs, add a nullable/backward-compatible program identifier or an additive migration with a safe default. Do not change the existing form's behavior as part of that future schema extension.
- Do not introduce marketplace features such as third-party vendor onboarding, checkout, commissions, or multi-seller catalog unless separately approved.

### Public website

- Preserve the existing PANDU TKA marketing copy, functionality, and visual identity.
- Introduce KITAPANDU as the parent platform identity in a restrained way; do not rename or remove PANDU TKA.
- Make the layout responsive and keep semantic headings, accessible form labels, keyboard support, and fast-loading media.
- Keep page content in a structured document (for example `content/programs/pandu-tka.json`) so routine copy changes do not require editing rendering code.
- Keep section types constrained to an approved set: hero, problem, benefits, features, workflow, gallery, packages, testimonials, FAQ, lead form, and footer.
- Support draft preview without publishing.

### Admin editor

- Route: `/admin` (or a protected admin page if static hosting routing requires it).
- Authenticate admins with Supabase Auth. Authorization must be checked server-side against an allowlist or a trusted admin role; hiding the editor in the browser is not security.
- Hybrid editing:
  - click-to-edit text and links;
  - image replacement and alt-text editing;
  - section drag-and-drop ordering;
  - add/remove/hide approved section types;
  - desktop/mobile preview;
  - draft, publish, and publish-status feedback.
- Store editor draft locally only as a convenience; never store access tokens, PATs, service keys, or other secrets in browser storage.
- The editor sends final structured content to an authenticated Edge Function.
- Admin configuration should be scoped to a program so editing one program cannot overwrite another program's content.

### Supabase

Use the existing `panduintka` project. Do not modify existing PANDU TKA operational tables, existing policies, or existing Edge Functions as part of this landing-page rollout.

The isolated `public.landing_leads` table has been created for the current PANDU TKA landing page with:
- `id` UUID primary key and `created_at` timestamptz;
- `school_name`, `npsn`, `education_level`;
- `contact_name`, `contact_role`, `whatsapp`;
- `interest_package`, `region`, `notes`;
- `source`, `utm_source`, `utm_medium`, `utm_campaign`, `landing_path`;
- `consent_at`;
- `sheet_sync_status`, `sheet_synced_at`, `sheet_sync_error`.

Security:
- RLS is enabled on `landing_leads`.
- Anonymous and authenticated clients have no direct table access.
- The server-side service role has the required access; it must only be used inside trusted server-side code.
- Do not put a service-role/secret key in the website bundle.
- Use input validation, request-size limits, a honeypot, origin allowlisting, rate limiting, and CAPTCHA/Turnstile before public launch.
- Avoid collecting student data; this form is for school/business contacts only.
- Retain a consent statement and privacy-policy link.
- Any future multi-program schema extension must be additive and separately verified. Do not alter existing operational tables.

### Edge Functions

The existing `panduin-api` function is operational and must not be redeployed, renamed, or modified for this project.

1. `landing-lead` — new isolated public endpoint; JWT verification may be disabled only because visitors are anonymous. Compensate with strict server-side validation, origin checks, honeypot, rate limiting, and CAPTCHA/Turnstile. Insert into Supabase first, then attempt Sheets sync. A Sheets outage must not lose the lead.
2. `landing-publish` — new authenticated endpoint. Validate the Supabase user and admin authorization server-side. Accept only the allowed content schema and approved asset paths. Commit content/assets to the configured GitHub repository using the PAT secret. Use GitHub Contents API with SHA checks and explicit commit messages. Do not accept arbitrary repository names, paths, branch names, or file contents from untrusted callers.
3. Optional `landing-sheets-retry` — authenticated/admin or scheduled retry for leads whose Sheets sync failed.

Deploy new functions under new names only. Never replace `panduin-api`.

### Google Sheets

Recommended first implementation: a Google Apps Script Web App owned by the organization. The Supabase Edge Function posts a normalized lead payload to the Apps Script endpoint with a shared secret stored in Supabase Edge Function secrets. Apps Script validates the shared secret and appends a row to the designated spreadsheet.

Supabase remains the system of record. Add a retry path so temporary Sheets errors do not drop leads. Do not put the Apps Script URL/token in public client code.

### WhatsApp

After the lead is saved successfully, open a `wa.me` link with a prefilled message containing the school, NPSN, contact, and selected program. Normalize Indonesian phone numbers to international format. Do not claim a WhatsApp message was sent; the visitor must press Send in WhatsApp. Keep the destination configurable per program when multi-program support is implemented.

### GitHub publishing and PAT

- Create a fine-grained PAT scoped only to `psptskasaofficials/erha`.
- Grant only the minimum required repository permissions (Contents: read/write; Metadata: read). Add workflow permissions only if a later deployment design proves they are needed.
- Store it as an Edge Function secret such as `GITHUB_PAT`; never ask an admin to paste it into a browser form.
- Store fixed repository configuration server-side (owner, repo, target branch, content paths), not as caller-controlled request fields.
- Publish to a dedicated content branch or open a pull request for review before production. Direct commits to `main` should be an explicit later operational choice.
- Rotate/revoke the PAT if it is ever exposed. Never log request headers or token values.

## Delivery phases

### Phase 0 — safety and baseline
- Work only on `feat/pandu-tka-landing-v1`.
- Preserve `main` unchanged.
- Preserve current PANDU TKA functionality and existing Supabase operational services.
- Remove browser-side PAT handling and insecure PIN-only assumptions as part of the publishing/editor migration.
- Confirm hosting/deployment mechanism before changing build output.

### Phase 1 — landing page structure and KITAPANDU identity
- Audit and consolidate existing content from `index.html` and `index2.html`.
- Extract PANDU TKA content into a versioned structured file under a program-specific path.
- Add KITAPANDU parent-brand elements while retaining PANDU TKA identity and existing behavior.
- Improve CTA placement, mobile layout, form accessibility, privacy/consent copy, and page metadata.
- Keep the current site deployable.

### Phase 2 — lead capture
- Use the existing isolated `landing_leads` schema with RLS enabled and no public policies.
- Implement and test the new `landing-lead` function without changing `panduin-api`.
- Add Google Apps Script receiver and retry handling.
- Add WhatsApp prefilled handoff after successful save.

### Phase 3 — hybrid WYSIWYG
- Add protected admin login using Supabase Auth.
- Add inline text/media editor and drag-and-drop approved sections.
- Add preview, draft save, and validation.
- Scope editor content/configuration to a program.
- Do not expose server secrets to the editor.

### Phase 4 — GitHub publishing
- Configure Edge Function secrets in Supabase Dashboard/CLI.
- Implement authenticated `landing-publish`.
- Commit content and approved assets to a development/content branch.
- Verify the commit and deployment before merging to production.

### Phase 5 — multi-program readiness, QA and launch
- Add an additive program identifier to lead/content configuration only after reviewing backward compatibility.
- Test mobile/desktop, keyboard accessibility, form validation, duplicate submissions, spam protection, Sheets outage/retry, WhatsApp handoff, unauthorized admin access, and publish conflicts.
- Run Supabase security/performance checks for the new objects.
- Confirm privacy notice, retention period, and operational ownership before public launch.
- Check KITAPANDU domain and trademark availability before purchase or public legal claims.

## Required operator-provided setup (never commit these values)

- Google Spreadsheet ID and target tab.
- Google Apps Script Web App URL and shared secret.
- GitHub fine-grained PAT scoped to `psptskasaofficials/erha`.
- Admin email address(es) allowed to access the editor.
- Approved WhatsApp destination number(s), preferably configurable per program.
- Public website domain/origin and hosting/deployment target.
- Privacy-policy URL and approved consent wording.

## Known pre-existing Supabase risk

Earlier inventory checks found existing public-schema tables with RLS disabled. The exact inventory must be refreshed before any security remediation. These tables are outside the landing-page scope. Do not enable RLS or change grants/policies on existing operational tables blindly; first map each table to the live application's required access paths and obtain separate approval.


## Implementation status — KITAPANDU visual overhaul

- The public root `index.html` has been redesigned as the KITAPANDU platform landing page with the tagline “Bersama Kita Maju”.
- PANDU TKA remains the first featured program and retains its existing public-facing offer details: school/NPSN registration, PIC contact, service selection, notes, program explanation, testimonials, and gallery.
- The registration form currently validates the NPSN and hands off a prefilled message to the configured ERHA WhatsApp destination. The visitor must press Send in WhatsApp. This frontend handoff is not yet a Supabase lead insert; the isolated `landing_leads` table is not wired to the public form until the dedicated `landing-lead` Edge Function is implemented and tested.
- The obsolete `index2.html` was deleted from the development branch.
- The previous browser-side GitHub PAT controls, browser PIN editor, and direct browser-to-GitHub publishing UI are not included in the redesigned public page. The secure authenticated admin editor and server-side publishing workflow remain future implementation work.
- The three referenced gallery images were checked against the repository's `img/` directory.
- This change is limited to `feat/pandu-tka-landing-v1`; it has not been merged to `main` or deployed to a production domain.


## Implementation status — Supabase lead capture (staged)

- Created a separate development branch `feat/kitapandu-supabase-leads` from `feat/pandu-tka-landing-v1`; the Cloudflare Pages production branch and `main` were not changed.
- Added a new `landing-lead` Edge Function (version 1) with JWT verification disabled for anonymous browser submissions and compensating server-side controls: exact origin allowlist, request-size cap, strict field/package validation, required consent, honeypot, Cloudflare Turnstile verification, and per-NPSN hourly rate limiting.
- The function inserts only into `public.landing_leads`; it does not access PANDU TKA operational tables or modify `panduin-api`.
- Added `public.landing_lead_rate_limits` with RLS enabled, no anon/authenticated table access, and a service-role-only invoker RPC. Verified the anon role cannot select the table or execute the RPC; service_role can insert and execute.
- Updated the branch copy of `index.html` so a successful database save precedes WhatsApp handoff. Added required consent, Turnstile widget placeholder, and honeypot. The publishable key is used only as a public API key; no service-role key is in browser code.
- Added `kebijakan-privasi.html` as a draft; data-retention and deletion terms still require operator approval.
- The Edge Function is deployed as `landing-lead` version 1, but it fails closed with HTTP 503 until `TURNSTILE_SECRET_KEY` and `RATE_LIMIT_HMAC_SECRET` are configured in Supabase Edge Function Secrets. The HTML Turnstile sitekey placeholder must also be replaced with the public sitekey.
- Do not merge this branch or switch the Cloudflare Pages production branch until Turnstile is configured, the privacy draft is approved, and the full form/WhatsApp flow is tested.


## Implementation status — KITAPANDU editor authentication (initial)

- Created `admin/index.html` on `feat/kitapandu-visual-editor` with a Google sign-in screen using Supabase Auth.
- Added `landing-editor-auth` Edge Function (JWT verification enabled). It validates the bearer session with Supabase Auth and authorizes only the two operator-approved email addresses: `e.rofiq@gmail.com` and `psptskasa.officials@gmail.com`.
- Authorization is enforced server-side; a successful Google sign-in alone does not grant editor access.
- The function accepts the KITAPANDU production origins and HTTPS preview origins belonging to the `kitapandu.pages.dev` Cloudflare Pages project.
- No public `index.html`, production branch, `main`, existing lead function, `panduin-api`, operational table, or database schema was changed in this phase.
- The editor interface currently verifies identity only. Package/text/gallery editing and server-side publishing are not yet implemented.
- Before testing on a preview deployment, add that exact preview URL (or a narrowly scoped `https://*.kitapandu.pages.dev/admin` pattern if supported) to Supabase Authentication URL Configuration > Redirect URLs. The existing production `/admin` redirect remains separate.


## Implementation status — visual package editor (initial)

- Added an isolated `public.landing_editor_packages` table with RLS enabled. Anonymous/authenticated roles can read only the `published_packages` column; they cannot read drafts or write any column. The service role is used only inside the server-side editor function.
- Seeded the current three PANDU TKA offers (trial, per-cycle test, and annual premium) as both initial draft and published content.
- Added `landing-editor-packages` Edge Function. Public GET returns only published package content. Admin draft reads and writes require a valid Supabase session and a server-side allowlist check for the two approved administrator emails. The publish action copies validated package data to the published column.
- Expanded the isolated `landing-lead-preview` origin check to accept HTTPS Cloudflare Pages preview hostnames belonging to `kitapandu.pages.dev`, so the editor preview deployment can continue testing the isolated preview form. It still writes only to `landing_lead_preview_tests`.
- Updated `admin/index.html` on `feat/kitapandu-visual-editor` with package fields, a live preview, Save Draft, and Publish controls.
- Updated the branch's public `index.html` to load published package content at runtime and synchronize visible package labels with the form. The existing package identifiers submitted by the lead form remain unchanged to preserve compatibility with the current lead validation.
- This implementation is confined to the editor branch and isolated editor data/functionality. No production branch, `main`, `landing-lead`, `panduin-api`, or PANDU TKA operational tables were changed.
- The editor still needs an end-to-end browser test before relying on Save Draft or Publish. Publishing updates the published package record read by the landing page; it does not commit HTML to GitHub.
