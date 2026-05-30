# Database schema (D1)

Binding name in Workers: **`DB`** (see `wrangler.toml`).

## Where the truth lives

| Artifact | Path | Role |
|----------|------|------|
| Local baseline schema | `migrations/local-schema.sql` | Used by `npm run dev:db:init` |
| Local seed data | `migrations/seed.sql` | Used by `npm run dev:db:seed` |
| Historical / incremental SQL | `migrations/*.sql` | Port older production DBs forward; documents one-off fixes |

Older notes sometimes referenced root-level `schema.sql` / `local-schema.sql`. In this repo layout, **everything lives under `migrations/`**.

Always read **baseline + migrations** when verifying a column (e.g. coupon lock fields, Ko-fi dedupe index) exists in every environment.

## Tables

### Artworks

| Column | Type | Notes |
|--------|------|-------|
| `id` | INTEGER PK | Auto-increment |
| `filename` | TEXT NOT NULL | R2 key for the primary (often watermarked) asset |
| `original_filename` | TEXT | Optional secondary R2 key |
| `caption` | TEXT | Admin-only title / internal label |
| `display_caption` | TEXT | Public caption when set |
| `tags` | TEXT | JSON string array |
| `created_at` | TIMESTAMP | Default current timestamp |

Thumbnail / dimension columns may exist depending on which migrations were applied — grep `migrations/` for `thumbnail` / `display` if in doubt.

### BlogPosts

| Column | Type | Notes |
|--------|------|-------|
| `id` | INTEGER PK | |
| `title` | TEXT NOT NULL | |
| `content` | TEXT NOT NULL | Markdown stored as text |
| `pinned` | INTEGER NOT NULL DEFAULT 0 | Pinned posts surface first in UI |
| `created_at` | TIMESTAMP | |

### Commissions

| Column | Type | Notes |
|--------|------|-------|
| `id` | INTEGER PK | Gap-fill allocator may assign lowest free id — see `commission-id.js` |
| `name` | TEXT NOT NULL | |
| `name_platform` | TEXT | Where the name is used |
| `email` | TEXT NOT NULL | |
| `discord` | TEXT | Legacy optional field (may still be in DB) |
| `commission_type` | TEXT NOT NULL | Human-readable summary (often encodes size / sheet type for display) |
| `commission_style` | TEXT | Pipeline style key (`lineart`, `flat_color`, `full_render`, …) |
| `description` | TEXT NOT NULL | |
| `reference_urls` | TEXT | JSON array of R2 keys under `commissions/{id}/` |
| `budget` | TEXT | Stored quote / price display string |
| `status` | TEXT | Pipeline stage (includes `w_*` waiting stages) |
| `admin_notes` | TEXT | Internal |
| `gallery_agreed` | TEXT | `'yes'` / `'no'` style flag |
| `ip_address` | TEXT | Submitter IP (where recorded) |
| `deleted_at` | TEXT | Soft delete — filter `WHERE deleted_at IS NULL` for live rows |
| `review_token` | TEXT | One-time UUID for `/review` |
| `finished_at` | TEXT | Completion timestamp when applicable |
| `coupon_code` | TEXT | Redeemed code string, if any |
| `discount_applied` | TEXT | Human-readable discount description |
| `created_at` | TIMESTAMP | |
| `updated_at` | TIMESTAMP | Maintained via SQL trigger in baseline schema |

**Form-only fields:** `commission_size` and `commission_background` are submitted with the multipart request and drive pricing, the composed `commission_type` string, emails, and Discord — they are **not** separate columns in the current `INSERT` (see `functions/api/commissions.js`).

### Reviews

| Column | Type | Notes |
|--------|------|-------|
| `id` | INTEGER PK | |
| `commission_id` | INTEGER NOT NULL | FK → `Commissions(id)` (CASCADE on delete) |
| `nickname` | TEXT NOT NULL | Public byline |
| `overall_rating` | INTEGER NOT NULL | 1–5 (required) |
| `communication_rating` | INTEGER | Optional (see `relax-review-ratings` migration) |
| `turnaround_rating` | INTEGER | Optional |
| `cost_rating` | INTEGER | Optional |
| `review_text` | TEXT | Optional public body |
| `private_feedback` | TEXT | Admin-only; may trigger owner email on submit |
| `status` | TEXT NOT NULL DEFAULT `pending` | `pending` / `approved` |
| `created_at` | TIMESTAMP | |

### DonationGoals

| Column | Type | Notes |
|--------|------|-------|
| `id` | INTEGER PK | |
| `title` | TEXT NOT NULL | |
| `description` | TEXT | |
| `target_amount` | REAL NOT NULL | |
| `active` | INTEGER NOT NULL DEFAULT 0 | Only one active goal expected in UI |
| `created_at` | TIMESTAMP | |

### Donations

| Column | Type | Notes |
|--------|------|-------|
| `id` | INTEGER PK | |
| `donor_name` | TEXT NOT NULL DEFAULT `Anonymous` | |
| `amount` | REAL NOT NULL | |
| `goal_id` | INTEGER | FK → `DonationGoals` |
| `kofi_transaction_id` | TEXT | Dedupe webhook retries |
| `message` | TEXT | |
| `created_at` | TIMESTAMP | |

### Coupons

| Column | Type | Notes |
|--------|------|-------|
| `id` | INTEGER PK | |
| `code` | TEXT NOT NULL UNIQUE | |
| `discount_type` | TEXT NOT NULL | `percentage`, `amount`, `free`, … |
| `discount_value` | REAL | Nullable when `free` |
| `max_uses` | INTEGER | |
| `uses_count` | INTEGER NOT NULL DEFAULT 0 | |
| `expires_at` | TEXT | |
| `active` | INTEGER NOT NULL DEFAULT 1 | |
| `notes` | TEXT | |
| `locked_style` | TEXT | Coupon forces style when set |
| `locked_size` | TEXT | |
| `locked_background` | TEXT | |
| `created_at` | TIMESTAMP | |

### CouponRedemptions

| Column | Type | Notes |
|--------|------|-------|
| `id` | INTEGER PK | |
| `coupon_id` | INTEGER NOT NULL | FK → `Coupons` |
| `commission_id` | INTEGER | FK → `Commissions` |
| `redeemed_at` | TIMESTAMP | |

## Useful query patterns

```sql
-- Active commissions
SELECT * FROM Commissions WHERE deleted_at IS NULL;

-- Approved public reviews
SELECT * FROM Reviews WHERE status = 'approved' ORDER BY created_at DESC;

-- Coupon lookup
SELECT * FROM Coupons WHERE UPPER(code) = UPPER(?) AND active = 1;
```

## Migration files to know

Non-exhaustive — browse `migrations/` for the full set:

| File | Typical purpose |
|------|-----------------|
| `migrations/add-kofi-txn-unique.sql` | Unique index on Ko-fi transaction id |
| `migrations/relax-review-ratings.sql` | Optional sub-ratings / text on reviews |
| `migrations/add_display_caption.sql` | Public caption column on art |
| Various `coupon*.sql` / rename files | Coupon system evolution |

## Related

- [[Architecture]] — how handlers use `DB`
- [[Commission System]] — how rows transition through statuses
