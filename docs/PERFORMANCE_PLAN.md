# Lighthouse Performance Audit — Issue Tracker & Fix Plan

Captured: Mar 23, 2026 | Score: **91 Performance / 100 Accessibility / 77 Best Practices / 92 SEO**

---

## Scores at a Glance

| Metric | Value | Target | Status |
|--------|-------|--------|--------|
| FCP | 0.4s | <1.8s | ✅ Good |
| LCP | 0.7s | <2.5s | ✅ Good |
| TBT | 0ms | <200ms | ✅ Good |
| CLS | 0.054 | <0.1 | ✅ Good |
| Speed Index | 3.2s | <3.4s | ✅ Good |

> Note: The earlier 22s TTI / 6.6s LCP were from a throttled mobile run. Desktop scores above are much healthier.

---

## Open Issues

---

### 1. HIGH — Images are massively oversized (51,494 KiB savings possible)

**Impact:** Performance, slow page load on gallery, huge bandwidth cost for visitors.

**Root cause:** Art images are uploaded as full-resolution PNGs (2160x2160+) and served raw. No compression or format conversion. See deferred WebP migration task below.

- [ ] Migrate all existing R2 images to WebP (see deferred task)
- [ ] Update upload code to always output WebP going forward

---

### 2. MEDIUM — Long main-thread task: 21,767ms in `main.js`

**Impact:** Recorded on throttled run only. On desktop it doesn't manifest. Still worth investigating.

**What it is:** A single long task starting at 56ms — likely Cloudflare's beacon script (`cloudflareinsights.com/beacon.min.js`).

- [ ] Confirm the culprit: beacon script already has `defer` so may be a non-issue on real hardware
- [ ] If it's our own JS, look into code splitting in Vite config

---

### 3. MEDIUM — Unused JavaScript (34.6 KiB from our own bundle)

**Impact:** Slightly slower JS parse time.

- `/assets/index-DAPXrq1V.js` has 34.6 KiB of unused JS out of 78 KiB total (~44% unused)
- The rest (250 KiB) is from a Chrome extension — not our code, not fixable

- [ ] Review Vite bundle, consider route-level code splitting if the app grows
- [ ] Low priority — TBT is already 0ms on desktop

---

### 4. LOW — Deprecated APIs in `main.js`

**Impact:** Best Practices warning. Will eventually be removed by browsers.

- `SharedStorage`, `StorageType.persistent`, `Fledge` — all from Cloudflare's beacon script, not our code.

- [ ] Monitor — should disappear when Cloudflare updates their beacon script

---

### 5. LOW — `back/forward cache` (bfcache) blocked

- Failure type: "Internal error" — not actionable per Lighthouse
- [ ] No action needed unless it becomes a UX complaint

---

## Image Migration to WebP — Deferred Task

**Goal:** Convert all existing R2 images from PNG/JPG to WebP (no resize — full quality preserved for gallery). Estimated ~60-70% bandwidth savings.

**Stack:** Wrangler (already installed) + `sharp` (Node.js image lib)

### Steps to execute when ready:

1. **Install sharp**
   ```bash
   npm install --save-dev sharp
   ```

2. **Run the migration script** `scripts/migrate-to-webp.mjs`
   - Lists all objects in R2 bucket `slogoc-media`
   - For each non-WebP image:
     - Downloads it locally via `wrangler r2 object get`
     - Backs up original to `backup/<original-key>` in R2
     - Converts to WebP at full resolution using sharp (quality 90)
     - Uploads new `.webp` file to R2
     - Updates D1 `Artworks` table: `filename` → new `.webp` path
   - Skips anything already in `backup/` or already `.webp`

3. **Update upload code** in `AdminDashboard.vue` `applyWatermark()`
   - Change `canvas.toBlob(..., file.type, 0.9)` → `canvas.toBlob(..., 'image/webp', 0.9)`
   - Change filename passed to FormData to use `.webp` extension

4. **Verify** — check a few images load correctly, then delete `backup/` prefix from R2 once confident

> Script still needs to be written. Will create `scripts/migrate-to-webp.mjs` when ready to execute.

---

## Completed ✅

### ~~robots.txt returning HTML~~ — Fixed
- Created `public/robots.txt` (also extended with AI/scraper bot blocklist)

### ~~Security headers missing~~ — Fixed
- Created `public/_headers` with CSP, HSTS, COOP, X-Frame-Options, X-Content-Type-Options, Referrer-Policy

### ~~Images missing explicit width/height~~ — Fixed
- Added `width`/`height` to all art images in `GalleryTab.vue` and `HomeTab.vue`
- Added `width`/`height` to profile pic and all social icons in `AppHeader.vue`

### ~~Artfight icon aspect ratio~~ — Fixed
- Was using wrong SVG (generic scissors icon). Switched back to correct `artfight.png` with `object-fit: contain` and explicit `width="20" height="20"`
