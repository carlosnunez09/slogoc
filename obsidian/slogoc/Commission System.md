# Commission System

## Lifecycle Overview

1. Client submits form (`CommissionsTab.vue`) → `POST /api/commissions` → stored as `pending`
2. Admin reviews in `AdminDashboard.vue`, accepts or declines
3. Admin advances through pipeline stages via `PATCH /api/commissions?id=<id>`
4. Each non-`w_` stage transition triggers a status email to the client (via Resend)
5. When marked `finished`, a `review_token` UUID is generated and emailed to the client
6. Client visits `/review?token=<uuid>` → `ReviewPage.vue` → `POST /api/reviews/submit`
7. Admin approves review in dashboard → appears on public site

## Pipeline Stages

Defined in `src/utils/pipelines.js`.

| Stage         | Waiting? | Client Notified?       |
| ------------- | -------- | ---------------------- |
| `pending`     | No       | On creation            |
| `accepted`    | No       | Yes                    |
| `sketching`   | No       | Yes                    |
| `w_sketch`    | Yes      | No                     |
| `lining`      | No       | Yes (Lineart only)     |
| `w_lining`    | Yes      | No                     |
| `coloring`    | No       | Yes                    |
| `w_coloring`  | Yes      | No                     |
| `rendering`   | No       | Yes (Full Render only) |
| `w_rendering` | Yes      | No                     |
| `finished`    | —        | Yes + review link      |
| `declined`    | —        | Yes                    |

## Commission Form Fields

- `name` — Client display name
- `name_platform` — Where they found the artist (Twitter/X, Discord, etc.)
- `email` — Contact email
- `discord` — Optional Discord handle
- `commission_type` — headshot / halfbody / fullbody / reference_sheet / other
- `description` — Character/scene description
- `reference_urls` — Links to reference images
- `budget` — Client's budget
- `gallery_agreed` — Permission to post in gallery (yes/no)

Honeypot field `website` must be empty to pass bot check.

## Review Token Flow

```
Commission → finished status
     ↓
review_token = UUID v4 generated and saved to DB
     ↓
Email sent to client with /review?token=<uuid>
     ↓
Client submits review via ReviewPage.vue
     ↓
POST /api/reviews/submit?token=<uuid>
  - Validates token exists and is not null
  - Checks rate limit (3/IP/hour via KV)
  - Creates Review row with status = 'pending'
  - Nulls the token (one-time use)
     ↓
Admin approves → status = 'approved' → visible on public site
```

## Admin Dashboard Capabilities

- View all commissions with filters by status
- Advance/revert pipeline stages
- Add internal admin notes
- Soft-delete commissions (`deleted_at` timestamp)
- View and approve/delete reviews
- Upload artwork to gallery
- Edit artwork captions and tags
- Toggle per-commission watermark settings
