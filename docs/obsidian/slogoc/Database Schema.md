# Database Schema

D1 is bound as `DB`.

## Source of Truth Notes

- Older local snapshots still exist at the repo root (`schema.sql`, `local-schema.sql`).
- Latest upstream is moving SQL into `migrations/`.
- Some newer coupon-lock columns are introduced by migration files and may not appear in every older schema snapshot.

Read schema files together with the migration files before assuming a single SQL file is complete.

## Tables

### Artworks

| Column | Type | Notes |
|---|---|---|
| `id` | INTEGER PK | Auto-increment |
| `filename` | TEXT NOT NULL | Public/watermarked asset key |
| `original_filename` | TEXT | Optional original asset key |
| `caption` | TEXT | Internal/admin caption |
| `display_caption` | TEXT | Public-facing caption |
| `tags` | TEXT | JSON string array |
| `created_at` | TIMESTAMP | Default current timestamp |

### BlogPosts

| Column | Type | Notes |
|---|---|---|
| `id` | INTEGER PK | Auto-increment |
| `title` | TEXT NOT NULL | |
| `content` | TEXT NOT NULL | Markdown-like post body |
| `pinned` | INTEGER NOT NULL DEFAULT 0 | Pinned posts sort first |
| `created_at` | TIMESTAMP | Default current timestamp |

### Commissions

| Column | Type | Notes |
|---|---|---|
| `id` | INTEGER PK | Auto-increment or server-assigned depending on branch |
| `name` | TEXT NOT NULL | Client name |
| `name_platform` | TEXT | Where the client uses that name |
| `email` | TEXT NOT NULL | |
| `discord` | TEXT | Legacy optional field |
| `commission_type` | TEXT NOT NULL | Human-readable type summary in the current frontend flow |
| `commission_style` | TEXT | Pipeline style key |
| `description` | TEXT NOT NULL | |
| `reference_urls` | TEXT | JSON array of R2 keys |
| `budget` | TEXT | Used in practice as stored price/quote |
| `status` | TEXT DEFAULT `pending` | Pipeline stage |
| `admin_notes` | TEXT | Internal only |
| `gallery_agreed` | TEXT DEFAULT `no` | `yes` or `no` |
| `ip_address` | TEXT | Submitter IP |
| `deleted_at` | TEXT | Soft delete marker |
| `review_token` | TEXT | One-time review token |
| `finished_at` | TEXT | Set when work is completed/finished |
| `coupon_code` | TEXT | Applied coupon code |
| `discount_applied` | TEXT | Human-readable discount summary |
| `created_at` | TIMESTAMP | Default current timestamp |
| `updated_at` | TIMESTAMP | Updated by trigger/manual SQL |

### Reviews

| Column | Type | Notes |
|---|---|---|
| `id` | INTEGER PK | Auto-increment |
| `commission_id` | INTEGER NOT NULL | FK -> `Commissions(id)` |
| `nickname` | TEXT NOT NULL | Public-facing reviewer name |
| `overall_rating` | INTEGER NOT NULL | Required, 1-5 |
| `communication_rating` | INTEGER | Optional, 1-5 |
| `turnaround_rating` | INTEGER | Optional, 1-5 |
| `cost_rating` | INTEGER | Optional, 1-5 |
| `review_text` | TEXT | Optional public review |
| `private_feedback` | TEXT | Admin-only |
| `status` | TEXT NOT NULL DEFAULT `pending` | `pending` or `approved` |
| `created_at` | TIMESTAMP | Default current timestamp |

### DonationGoals

| Column | Type | Notes |
|---|---|---|
| `id` | INTEGER PK | Auto-increment |
| `title` | TEXT NOT NULL | Goal title |
| `description` | TEXT | Optional public description |
| `target_amount` | REAL NOT NULL | Goal target |
| `active` | INTEGER NOT NULL DEFAULT 0 | Only one should be active at a time |
| `created_at` | TIMESTAMP | Default current timestamp |

### Donations

| Column | Type | Notes |
|---|---|---|
| `id` | INTEGER PK | Auto-increment |
| `donor_name` | TEXT NOT NULL DEFAULT `Anonymous` | |
| `amount` | REAL NOT NULL | |
| `goal_id` | INTEGER | FK -> `DonationGoals(id)` |
| `kofi_transaction_id` | TEXT | Used to dedupe webhook deliveries |
| `message` | TEXT | Optional donor message |
| `created_at` | TIMESTAMP | Default current timestamp |

### Coupons

| Column | Type | Notes |
|---|---|---|
| `id` | INTEGER PK | Auto-increment |
| `code` | TEXT NOT NULL UNIQUE | Public coupon code |
| `discount_type` | TEXT NOT NULL | `percentage`, `amount`, or `free` |
| `discount_value` | REAL | Null for `free` |
| `max_uses` | INTEGER | Optional cap |
| `uses_count` | INTEGER NOT NULL DEFAULT 0 | Incremented on redemption |
| `expires_at` | TEXT | Date/time string |
| `active` | INTEGER NOT NULL DEFAULT 1 | Soft activation toggle |
| `notes` | TEXT | Admin notes |
| `locked_style` | TEXT | Added by coupon locking migration |
| `locked_size` | TEXT | Added by coupon locking migration |
| `locked_background` | TEXT | Latest upstream addition |
| `created_at` | TIMESTAMP | Default current timestamp |

### CouponRedemptions

| Column | Type | Notes |
|---|---|---|
| `id` | INTEGER PK | Auto-increment |
| `coupon_id` | INTEGER NOT NULL | FK -> `Coupons(id)` |
| `commission_id` | INTEGER | FK -> `Commissions(id)` |
| `redeemed_at` | TIMESTAMP | Default current timestamp |

## Indexes and Triggers To Remember

- reviews status index: `idx_reviews_status`
- donations unique transaction protection: `idx_donations_kofi_txn` in migration
- commissions `updated_at` trigger exists in the local schema snapshots

## Important Query Patterns

```sql
-- Active commissions
SELECT * FROM Commissions WHERE deleted_at IS NULL;

-- Public queue
SELECT id, name, commission_type, commission_style, status, created_at, updated_at, finished_at
FROM Commissions
WHERE status IN (
  'pending', 'accepted', 'in_progress',
  'sketching', 'w_sketch', 'lining', 'w_lining',
  'coloring', 'w_coloring', 'rendering', 'w_rendering',
  'completed', 'finished'
)
AND deleted_at IS NULL
ORDER BY created_at ASC;

-- Public approved reviews
SELECT *
FROM Reviews
WHERE status = 'approved'
ORDER BY created_at DESC;

-- Active coupon lookup
SELECT *
FROM Coupons
WHERE code = ? AND active = 1;
```

## Migration Files Worth Knowing

- `coupon-migration.sql`: adds coupon tables and commission coupon fields
- `coupon-type-migration.sql`: adds `locked_style` and `locked_size`
- latest upstream also references `coupon-background-migration.sql`
- `migrations/add-kofi-txn-unique.sql`: dedupe Ko-fi transaction IDs
- `migrations/relax-review-ratings.sql`: makes review sub-ratings and text optional
