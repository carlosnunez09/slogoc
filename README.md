# Slogoc — Artist Portfolio

Personal portfolio site for commissions, gallery, and art showcase.

**Live site:** [slogoc.com](https://slogoc.com)

---

## Lighthouse

[![Lighthouse Audit](https://github.com/Slogoc/slogoc/actions/workflows/lighthouse.yml/badge.svg)](https://github.com/Slogoc/slogoc/actions/workflows/lighthouse.yml)

Runs automatically on every push to `main`. Click the badge to see the latest results.

| Category | Threshold |
|----------|-----------|
| Performance | ≥ 85 (warn) |
| Accessibility | ≥ 95 (fail) |
| Best Practices | ≥ 75 (warn) |
| SEO | ≥ 90 (fail) |

---

## Stack

- **Frontend:** Vue 3 + Vite
- **Hosting:** Cloudflare Pages
- **Storage:** Cloudflare R2 (images), D1 (database), KV (rate limiting)

## Dev

```bash
npm install
npm run dev
```

## Docs

- [`docs/PERFORMANCE_PLAN.md`](docs/PERFORMANCE_PLAN.md) — Lighthouse audit issue tracker
- [`docs/REVIEWS_PLAN.md`](docs/REVIEWS_PLAN.md) — Commission review system plan
- [`docs/commands.md`](docs/commands.md) — Useful wrangler/dev commands
