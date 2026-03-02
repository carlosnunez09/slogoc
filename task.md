# Commissions System Implementation

## Phase 1: Planning & Design

- [x] Research existing codebase architecture
- [x] Write implementation plan
- [x] Get user approval on plan

## Phase 2: Database & Backend

- [x] Create `Commissions` table in D1 (schema + migration SQL)
- [x] Create `functions/api/commissions.js` API endpoint
  - [x] `POST`: Submit commission request (public, rate-limited)
  - [x] `GET`: List commissions (admin-only)
  - [x] `PATCH`: Update commission status (admin-only)
- [x] Implement spam protection (rate limiting via KV + honeypot field)

## Phase 3: Frontend — Commission Request Form

- [x] Redesign [`CommissionsTab.vue`](file:///Users/carlosnunez/Documents/slogoc/src/components/CommissionsTab.vue) with two sections:
  - [x] Commission examples gallery (existing artwork display)
  - [x] Commission request form with confirmation flow
- [x] Multi-step form: Fill details → Review/Confirm → Submit
- [x] Add **"You'll be mailed back"** confirmation message on success screen
- [x] Client-side validation + honeypot spam trap

## Phase 4: Admin Dashboard

- [x] Add commissions management panel to [`AdminDashboard.vue`](file:///Users/carlosnunez/Documents/slogoc/src/components/AdminDashboard.vue)
- [x] View/filter incoming commission requests
- [x] Update status (`pending` → `accepted` → `in-progress` → `completed`)
- [x] Reply to users manually via your iCloud email (shown in the request detail)

## Phase 5: Verification & Testing

- [x] Test form submission flow end-to-end
- [x] Test rate limiting / spam protection
- [x] Test admin commission management
- [x] Verify DB is not publicly accessible

---

## Implementation Plan

Build a complete commission request system for the slogoc portfolio site. Users submit a commission request via a form → the site owner gets notified in the admin dashboard → the owner replies to the user manually from their iCloud email. All data is stored securely in D1 with rate limiting and spam protection.

---

### ⚠️ User Review Required

> **IMPORTANT — Email Approach**
>
> Email will use **Option B (Manual)** with a user-friendly notice:
>
> - No programmatic email sending — the system stores requests in D1 and surfaces them in the admin dashboard.
> - When a user submits a commission request, the success screen will clearly say:
>   > *"Your request has been received! You'll be mailed back at the email you provided."*
> - You (the site owner) reply to users directly from your **iCloud email** using the address they submitted.
> - This keeps things simple, reliable, and requires zero DNS/SMTP configuration.
> - **Domain email note:** Replies will be sent from your domain address — e.g. `commissions@slogoc.com` (or whichever `@slogoc.com` address you configure in iCloud). This keeps the branding consistent and professional rather than replying from a personal address.

> **WARNING — Database Security**
>
> The D1 database is never exposed to the public. Users interact only through your API endpoints in `functions/api/`. Nobody can query, browse, or see the raw database — it's a Cloudflare-side resource only accessible via your Worker bindings.

> **CAUTION — Spam Protection Strategy**
>
> Three-layer defense, no CAPTCHA required:
>
> 1. **IP rate limiting** (via existing KV pattern) — max 3 commission requests per IP per hour
> 2. **Honeypot field** — a hidden form field that bots fill in but humans don't
> 3. **Confirmation step** — users must review and explicitly confirm before submitting

---

### Proposed Changes

#### Database Layer

**[NEW] `commissions_schema.sql`**

New SQL migration to create the `Commissions` table:

```sql
CREATE TABLE IF NOT EXISTS Commissions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    -- Requester info
    name TEXT NOT NULL,
    email TEXT NOT NULL,
    discord TEXT,
    -- Commission details
    commission_type TEXT NOT NULL,
    description TEXT NOT NULL,
    reference_urls TEXT,        -- JSON array of reference image URLs
    budget TEXT,
    -- Status tracking
    status TEXT DEFAULT 'pending',  -- pending | accepted | in_progress | completed | declined
    admin_notes TEXT,           -- internal only, never exposed to public API
    -- Anti-spam
    ip_address TEXT,
    -- Timestamps
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```

- `admin_notes` and `ip_address` are never returned by the public API
- `status` is only modifiable via admin-authenticated endpoints
- No user can read another user's commission data

---

#### Backend API

**[NEW] `commissions.js`**

Three handlers following the existing pattern in `art.js`:

| Method  | Auth                  | Description                              |
|---------|-----------------------|------------------------------------------|
| `POST`  | Public (rate-limited) | Submit a new commission request          |
| `GET`   | Admin passcode        | List all commissions with filters        |
| `PATCH` | Admin passcode        | Update status / add admin notes          |

**POST (public):**

- Validates required fields (`name`, `email`, `type`, `description`)
- Checks honeypot field (`website` — if filled, silently rejects)
- Rate limits via KV: `commission_ratelimit:{ip}` — max 3/hour
- Inserts into D1
- Returns success with a commission reference ID

**GET (admin):**

- Returns all commissions, newest first
- Supports `?status=pending` filter
- Admin sees all fields

**PATCH (admin):**

- Updates `status` and/or `admin_notes`
- Sets `updated_at` timestamp

**[MODIFY] `auth.js`**

Export a reusable `checkAdminPasscode` helper to avoid duplicating the rate-limit + passcode verification pattern across `art.js` and `commissions.js`.

---

#### Frontend — Commission Request Form

**[MODIFY] [`CommissionsTab.vue`](file:///Users/carlosnunez/Documents/slogoc/src/components/CommissionsTab.vue)**

Complete redesign with two sections:

1. **Commission Examples** (top) — existing masonry gallery of artwork tagged `"commissions"`
2. **Request Form** (below) — multi-step flow:
   - **Step 1: Fill Form** — name, email, Discord (optional), commission type, description, reference URLs, budget range
   - **Step 2: Review & Confirm** — summary of entered info with "Go Back" and "Submit Request"
   - **Step 3: Success** — confirmation message with reference ID and the notice:
     > *"Your request has been received! You'll be mailed back at the email you provided."*

Design details:

- Hidden honeypot `<input name="website">` (CSS `display:none`)
- Client-side validation with clear error messages
- Loading spinner during submission
- Matches existing dark theme (`bg #2a2a2a`, borders `#444`, accent `#aaaaff`)

---

#### Admin Dashboard

**[MODIFY] [`AdminDashboard.vue`](file:///Users/carlosnunez/Documents/slogoc/src/components/AdminDashboard.vue)**

New "Commissions" management section (tab or collapsible panel):

- Table/card list of all commission requests
- Color-coded status badges: `pending`=yellow, `accepted`=green, `in_progress`=blue, `declined`=red, `completed`=purple
- Click to expand full details (including submitter's email for manual reply)
- Status dropdown to update
- Admin notes textarea
- Filter by status

---

### Verification Plan

> No existing test framework found. Verification is manual/browser-based using `npm run dev` + `wrangler`.

#### Form Submission Flow

1. Run `npm run dev` locally
2. Navigate to the Commissions tab
3. Fill out the commission form with test data
4. Verify Step 2 shows a correct review summary
5. Click "Submit Request" — verify Step 3 shows the **"you'll be mailed back"** message
6. Verify the request appears in the admin dashboard

#### Spam Protection

1. Submit 3+ requests rapidly from the same session → 4th should be rate-limited
2. Fill the honeypot field via DevTools → should silently reject (no DB insert)

#### Database Security

1. `GET /api/commissions` without admin passcode → `401`
2. `PATCH /api/commissions` without admin passcode → `401`
3. Confirm no public endpoint can list other users' commissions

#### Admin Panel

1. Log into admin dashboard
2. Verify commission requests appear with correct details and submitter email visible for manual reply
3. Change a request's status from `pending` to `accepted`
4. Verify the status update persists after page refresh
