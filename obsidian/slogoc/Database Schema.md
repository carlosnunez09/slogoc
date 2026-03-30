# Database Schema

D1 SQLite database bound as `DB`. Schema defined in `schema.sql` (production) and `local-schema.sql` (local dev).

## Tables

### Artworks

| Column | Type | Notes |
|---|---|---|
| `id` | INTEGER PK | Auto-increment |
| `filename` | TEXT | R2 path e.g. `2025/image.webp` |
| `caption` | TEXT | Internal/admin caption |
| `display_caption` | TEXT | Public-facing caption |
| `tags` | TEXT | JSON string array e.g. `["2025","furry","bust"]` |
| `created_at` | TIMESTAMP | Auto default |

### BlogPosts

| Column | Type | Notes |
|---|---|---|
| `id` | INTEGER PK | Auto-increment |
| `title` | TEXT NOT NULL | |
| `content` | TEXT NOT NULL | |
| `created_at` | TIMESTAMP | |

### Commissions

| Column | Type | Notes |
|---|---|---|
| `id` | INTEGER PK | Auto-increment |
| `name` | TEXT NOT NULL | Client name |
| `name_platform` | TEXT | Where found (Twitter/X, Discord, etc.) |
| `email` | TEXT NOT NULL | |
| `discord` | TEXT | Optional |
| `commission_type` | TEXT | headshot / halfbody / fullbody / reference_sheet / other |
| `description` | TEXT NOT NULL | |
| `reference_urls` | TEXT | |
| `budget` | TEXT | |
| `status` | TEXT | Pipeline stage — see pipelines.js |
| `admin_notes` | TEXT | Internal only |
| `gallery_agreed` | TEXT | `yes` or `no` |
| `ip_address` | TEXT | Submitter IP |
| `deleted_at` | TEXT | Soft delete timestamp; NULL = active |
| `review_token` | TEXT | UUID v4; nulled after review submission |
| `finished_at` | TEXT | Timestamp when marked finished |
| `created_at` | TIMESTAMP | |
| `updated_at` | TIMESTAMP | Auto-updated by SQL trigger |

**Indexes:**
- `idx_commissions_review_token` — unique, WHERE `review_token IS NOT NULL`

**Trigger:** `updated_at` is automatically set on UPDATE via `update_commissions_updated_at` trigger.

### Reviews

| Column | Type | Notes |
|---|---|---|
| `id` | INTEGER PK | |
| `commission_id` | INTEGER NOT NULL | FK → Commissions(id) CASCADE DELETE |
| `nickname` | TEXT NOT NULL | Display name (not necessarily real name) |
| `overall_rating` | INTEGER | 1–5 |
| `communication_rating` | INTEGER | 1–5 |
| `turnaround_rating` | INTEGER | 1–5 |
| `cost_rating` | INTEGER | 1–5 |
| `review_text` | TEXT NOT NULL | Public review body |
| `private_feedback` | TEXT | Admin-only feedback |
| `status` | TEXT | `pending` or `approved` |
| `created_at` | TIMESTAMP | |

**Indexes:** `idx_reviews_status`

## Important Query Patterns

```sql
-- Active commissions (exclude soft-deleted)
SELECT * FROM Commissions WHERE deleted_at IS NULL;

-- Public queue (non-finished, non-deleted)
SELECT * FROM Commissions
WHERE deleted_at IS NULL AND status NOT IN ('finished','declined','completed');

-- Approved reviews only
SELECT * FROM Reviews WHERE status = 'approved';

-- Lookup commission by review token
SELECT * FROM Commissions
WHERE review_token = ? AND deleted_at IS NULL;
```
