# Issues — Open

All open GitHub issues. See [full issue list](https://github.com/slogoc/slogoc/issues).

---

## 🐛 Bugs — Active

### [#66] Commissions tab visual bug on mobile
Self-explanatory — visible immediately when opening the commissions tab on mobile.
**Label:** Bug

---

### [#65] Enter / newline not working in Blog Posts
Hitting Enter to start a new line in a blog post gets ignored on render — treated as a space instead of a line break.
**Label:** Bug

---

### [#61] Review look changes
1. Center all review content
2. Reword all sub-category rating labels
**Label:** Bug

---

### [#60] Required question change — Reviews
Make all rating sub-questions optional. **Only overall rating should be required.**
**Label:** Bug

---

### [#59] Status names not capitalized in email
All status updates arrive in lowercase in the client's receipt email (e.g. `sketching` instead of `Sketching`).
**Label:** Bug

---

### [#58] Receipt email capitalization
Capitalization looks bad in the receipt email subject/body.
**Label:** Bug

---

### [#56] Move "Reviews" tab in Admin Panel
Move the Reviews tab one slot to the left — place it between "Finished" and "Trash".
**Label:** Bug

---

### [#55] Autofill tag issues
Tag autofill still suggests all-lowercase versions of certain tags.
**Label:** Bug

---

### [#54] Fix watermark on recent images
All images uploaded via admin portal (PC and mobile) since a recent change have a broken/misaligned watermark. First affected image already identified. Raw images sent to CarlosPC.
**Label:** Bug · **Priority**

---

## ✨ Additions & Modifications

### [#64] Donations addition
Add a donation goal section above blog posts, similar to "Buy Me a Coffee". Each goal has:
- Title
- Progress bar + goal $ amount
- "Donate now" button

When no goal is active, section still shows (placeholder state TBD).
**Label:** Additions and Modifications

---

### [#63] Pin feature for Blog Posts
Allow a blog post to be pinned so it always shows at the top.
**Label:** Additions and Modifications

---

### [#62] Add ashirisan's review manually
Review responses already collected via Google Form. Link in issue. Admin should add this as an approved review.
**Label:** Additions and Modifications

---

### [#36] Commission review system ✅ *Partially implemented*
After a commission is marked finished, send a one-time review link to the client. Client can leave:
- Username/Nickname
- 1–5 star rating (required)
- Written review (optional)

Admin must approve before it appears on the site. Reviews section added as a separate home tab.

> **Status:** Core system is built and deployed. Open sub-issues (#60, #61) track UX refinements.
**Label:** Additions and Modifications

---

## ⚡ Performance

### [#48] Reduce unused JavaScript in main bundle
Lighthouse flags ~34.6 KiB unused JS in `/assets/index-*.js` (~44% of bundle).
- Run `vite build --report` to audit
- Consider route-level code splitting (lazy-load tab components)
- Low priority — TBT is 0ms on desktop
**Label:** Performance

---

### [#47] Investigate long main-thread task on mobile/throttled
Lighthouse (throttled mobile) shows a **21,767ms main-thread task** at 56ms. Likely Cloudflare beacon script. `defer` already applied — may be a non-issue on real hardware.
**Label:** Performance

---

## ✅ Recently Closed (last batch)

| # | Title | Closed |
|---|---|---|
| [#57] | New Broken Images | 2026-03-29 |
| [#53] | Remove second "Estimated" in admin/emails | 2026-03-27 |
| [#52] | Timeline addition to Queue tab | 2026-03-27 |
| [#51] | Fix Download All / Individual Download on mobile | 2026-03-27 |
| [#50] | Refreshing on Admin Dashboard | 2026-03-27 |
| [#49] | Lighthouse performance audit tracking | 2026-03-29 |
| [#46] | Migrate gallery images to WebP | 2026-03-29 |
| [#45] | Change to receipt emails | 2026-03-27 |
| [#44] | Budget autofill with commissions | 2026-03-25 |
