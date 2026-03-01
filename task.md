# Commissions System Implementation

## Phase 1: Planning & Design
- [x] Research existing codebase architecture
- [/] Write implementation plan
- [ ] Get user approval on plan

## Phase 2: Database & Backend
- [ ] Create `Commissions` table in D1 (schema + migration SQL)
- [ ] Create `functions/api/commissions.js` API endpoint
  - [ ] POST: Submit commission request (public, rate-limited)
  - [ ] GET: List commissions (admin-only)
  - [ ] PATCH: Update commission status (admin-only)
- [ ] Implement spam protection (rate limiting via KV + honeypot field)
- [ ] Add email notification via Cloudflare Email Workers (MailChannels)

## Phase 3: Frontend - Commission Request Form
- [ ] Redesign [CommissionsTab.vue](file:///c:/Users/Carlo/Documents/slogoc/src/components/CommissionsTab.vue) with two sections:
  - [ ] Commission examples gallery (existing artwork display)
  - [ ] Commission request form with confirmation flow
- [ ] Multi-step form: Fill details → Review/Confirm → Submit
- [ ] Client-side validation + honeypot spam trap

## Phase 4: Admin Dashboard
- [ ] Add commissions management panel to [AdminDashboard.vue](file:///c:/Users/Carlo/Documents/slogoc/src/components/AdminDashboard.vue)
- [ ] View/filter incoming commission requests
- [ ] Update status (pending → accepted → in-progress → completed)
- [ ] Reply to commissions (triggers email back to user)

## Phase 5: Verification & Testing
- [ ] Test form submission flow end-to-end
- [ ] Test rate limiting / spam protection
- [ ] Test admin commission management
- [ ] Verify DB is not publicly accessible
- [ ] Test email sending & receiving




Commissions System — Implementation Plan
Build a complete commission request system for the slogoc portfolio site. Users submit a commission request via a form → the site owner gets notified → the owner can respond from the admin dashboard → an email reply is sent to the user. All data is stored securely in D1 with rate limiting and spam protection.

User Review Required
IMPORTANT

Email Sending Options — Since you use iCloud Custom Email (which doesn't provide SMTP credentials for programmatic sending), we have two realistic options:

Option A — Cloudflare Email Routing + MailChannels (Recommended) Cloudflare Pages has free built-in integration with MailChannels for sending transactional email. You set a DNS TXT record to authorize MailChannels, and your Workers can send email with a fetch() call — no SMTP needed. Emails come from your domain (e.g. commissions@slogoc.com). iCloud still receives your inbox mail normally.

Option B — Manual Email (Simplest, No Code) Skip programmatic email entirely. The admin dashboard shows new requests. You reply to users manually from your iCloud email. The system just stores requests in the database and you manage them via the admin panel.

Which option do you prefer? If Option A, what is your domain name so I can provide the correct DNS records?

WARNING

Database Security — The D1 database is never exposed to the public. Users interact only through your API endpoints in functions/api/. The API controls exactly what data goes in and comes out. Nobody can query, browse, or see the raw database — it's a Cloudflare-side resource only accessible via your Worker bindings.

CAUTION

Spam Protection Strategy — I'll implement a 3-layer defense:

IP rate limiting (existing KV pattern) — max 3 commission requests per IP per hour
Honeypot field — a hidden form field that bots fill in but humans don't
Confirmation step — users must review and explicitly confirm before submitting
This handles the vast majority of spam without requiring a CAPTCHA. If you want Cloudflare Turnstile (their free CAPTCHA) added later, we can layer that on.

Proposed Changes
Database Layer
[NEW] 
commissions_schema.sql
New SQL migration file to create the Commissions table:

sql
CREATE TABLE IF NOT EXISTS Commissions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    -- Requester info
    name TEXT NOT NULL,
    email TEXT NOT NULL,
    discord TEXT,               -- optional Discord handle
    -- Commission details
    commission_type TEXT NOT NULL,   -- e.g. 'headshot', 'halfbody', 'fullbody', 'reference_sheet'
    description TEXT NOT NULL,
    reference_urls TEXT,        -- JSON array of reference image URLs
    budget TEXT,                -- user's budget range
    -- Status tracking
    status TEXT DEFAULT 'pending',  -- pending | accepted | in_progress | completed | declined
    admin_notes TEXT,           -- internal notes (never exposed to public)
    -- Anti-spam
    ip_address TEXT,
    -- Timestamps
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
The admin_notes and ip_address fields are never returned by the public API
Status is only modifiable via admin-authenticated endpoints
No user can read other users' commission data
Backend API
[NEW] 
commissions.js
Three handlers following the existing pattern in art.js:

Method	Auth	Description
POST	Public (rate-limited)	Submit a new commission request
GET	Admin passcode	List all commissions with filters
PATCH	Admin passcode	Update status / add admin notes
POST (public):

Validates required fields (name, email, type, description)
Checks honeypot field (website — if filled, silently rejects)
Rate limits via KV: commission_ratelimit:{ip} — max 3/hour
Inserts into D1
Optionally sends notification email (depending on email option chosen)
Returns success with a commission reference ID
GET (admin):

Returns all commissions ordered by newest first
Supports ?status=pending filter
Strips nothing — admin sees all fields
PATCH (admin):

Updates status and/or admin_notes
Sets updated_at timestamp
If email option A is chosen, can trigger a reply email to the user
[MODIFY] 
auth.js
Minor: export a reusable checkAdminPasscode helper that combines the rate-limit check + passcode verification (since this pattern is repeated in art.js and will now be used in commissions.js too).

Frontend — Commission Request Form
[MODIFY] 
CommissionsTab.vue
Complete redesign with two sections:

Commission Examples (top) — existing masonry gallery of artwork tagged "commissions"
Request Form (below) — multi-step submission flow:
Step 1: Fill Form — name, email, Discord (optional), commission type dropdown, description textarea, reference URLs, budget range
Step 2: Review & Confirm — shows a summary of all entered info with "Go Back" and "Submit Request" buttons
Step 3: Success — confirmation message with reference ID
Design elements:

Hidden honeypot <input name="website"> (CSS display:none)
Client-side validation with clear error messages
Loading spinner during submission
Matches existing dark theme (bg #2a2a2a, borders #444, accent #aaaaff)
Admin Dashboard
[MODIFY] 
AdminDashboard.vue
Add a new "Commissions" management section (tab or collapsible panel) to the existing admin dashboard:

Table/card list of all commission requests
Color-coded status badges (pending=yellow, accepted=green, in_progress=blue, declined=red, completed=purple)
Click to expand details
Status dropdown to update
Admin notes textarea
Filter by status
Verification Plan
Automated Tests
No existing test framework was found in the project. The project uses npm run dev for local dev and wrangler for deployment. Since this is a Cloudflare Pages project without a test runner, verification will be manual/browser-based.

Manual Verification
Form Submission Flow

Run npm run dev locally
Navigate to the Commissions tab
Fill out the commission form with test data
Verify Step 2 shows a correct review summary
Click "Submit Request" and verify Step 3 shows success
Verify the request appears in the admin dashboard
Spam Protection

Submit 3+ commission requests rapidly from the same session
Verify the 4th request is rate-limited with a friendly error message
Use browser DevTools to fill the honeypot field and submit
Verify it silently rejects (returns success to not tip off bots, but doesn't store)
Database Security

Try to access GET /api/commissions without the admin passcode → should return 401
Try to access PATCH /api/commissions without the admin passcode → should return 401
Confirm there's no way to list other users' commissions from the public API
Admin Panel

Log into admin dashboard
Verify commission requests appear with correct details
Change a request's status from "pending" to "accepted"
Verify the status update persists after page refresh
Email (if Option A chosen)

Submit a commission request
Verify notification email arrives in your iCloud inbox
Reply from admin panel and verify the user receives the email