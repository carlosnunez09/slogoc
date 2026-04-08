# Commission System

## Lifecycle Overview

1. Client fills out the public form in `CommissionsTab.vue`.
2. Client-side pricing is computed from style + size + background, with optional coupon validation before submit.
3. `POST /api/commissions` stores the request as `pending`, uploads reference images to R2, records any coupon redemption, and sends receipt + owner notification emails.
4. Admin reviews the request in `AdminDashboard.vue` and either accepts, declines, or advances it through the pipeline.
5. Non-waiting status changes send threaded email updates through Resend.
6. When a commission is marked `finished`, the server generates a one-time `review_token`.
7. Client opens `/review?token=<uuid>` and submits a review via `POST /api/reviews/submit`.
8. Admin approves the review, after which it becomes visible on the public queue page.

## Public Form Surface

Current frontend fields:

- `name`
- `name_platform`
- `email`
- `commission_style`
- `commission_size`
- `commission_background`
- `description`
- reference image uploads (up to 10, client-side converted to WebP)
- optional `coupon_code`
- `gallery_agreed`
- honeypot `website`

Notes:

- The backend still accepts a legacy `discord` field, but the current public form does not expose it.
- `commission_type` stored by the backend is now a composed summary string rather than the older headshot/halfbody/reference-sheet enum shape.
- Reference uploads are stored in R2 under `commissions/{commissionId}/...` and then the keys are persisted into `reference_urls`.

## Pricing and Coupons

### Base Pricing

The public form calculates price from:

- style: `lineart`, `flat_color`, `full_render`
- size: `bust`, `halfbody`, `fullbody`
- background: `transparent`, `flat_color`, `detailed`

### Coupon Flow

- Client validates a code through `POST /api/coupons/validate`.
- Valid coupons can discount by percentage, fixed amount, or free service.
- Latest upstream supports locking a coupon to:
  - commission style
  - commission size
  - commission background
- On submit, the server re-validates the coupon and enforces locked values before accepting the request.
- Successful redemptions create a `CouponRedemptions` row and increment `Coupons.uses_count`.

## Pipeline Stages

Defined in `src/utils/pipelines.js`.

| Stage | Waiting? | Client notified? |
|---|---|---|
| `pending` | No | Receipt email on creation |
| `accepted` | No | Yes |
| `sketching` | No | Yes |
| `w_sketch` | Yes | No |
| `lining` | No | Yes, lineart only |
| `w_lining` | Yes | No |
| `coloring` | No | Yes |
| `w_coloring` | Yes | No |
| `rendering` | No | Yes, full render only |
| `w_rendering` | Yes | No |
| `finished` | No | Yes, with review link |
| `completed` | Legacy | Yes, still supported in API/public queue |
| `declined` | No | Yes |

## Review Flow

```text
commission finished
  -> review_token generated on Commissions row
  -> client receives review link
  -> POST /api/reviews/submit?token=...
  -> review stored as pending
  -> token cleared
  -> admin approves
  -> public queue page can display the approved review
```

Current review requirements:

- `overall_rating` is required
- `communication_rating`, `turnaround_rating`, `cost_rating` are optional
- `review_text` is optional
- `private_feedback` is optional and admin-only

## Admin Dashboard Capabilities

Observed tabs and responsibilities:

- Art: upload, watermark preview, replace, delete, caption/tag editing
- Blog: create, edit, pin, and delete announcements
- Commissions: full lifecycle management, pricing notes, reference downloads, quick actions
- Finished: completed and declined work management
- Reviews: moderation and approval
- Donations: manage goals and donor records
- Coupons: create, edit, activate/deactivate, and delete discount codes
- Trash: restore soft-deleted commissions
- Preview: render review page and email previews with sample data
- Settings: currently placeholder/planned controls
