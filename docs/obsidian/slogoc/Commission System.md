# Commission system

End-to-end behaviour for public intake, coupons, pipeline progression, email, optional Discord alerts, and reviews.

## Lifecycle (short)

1. Visitor completes **`CommissionsTab.vue`** (pricing + optional coupon + references).
2. **`POST /api/commissions`** validates honeypot + KV rate limit, gap-fills `id`, inserts `Commissions`, uploads refs to R2, sends Resend emails, optionally posts a **Discord embed** (`DISCORD_WEBHOOK_URL`).
3. Admin drives status via **`PATCH /api/commissions`** from **`AdminDashboard.vue`**.
4. Moves through **`src/utils/pipelines.js`** stages; non-`w_` transitions can email the client.
5. On **`finished`**, server sets **`review_token`**, emails the review link.
6. Client submits via **`POST /api/reviews/submit?token=`** → review row + token cleared.
7. Admin **`PATCH /api/reviews`** approves → public **`GET /api/reviews`** surfaces it (e.g. queue / home sections).

## Public form (conceptual)

Fields evolve with the UI; authoritative validation is **`CommissionsTab.vue`** + **`commissions.js` `onRequestPost`**. Typical groups:

- Identity: `name`, `name_platform`, `email`
- Slot: `commission_style`, `commission_size`, `commission_background` (used for quote + persistence summary, not always separate DB columns — see [[Database Schema]])
- `description`, reference images (`ref_image_*` in multipart), optional `coupon_code`
- Legal / gallery: `gallery_agreed`
- Bot trap: honeypot field (`website`)

Reference images land in R2 under **`commissions/{id}/…`**; keys JSON-encoded into **`reference_urls`**.

## **`POST /api/commissions/send-artwork`** (admin)

Separate from pipeline status: admin can push the **final binary** to R2 and email it as an attachment with a minimal plaintext body. See `functions/api/commissions/send-artwork.js`.

## Pricing and coupons

- Base price from **style × size × background** tables in the frontend; server recomputes / enforces against tampering as implemented in `commissions.js`.
- **`POST /api/coupons/validate`** — public; KV key `coupon_validate:<ip>`.
- Coupons may **lock** style / size / background — server must agree with the UI before insert.
- Redemption recorded in **`CouponRedemptions`**; **`Coupons.uses_count`** incremented.

## Pipeline stages

| Stage | Waiting? | Typical client email? |
|-------|----------|------------------------|
| `pending` | No | Receipt on create |
| `accepted` | No | Yes |
| `sketching` | No | Yes |
| `w_sketch` | Yes (internal hold) | No |
| `lining` / `w_lining` | Mixed | Yes for active `lining`; no for `w_lining` |
| `coloring` / `w_coloring` | Mixed | Same pattern |
| `rendering` / `w_rendering` | Full render only | Same pattern |
| `finished` | No | Completion + review link |
| `completed` | Legacy terminal | Still respected in older rows / queue filters |
| `declined` | No | Decline email |

Exact notify matrix is implemented in the worker — treat this table as mental model, not a spec.

## Review flow

```text
finished → review_token issued → email
  → GET /review?token=…
  → POST /api/reviews/submit?token=…
  → Reviews row (pending), token NULLed
  → admin PATCH → approved → public GET /api/reviews
```

**Ratings:** `overall_rating` required; sub-ratings and `review_text` optional after the relax migration (see [[Database Schema]]).

## Admin dashboard (functional areas)

Art, blog, commissions (lifecycle + send-artwork), finished / declined archive, reviews moderation, donations + goals, coupons, soft-delete trash, preview tools, settings helpers (Discord test ping, thumbnails, …).

## Related

- [[Flowcharts/Commission Lifecycle Flow]]
- [[Flowcharts/Review Token Flow]]
- [[Discord Webhook Alerts]]
- [[Architecture]]
