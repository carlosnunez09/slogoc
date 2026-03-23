# Commission Review System — Implementation Plan

## Overview
After a commission is marked **completed**, the client receives a one-time review link via email.
They can leave a star rating (required) and an optional written review. All reviews require
admin approval before appearing on the homepage in a dedicated **Reviews** tab.

---

## Security & Performance Requirements

1. **Index `review_token`** — lookups must be fast; token column gets a dedicated index.
2. **Null token after use** — once submitted, `review_token` is set to `NULL` on the Commissions row to strictly enforce single-use. No replays.
3. **Foreign key with CASCADE** — `Reviews.commission_id` references `Commissions.id` with `ON DELETE CASCADE`. If a commission is deleted, its review goes with it.
4. **Rate-limit the submit endpoint** — brute-forcing UUIDs must be infeasible. Reuse existing KV rate-limiter (e.g. 3 attempts per IP per hour).
5. **Cap the public GET endpoint** — homepage fetches only the ~10 most recent approved reviews (ordered by `created_at DESC`) so the query stays fast as reviews accumulate.
6. **Graceful stale-token handling** — if a token is already used (NULL) or invalid, the frontend shows a friendly message ("This review link has already been used or is no longer valid.") rather than an error screen.

---

## Database Changes

### New column on `Commissions`
```sql
ALTER TABLE Commissions ADD COLUMN review_token TEXT;
CREATE UNIQUE INDEX idx_commissions_review_token ON Commissions(review_token)
  WHERE review_token IS NOT NULL;
```
- Generated (UUID v4) the moment status is set to `completed`.
- Set to `NULL` after the review is successfully submitted.
- Unique index ensures no collisions and makes token lookup O(log n).

### New `Reviews` table
```sql
CREATE TABLE IF NOT EXISTS Reviews (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    commission_id INTEGER NOT NULL,
    nickname     TEXT NOT NULL,
    rating       INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 5),
    review_text  TEXT,
    status       TEXT NOT NULL DEFAULT 'pending',  -- 'pending' | 'approved'
    created_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (commission_id) REFERENCES Commissions(id) ON DELETE CASCADE
);
CREATE INDEX idx_reviews_status ON Reviews(status);
```

---

## Backend — API Endpoints

### `POST /api/reviews/submit?token=<uuid>`
- **Auth**: None (public), but rate-limited via KV (3 req / IP / hour).
- **Flow**:
  1. Look up `Commissions` row where `review_token = ?` (uses index).
  2. If not found or token is NULL → return 404 `{ error: "invalid_token" }`.
  3. Validate body: `nickname` (required), `rating` 1–5 (required), `review_text` (optional, max ~1000 chars).
  4. Insert into `Reviews` with `status = 'pending'`.
  5. Set `review_token = NULL` on the `Commissions` row.
  6. Return 201 `{ success: true }`.

### `GET /api/reviews`
- **Auth**: None (public).
- Query: `SELECT * FROM Reviews WHERE status = 'approved' ORDER BY created_at DESC LIMIT 10`.
- Returns nickname, rating, review_text, created_at. No PII from Commissions exposed.

### `PATCH /api/reviews?id=<id>`
- **Auth**: Admin passcode required (`x-admin-passcode` header).
- Body: `{ status: "approved" }` or `{ deleted: true }`.
- Approve → sets `status = 'approved'`.
- Delete → removes the row entirely.

---

## Email Change

The existing **"Your commission is complete!"** email (sent on `completed` status) gets a new CTA button:

```
[ ⭐ Leave a Review ]
href: https://slogoc.com/?tab=review&token=<review_token>
```

- Link is only included when `review_token` is not null (i.e. always at time of sending, since token is generated just before the email fires).

---

## Frontend

### `ReviewTab.vue` (new)
- Shown when URL contains `?tab=review&token=<uuid>`.
- On mount: validates token exists via a lightweight `HEAD` or the submit endpoint's 404 behaviour.
- **Form fields**:
  - Nickname / username (text input, required)
  - Star rating: 1–5 tap-to-select stars (required)
  - Written review (textarea, optional, ~1000 char limit shown)
  - Submit button
- **States**:
  - Loading (token check)
  - Form (valid token)
  - Already used / invalid token → friendly message: *"This review link has already been used or is no longer valid."*
  - Success → *"Thanks for your review! It'll appear on the site once approved."*

### `HomeTab.vue` — Reviews section (new)
- New section below Recent Art titled **"Reviews"**.
- Fetches `GET /api/reviews` (max 10 items).
- Each card shows:
  - ★★★★★ star display (filled/unfilled based on rating)
  - Nickname / username
  - Optional review text
  - `✓ Verified Buyer` subtext (always shown — all reviews come through the commission flow)
- Only rendered if at least 1 approved review exists (no empty section).

### Admin Dashboard — Reviews tab (addition)
- New tab alongside Commissions, Art, Blog.
- Lists all `pending` reviews by default (filter: pending / approved / all).
- Each row shows: nickname, star rating, review text preview, commission ID, date.
- Actions: **Approve** / **Delete**.
- Approved reviews move off the pending list immediately.

---

## Open Questions / To Decide Later

- [ ] Should the admin get an email notification when a new review comes in? (like commission submissions do)
- [ ] Should approved reviews show the commission type (e.g. "Full Color Illustration") alongside the nickname?
- [ ] Cap on review text length — 1000 chars feels right, confirm?
- [ ] Should the Reviews section on the homepage show a summary (e.g. "4.9 ★ avg from 12 reviews")?

---

## Implementation Order

1. DB migration SQL file (new column + table + indexes)
2. Token generation in `commissions.js` on `completed` transition
3. Updated completion email with review link
4. `POST /api/reviews/submit` endpoint
5. `GET /api/reviews` endpoint
6. `PATCH /api/reviews` admin endpoint
7. `ReviewTab.vue` frontend form
8. Reviews section in `HomeTab.vue`
9. Admin dashboard Reviews tab
