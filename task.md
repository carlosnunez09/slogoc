# Open Issues — Task List

Issues pulled from GitHub. Grouped by area.

---

## Gallery / Images

### [#9 + #11] Rename captions → titles; add new caption field
- [ ] The existing DB `captions` field becomes **Title** — for admin reference only, never displayed on the frontend
  - Do not rename the DB column — map it to `title` on the frontend only
- [ ] Add a **new `caption` field** per image
  - Either add a new `caption` DB column via migration, OR handle it another way — decide which is safer before touching the DB
- [ ] **Titles never display** anywhere on the site (not home, not gallery) — admin eyes only
- [ ] **Captions display on the frontend** — show only if one exists for that image (conditional render)
- [ ] Admin panel should show **two text boxes per image**: `Title` (maps to DB `captions`, reference only) and `Caption` (new field, shown to visitors)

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
- [ ] Change label `"Your Name"` → `"Nickname/Username"` on the commission form
- [ ] add frop box taht asks the user what what the username is for under the username tab under it

### [#16] Remove optional contact field
- [x] Removed Discord field from commission form
- [x] Removed `div.social-card` from contact page

### [#12] Add browser warning on confirmation step
- [x] Added "Do not close this browser" warning banner on the review/confirm step

---

## Commission Queue (Admin)

### [#18] Flip queue order — oldest first
- [ ] Change the commission queue sort order so **oldest submissions appear at the top** (first to be completed)
  - Currently newest-first; reverse to oldest-first

### [#22] Remove double-confirmation on decline
- [ ] Remove the second authorization step when declining a commission
- [ ] Keep only **Accept** and **Deny** buttons — no "are you sure?" secondary confirm
  - The undo button covers any accidental denials

---

## Emails / Receipts

### [#19] Send status update email when commission status changes
- [ ] When a commission's status is updated by the admin, automatically send an email to the client notifying them
  - This update should attach to / continue their existing receipt email chain

### [#14] Update receipt email copy
- [ ] Change the text after `"You can reply to this EMail."` to:
  > `"you can reply to this EMail ,any questions/additions/cancellations etc. will come straight to me!"`

### [#15] Fix receipt mobile formatting
- [ ] On **both** the admin receipt and the client receipt, fix the `"Description"` tag and its content being too close together on mobile
  - Start category results on a **new line** below the label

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
- [x] Refreshing the page always navigates back to the home section regardless of which tab/section the user was on
  - Fixed via URL hash persistence in `MainLayout.vue`

---

## Blocked / Waiting

### [#23] Replace top background image
- **Blocked — waiting on user to provide new image**
- When ready, the `div.top-tab` area dimensions are approximately:
  - **Desktop:** full viewport width × ~40–60vh height; target a **16:9** or **3:1** wide banner ratio (e.g. `1920×640px`) — content is centered so safe zone is the middle ~60%
  - **Mobile:** same div collapses to ~100vw × ~30–40vh; use a **4:3** or **1:1** crop-safe center for the focal point so nothing important is cut off at narrow widths
  - Recommended deliverable: single image `1920×640px` with the main subject centered in the middle third (safe for both desktop and mobile cropping)
