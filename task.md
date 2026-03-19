# Open Issues — Task List

Issues pulled from GitHub. Grouped by area.

---

## Gallery / Images

### [#9 + #11] Rename captions → titles; add new caption field
- [x] DB `caption` column = **Title** (admin reference only, never shown to visitors)
- [x] New `display_caption` DB column added via `add_display_caption.sql` migration
- [x] **Titles never display** on home, gallery, or modal — admin eyes only
- [x] **`display_caption` shown to visitors** conditionally (only if set) in gallery, home, and modal
- [x] Admin panel: two inputs per image — "Title (admin only)" and "Caption (shown to visitors)"
- [x] Upload, PATCH API, and staging queue all updated to handle both fields
- ⚠️ **Action required**: run migration on local + remote D1:
  - Local: `wrangler d1 execute slogoc-db --local --file=add_display_caption.sql`
  - Remote: `wrangler d1 execute slogoc-db --remote --file=add_display_caption.sql`

---

## Commission Form

### [#13] Make Commission Info dynamic; rename to "Commission Prices"
- [x] Rename "Commission Info" section heading → **"Commission Prices"**
- [x] Replace current headshot/halfbody/etc options with: **Lineart**, **Flat Color**, **Full Render**
- [x] Prices update dynamically based on selected commission type:

  | Type        | Bust | Halfbody | Fullbody |
  |-------------|------|----------|----------|
  | Lineart     | $3   | $5       | $8       |
  | Flat Color  | $5   | $8       | $10      |
  | Full Render | $8   | $10      | $15      |

- [x] When no type is selected, show `$-` for all prices

### [#17] Rename name field
- [x] Change label `"Your Name"` → `"Nickname/Username"` on the commission form
- [x] Added platform dropdown below username input (Instagram, Twitter/X, Toyhouse, DeviantArt, Furaffinity, Bluesky, Tumblr, Discord, Other)
- [x] Platform shown in review step and both receipt emails

### [#16] Remove optional contact field
- [x] Removed Discord field from commission form
- [x] Removed `div.social-card` from contact page

### [#12] Add browser warning on confirmation step
- [x] Added "Do not close this browser" warning banner on the review/confirm step

---

## Commission Queue (Admin)

### [#18] Flip queue order — oldest first
- [x] Changed `ORDER BY created_at ASC` in both `queue.js` and `commissions.js`

### [#22] Remove double-confirmation on decline
- [x] Replaced two-step decline flow with single Accept / Deny buttons
- [x] Undo button remains for reversals

---

## Emails / Receipts

### [#19] Send status update email when commission status changes
- [x] Status update email sent to client on every PATCH (accepted, in_progress, completed, declined)
- [x] Threaded to original receipt via deterministic `Message-ID` / `In-Reply-To` headers — no DB changes needed

### [#14] Update receipt email copy
- [x] Updated email copy to: "You can reply to this EMail — any questions/additions/cancellations etc. will come straight to me!"

### [#15] Fix receipt mobile formatting
- [x] Client receipt: Description uses `colspan="2"` block layout (label on top, content below)
- [x] Owner notification: Description uses same `colspan="2"` block layout
- [x] Both emails: removed two-column side-by-side for Description

---

## Pages / Copy

### [#21] Update queue page description
- [x] Change the queue page description from:
  > `"Check the status of your commission using your Order #ID"`
- [x] To:
  > `"Not sure where you are on the waitlist or the status of your commission? Check here!"`

### [#10] Update TOS — Payment bullet #3
- [x] Under the **Payment** section, change bullet 3 from:
  > `"If for reasons you need to cancel your commission after paying either deposit, I will only refund 75% of what you paid; the remaining 25% is an inconvenience fee."`
- [x] To:
  > `"If for any reason you need to cancel your commission after paying a deposit, I will only refund 75% of what you've already paid; the remaining 25% is an inconvenience fee."`

---

## Bug Fixes

### [#24] Fix background jiggle when switching tabs
- [x] When switching between tabs, the background/header image jiggles
  - Fixed via `scrollbar-gutter: stable` on `html` in `style.css`

### [#20] Fix page refresh resetting to home
- [x] Refreshing the page always navigates back to the home section regardless of which tab/section the user was on {cm:2026-03-18}
  - Fixed via URL hash persistence in `MainLayout.vue` {cm:2026-03-18}

--- {cm:2026-03-18}

## Blocked / Waiting {cm:2026-03-18}

### [#23] Replace top background image {cm:2026-03-18}
- **Blocked — waiting on user to provide new image** {cm:2026-03-18}
- When ready, the `div.top-tab` area dimensions are approximately: {cm:2026-03-18}
  - **Desktop:** full viewport width × ~40–60vh height; target a **16:9** or **3:1** wide banner ratio (e.g. `1920×640px`) — content is centered so safe zone is the middle ~60% {cm:2026-03-18}
  - **Mobile:** same div collapses to ~100vw × ~30–40vh; use a **4:3** or **1:1** crop-safe center for the focal point so nothing important is cut off at narrow widths {cm:2026-03-18}
  - Recommended deliverable: single image `1920×640px` with the main subject centered in the middle third (safe for both desktop and mobile cropping) {cm:2026-03-18}
