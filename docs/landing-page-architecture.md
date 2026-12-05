# PANDU TKA Marketing Landing Page — Technical Plan

## Decisions

- Repository: `psptskasaofficials/erha`
- Development branch: `feat/pandu-tka-landing-v1` (based on `main`)
- Public site: keep the current PANDU TKA content and visual identity while incrementally modularizing the existing static site.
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

### Public website

- Preserve the existing marketing copy and PANDU TKA brand elements.
- Make the layout responsive and keep semantic headings, accessible form labels, keyboard support, and fast-loading media.
- Keep the page content in a structured document (for example `content/landing-page.json`) so routine copy changes do not require editing the rendering code.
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
- The editor sends the final structured content to an authenticated Edge Function.

### Supabase

Use the existing `panduintka` project. Do not modify the existing PANDU TKA operational tables as part of this landing-page rollout.

Create an isolated `landing_leads` table with:
- `id` UUID primary key;
- `created_at` timestamptz;
- `school_name`, `npsn`, `education_level`;
- `contact_name`, `contact_role`, `whatsapp`;
- `interest_package`, `region`, `notes`;
- `source`, `utm_source`, `utm_medium`, `utm_campaign`, `landing_path`;
- `consent_at`;
- `sheet_sync_status`, `sheet_synced_at`, `sheet_sync_error` (do not store credentials or full upstream response bodies here).

Security:
- Enable RLS on `landing_leads`.
- Do not grant anonymous or authenticated users direct table access.
- Only server-side Edge Functions using a Supabase secret/service credential may insert or update rows.
- Do not put a service-role/secret key in the website bundle.
- Use input validation, request-size limits, a honeypot, origin allowlisting, rate limiting, and CAPTCHA/Turnstile before public launch.
- Avoid collecting student data; this form is for school/business contacts only.
- Retain a consent statement and privacy-policy link.

### Edge Functions

1. `landing-lead` — public endpoint, JWT verification disabled only because visitors are anonymous; compensate with strict server-side validation, origin checks, honeypot, rate limiting, and CAPTCHA/Turnstile. Insert into Supabase first, then attempt Sheets sync. A Sheets outage must not lose the lead.
2. `landing-publish` — authenticated endpoint. Validate the Supabase user and admin authorization server-side. Accept only allowed content schema and image paths. Commit content/assets to the configured GitHub repository using the PAT secret. Use the GitHub Contents API with SHA checks and explicit commit messages. Do not accept arbitrary repository names, paths, branch names, or file contents from untrusted callers.
3. Optional `landing-sheets-retry` — authenticated/admin or scheduled retry for leads whose Sheets sync failed.

### Google Sheets

Recommended first implementation: a Google Apps Script Web App owned by the organization. The Supabase Edge Function posts a normalized lead payload to the Apps Script endpoint with a shared secret stored in Supabase Edge Function secrets. Apps Script validates the shared secret and appends a row to the designated spreadsheet.

Supabase remains the system of record. Add a retry path so temporary Sheets errors do not drop leads. Do not put the Apps Script URL/token in public client code.

### WhatsApp

After the lead is saved successfully, open a `wa.me` link with a prefilled message containing the school, NPSN, contact, and selected program. Normalize Indonesian phone numbers to international format. Do not claim a WhatsApp message was sent; the visitor must press Send in WhatsApp.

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
- Remove browser-side PAT handling and insecure PIN-only assumptions as part of the publishing/editor migration.
- Confirm hosting/deployment mechanism before changing build output.

### Phase 1 — landing page structure
- Audit and consolidate the existing content from `index.html` and `index2.html`.
- Extract content into a versioned structured file.
- Improve CTA placement, mobile layout, form accessibility, privacy/consent copy, and page metadata.
- Keep current site deployable.

### Phase 2 — lead capture
- Add isolated schema/migration for `landing_leads` with RLS enabled and no public policies.
- Implement and test `landing-lead`.
- Add Google Apps Script receiver and retry handling.
- Add WhatsApp prefilled handoff after successful save.

### Phase 3 — hybrid WYSIWYG
- Add protected admin login using Supabase Auth.
- Add inline text/media editor and drag-and-drop approved sections.
- Add preview, draft save, and validation.
- Do not expose server secrets to the editor.

### Phase 4 — GitHub publishing
- Configure Edge Function secrets in Supabase Dashboard/CLI.
- Implement authenticated `landing-publish`.
- Commit content and approved assets to a development/content branch.
- Verify the commit and deployment before merging to production.

### Phase 5 — QA and launch
- Test mobile/desktop, keyboard accessibility, form validation, duplicate submissions, spam protection, Sheets outage/retry, WhatsApp handoff, unauthorized admin access, and publish conflicts.
- Run Supabase security/performance checks for the new objects.
- Confirm privacy notice, retention period, and operational ownership before public launch.

## Required operator-provided setup (never commit these values)

- Google Spreadsheet ID and target tab.
- Google Apps Script Web App URL and shared secret.
- GitHub fine-grained PAT scoped to `psptskasaofficials/erha`.
- Admin email address(es) allowed to access the editor.
- Approved WhatsApp destination number.
- Public website domain/origin and hosting/deployment target.
- Privacy-policy URL and approved consent wording.

## Known pre-existing Supabase risk

The database inventory reported 17 existing public tables with RLS disabled. These are outside the landing-page scope and must be reviewed separately. Do not enable RLS on those tables blindly: policies must be designed against the live application's required access paths first.
