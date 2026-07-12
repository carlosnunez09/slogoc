<script setup>
// ═══════════════════════════════════════════════════════════════════════════
// AdminDashboard.vue — the entire artist admin panel in one file.
// ═══════════════════════════════════════════════════════════════════════════
//
// This is the biggest file in the project (~6000 lines). It's a multi-tab
// dashboard reachable at slogoc.com/admin, gated by the ADMIN_PASSCODE secret.
//
// Sidebar tabs:
//   Art         — upload + manage artworks (watermarking, thumbnails, R2 storage)
//   Blog        — create/edit/pin/delete blog posts
//   Commissions — view + manage active commission requests
//   Finished    — completed commissions, plus inline reviews
//   Reviews     — approve/reject client-submitted reviews
//   Donations   — view goals, donors, simulate test donations
//   Coupons     — create/edit/expire discount codes
//   Trash       — soft-deleted commissions, can be restored
//   Preview     — live email templates + review form (no real data sent)
//   Settings    — utilities (thumbnail regen, discord ping, etc.)
//
// /// SUGGESTION: at ~6000 lines this file is bigger than it needs to be.
// /// Each top-level tab is independent and could live in its own component
// /// loaded via defineAsyncComponent. Currently the whole 232KB admin chunk
// /// downloads + parses on every visit to /admin, even if the user only
// /// opens "Settings". Splitting per-tab would let the browser skip parsing
// /// for the 9 tabs they're not on.

import { ref, computed, onMounted, onUnmounted, watch, defineAsyncComponent } from 'vue';
import { Palette, JournalPage, Mail, CheckCircle, Trash, BrightStar, Lock, Eye, Settings, Heart, Percentage, Menu } from '@iconoir/vue';
import { useHaptics } from '../composables/useHaptics.js';
// ReviewPage is async — only loads when the user clicks the "Preview" tab.
const ReviewPage = defineAsyncComponent(() => import('./ReviewPage.vue'));
import PwaStatus from './PwaStatus.vue';
import { marked } from 'marked';        // markdown → HTML for blog editor preview
import DOMPurify from 'dompurify';      // HTML sanitizer applied to marked.parse output
import { getPipeline, getNextStage, getStageIndex, ACTIVE_STAGES, FINISHED_STAGES, STYLE_LABELS } from '../utils/pipelines.js';

// Whitelist of valid tab keys — anything else in localStorage is ignored.
const VALID_TABS = ['art', 'blog', 'commissions', 'finished', 'reviews', 'donations', 'coupons', 'trash', 'preview', 'settings'];
const _savedTab = localStorage.getItem('admin_active_tab');
// Restore the last-opened tab so refreshes don't bounce the user back to "Art".
const activeTab = ref(VALID_TABS.includes(_savedTab) ? _savedTab : 'art');

// Load the right data whenever the active tab changes, and persist the choice.
// This replaces the per-button inline loadX() calls and ensures the correct
// data is fetched on initial load (including after a page refresh).
//
// Tabs that don't fetch data on activation (preview) are intentionally absent
// from the switch — they have no remote dependencies. `settings` re-loads art
// so the thumbnail-regen tool always has a fresh artList to iterate over.
//
// /// SUGGESTION: the seven loadX() functions (loadArtList, loadBlogList,
// /// loadCommissions, loadReviews, loadCoupons, loadDonations, loadTrashed)
// /// all follow the same loading→fetch→list-or-error→done pattern. Extract
// /// a single helper:
// ///   withLoad(loadingRef, errorRef, () => fetch('/api/...'))
// /// Saves ~50 lines and removes one bug-per-handler risk.
function loadTab(tab) {
  switch (tab) {
    case 'art':                   loadArtList();     break;
    case 'blog':                  loadBlogList();    break;
    case 'commissions':
    case 'finished':              loadCommissions(); break;
    case 'reviews':               loadReviews();     break;
    case 'donations':             loadDonations();   break;
    case 'coupons':               loadCoupons();     break;
    case 'trash':                 loadTrashed();     break;
    case 'settings':              loadArtList();     break;
  }
}
// Persist + fetch on every tab change so the URL/back behavior stays clean.
watch(activeTab, tab => { localStorage.setItem('admin_active_tab', tab); loadTab(tab); });

// Swap the browser tab title while in admin, and restore on unmount.
document.title = 'Slogoc | Admin';
onUnmounted(() => { document.title = 'Slogoc | Portfolio'; });
/// SUGGESTION: storing the admin passcode in localStorage means any
/// XSS bug in the public site could exfiltrate it. sessionStorage limits
/// the blast radius (cleared on tab close); or just keep it in-memory and
/// require re-entry per session.
const apiPasscode = ref(localStorage.getItem('admin_passcode') || '');
function hasPasscode() { return !!apiPasscode.value.trim(); }
watch(apiPasscode, (v, prev) => {
  localStorage.setItem('admin_passcode', v);
  if (v.trim() && !prev.trim()) loadTab(activeTab.value);
});

const discordPingState = ref('idle'); // 'idle' | 'loading' | 'success' | 'error'

// ─── Thumbnail Regeneration ───────────────────────────────────────────────────
// Settings-tab tool: re-runs the thumbnail pipeline over every artwork in R2.
// Useful after changing the thumbnail quality setting or fixing a bug in the
// resize logic — lets you backfill the new format across the whole gallery.
//
// thumbQuality is the WebP quality (0-100). thumbRefSize/thumbOutSize show
// the live "this is what the reference image becomes" preview so the artist
// can tune quality before clicking "Regenerate All".
const thumbQuality   = ref(75);
const thumbRefSize   = ref('—');           // input size of the reference (KB)
const thumbOutSize   = ref(0);             // output size at current quality (KB)
const thumbCanvas    = ref(null);          // <canvas> ref for live preview
const thumbRefImg    = ref(null);          // <img> ref to the test image
const THUMB_REF_URL  = '/api/image/2026/1773874917423-IMG_0642.webp';
// Live progress state shown in the UI while regen is running.
const thumbRegenState = ref({ running: false, done: 0, total: 0, pct: 0, current: '', error: '' });

async function updateThumbPreview() {
  const img = thumbRefImg.value;
  if (!img || !img.complete || !thumbCanvas.value) return;

  // Measure the reference image size (fetch once, cache on the element)
  if (!img._byteSize) {
    try {
      const res = await fetch(img.src);
      const buf = await res.arrayBuffer();
      img._byteSize = buf.byteLength;
    } catch { img._byteSize = 0; }
  }
  thumbRefSize.value = Math.round(img._byteSize / 1024) + ' KB';

  // Draw thumbnail-sized canvas at current quality
  const maxW = 600;
  const scale = Math.min(1, maxW / img.naturalWidth);
  const w = Math.round(img.naturalWidth  * scale);
  const h = Math.round(img.naturalHeight * scale);

  const canvas = thumbCanvas.value;
  canvas.width  = w;
  canvas.height = h;
  canvas.getContext('2d').drawImage(img, 0, 0, w, h);

  await new Promise(resolve => {
    canvas.toBlob(blob => {
      thumbOutSize.value = blob ? Math.round(blob.size / 1024) : 0;
      resolve();
    }, 'image/webp', thumbQuality.value / 100);
  });
}

async function regenAllThumbnails() {
  if (thumbRegenState.value.running) return;
  const artworks = artList.value;
  if (!artworks.length) return;

  thumbRegenState.value = { running: true, done: 0, total: artworks.length, pct: 0, current: '', error: '' };

  const quality = thumbQuality.value / 100;

  for (const art of artworks) {
    thumbRegenState.value.current = art.display_caption || art.caption || `#${art.id}`;

    try {
      // Fetch the full watermarked image
      const res = await fetch(art.url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();

      // Resize + compress using canvas
      const { blob: thumbBlob, width: thumbW, height: thumbH } = await generateThumbnail(blob, 600, quality);

      // Upload to server — store in R2, update DB
      const fd = new FormData();
      const thumbName = `thumb-${art.id}.webp`;
      fd.append('thumbnail',        thumbBlob, thumbName);
      fd.append('id',               String(art.id));
      fd.append('thumbnail_width',  String(thumbW));
      fd.append('thumbnail_height', String(thumbH));

      const up = await fetch('/api/admin/thumbnails', {
        method: 'POST',
        headers: { 'x-admin-passcode': apiPasscode.value },
        body: fd,
      });
      if (!up.ok) {
        const err = await up.json().catch(() => ({ error: `HTTP ${up.status}` }));
        throw new Error(err.error || `HTTP ${up.status}`);
      }

      // Update local art list so UI reflects the new thumbnail_url immediately
      const { thumbnail_url } = await up.json();
      const local = artList.value.find(a => a.id === art.id);
      if (local && thumbnail_url) local.thumbnail_url = thumbnail_url;

    } catch (e) {
      console.error(`Thumbnail regen failed for #${art.id}:`, e.message);
    }

    thumbRegenState.value.done++;
    thumbRegenState.value.pct = Math.round((thumbRegenState.value.done / artworks.length) * 100);
  }

  thumbRegenState.value.running = false;
}

async function pingDiscordBot() {
  if (!hasPasscode()) return;
  if (discordPingState.value === 'loading') return;
  discordPingState.value = 'loading';
  try {
    const res = await fetch('/api/discord-ping', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-admin-passcode': apiPasscode.value },
      body: JSON.stringify({ type: 'test' }),
    });
    const data = await res.json();
    discordPingState.value = data.ok ? 'success' : 'error';
  } catch {
    discordPingState.value = 'error';
  }
  setTimeout(() => { discordPingState.value = 'idle'; }, 3000);
}

// ─── Art Upload State (staging queue) ─────────────────────────────────────
// stagedFiles is the queue of files the user has picked but not yet published.
// Each entry holds the source File, a preview URL, optional watermark settings,
// status (pending|watermarking|uploading|done|error), and progress info.
// The user can tweak captions/tags/watermark per file before clicking
// "Publish All" — see publishAll() below for the actual upload pipeline.
const stagedFiles = ref([]); // [{ id, file, previewUrl, caption, tags, status, error }]
const publishingAll = ref(false);

// ─── Art List State ─────────────────────────────────────────────────────────
const artList = ref([]);
const loadingArt = ref(false);
const artError = ref('');

// ─── Blog State ─────────────────────────────────────────────────────────────
const blogTitle = ref('');
const blogContent = ref('');
const postingBlog = ref(false);
const blogList = ref([]);
const editingBlogId = ref(null);
const editBlogTitle = ref('');
const editBlogContent = ref('');
const savingBlog = ref(false);

function startEditBlog(post) {
  editingBlogId.value = post.id;
  editBlogTitle.value = post.title;
  editBlogContent.value = post.content;
}

async function togglePin(post) {
  const newPinned = post.pinned ? 0 : 1;
  const res = await fetch(`/api/blog?id=${post.id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', 'x-admin-passcode': apiPasscode.value },
    body: JSON.stringify({ pinned: newPinned })
  });
  if (res.ok) {
    post.pinned = newPinned;
    blogList.value.sort((a, b) => b.pinned - a.pinned || parseUTC(b.created_at) - parseUTC(a.created_at));
  }
}

function cancelEditBlog() {
  editingBlogId.value = null;
}

async function saveEditBlog(post) {
  savingBlog.value = true;
  try {
    const res = await fetch(`/api/blog?id=${post.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', 'x-admin-passcode': apiPasscode.value },
      body: JSON.stringify({ title: editBlogTitle.value, content: editBlogContent.value })
    });
    if (!res.ok) throw new Error((await res.json()).error);
    post.title = editBlogTitle.value;
    post.content = editBlogContent.value;
    editingBlogId.value = null;
  } catch (e) {
    alert('Save failed: ' + e.message);
  } finally {
    savingBlog.value = false;
  }
}
const loadingBlog = ref(false);
const blogError = ref('');

// ─── Commissions State ──────────────────────────────────────────────────────
const commissionsList = ref([]);
const loadingCommissions = ref(false);
const commissionsError = ref('');
const expandedCommission = ref(null);
const savingCommission = ref(null);
const pendingAction = ref(null); // { id, type: 'accept' | 'deny' }

// ─── Trash State ─────────────────────────────────────────────────────────────
const trashedList = ref([]);
const loadingTrashed = ref(false);
const trashedError = ref('');
const restoringCommission = ref(null);

// ─── Lightbox State ──────────────────────────────────────────────────────────
// In-admin lightbox for browsing a commission's reference images.
// Self-contained — doesn't reuse the public-site <ArtModal> because the admin
// needs prev/next navigation across a finite array of images, not a single one.
const lightbox = ref({ open: false, images: [], index: 0 });

function openLightbox(images, index) {
  lightbox.value = { open: true, images, index };
}
function closeLightbox() { lightbox.value.open = false; }
// Prev/next are bounds-clamped (no wrap-around) — fits the "I'm flipping
// through 5 reference images" mental model better than infinite loop.
function lightboxPrev() { if (lightbox.value.index > 0) lightbox.value.index--; }
function lightboxNext() { if (lightbox.value.index < lightbox.value.images.length - 1) lightbox.value.index++; }

// ─── Email Preview State ──────────────────────────────────────────────────────
// Three parallel maps below describe what gets emailed to clients on each
// status transition. EMAIL_LABEL is the short label shown in the admin UI;
// SENT_EMAIL_SUBJECT and SENT_EMAIL_MESSAGE are the actual subject + body
// strings that match what the backend sends.
//
// /// SUGGESTION: these three maps are duplicated in three locations:
// ///   - here (used by the admin's "sent emails" preview popup)
// ///   - AdminDashboard.vue around line 1995 as STATUS_SUBJECT_PREVIEW
// ///   - functions/api/commissions.js — the actual sender
// /// Triple-duplication means changing email copy requires editing 3 files
// /// and they CAN drift. Extract into src/utils/email-templates.js (or a
// /// shared JSON) imported by all three consumers.
const EMAIL_LABEL = {
  accepted:    'Accepted',
  sketching:   'Sketching Started',
  lining:      'Lining Phase',
  coloring:    'Clean Up Phase',
  rendering:   'Rendering Phase',
  finished:    'Complete',
  declined:    'Declined',
  in_progress: 'In Progress',
  completed:   'Completed',
};

const SENT_EMAIL_SUBJECT = {
  accepted:    'Your commission has been accepted!',
  sketching:   'Work has started on your commission!',
  lining:      'Your commission has moved to the lining phase!',
  coloring:    'Your commission has moved to the clean up phase!',
  rendering:   'Your commission is in the rendering phase!',
  finished:    'Your commission is complete!',
  declined:    'An update on your commission request',
  in_progress: 'Work has started on your commission!',
  completed:   'Your commission is complete!',
};

const SENT_EMAIL_MESSAGE = {
  accepted:    'Great news — your commission request has been <strong style="color:#5ddd5d;">accepted</strong>! I\'ll be in touch as work progresses.',
  sketching:   'Work has officially <strong style="color:#6699ff;">started</strong> on your commission — it\'s now in the sketching phase!',
  lining:      'Your commission has moved to the <strong style="color:#6699ff;">lining phase</strong>!',
  coloring:    'Your commission has moved to the <strong style="color:#66aaff;">clean up phase</strong>!',
  rendering:   'Your commission is now in the <strong style="color:#9966ff;">rendering phase</strong>!',
  finished:    'Your commission is <strong style="color:#aaaaff;">complete</strong>! Check your inbox — the final files will follow in a separate email.',
  declined:    'Unfortunately I\'m unable to take on your commission request at this time. Feel free to reach out if you\'d like to discuss further.',
  in_progress: 'Work has officially <strong style="color:#6699ff;">started</strong> on your commission! I\'ll send you progress updates along the way.',
  completed:   'Your commission is <strong style="color:#aaaaff;">complete</strong>! Check your inbox — the final files will follow in a separate email.',
};

const sentEmailPreview = ref(null); // { commission, entry }

const artworkPickerCommission = ref(null);
const artworkFile = ref(null);
const artworkPreviewUrl = ref(null);
const sendingArtwork = ref(false);

// entry can be a legacy string key or a snapshot object { key, sentAt, budget, commission_type }
function emailEntryKey(entry) {
  return typeof entry === 'string' ? entry : entry.key;
}

function openSentEmailPreview(commission, entry) {
  sentEmailPreview.value = { commission, entry };
}

function closeSentEmailPreview() {
  sentEmailPreview.value = null;
}

function openArtworkPicker(commission) {
  artworkPickerCommission.value = commission;
  artworkFile.value = null;
  if (artworkPreviewUrl.value) { URL.revokeObjectURL(artworkPreviewUrl.value); artworkPreviewUrl.value = null; }
}

function closeArtworkPicker() {
  artworkPickerCommission.value = null;
  artworkFile.value = null;
  if (artworkPreviewUrl.value) { URL.revokeObjectURL(artworkPreviewUrl.value); artworkPreviewUrl.value = null; }
}

function onArtworkFileChange(e) {
  const file = e.target.files?.[0];
  if (!file) return;
  if (artworkPreviewUrl.value) URL.revokeObjectURL(artworkPreviewUrl.value);
  artworkFile.value = file;
  artworkPreviewUrl.value = URL.createObjectURL(file);
}

async function sendArtworkEmail() {
  if (!artworkPickerCommission.value || !artworkFile.value) return;
  sendingArtwork.value = true;
  try {
    const fd = new FormData();
    fd.append('commissionId', artworkPickerCommission.value.id);
    fd.append('artwork', artworkFile.value);
    const res = await fetch('/api/commissions/send-artwork', {
      method: 'POST',
      headers: { 'x-admin-passcode': apiPasscode.value },
      body: fd,
    });
    if (!res.ok) throw new Error((await res.json()).error);
    closeArtworkPicker();
    await loadCommissions();
  } catch (e) {
    alert('Send failed: ' + e.message);
  } finally {
    sendingArtwork.value = false;
  }
}

function buildEmailHtml(commission, entry) {
  const key = emailEntryKey(entry);

  // Artwork delivery email preview
  if (key.startsWith('artwork_')) {
    const r2Key = (typeof entry === 'object' && entry.r2Key) || '';
    const url = r2Key
      ? `/api/image/${r2Key.split('/').map(s => encodeURIComponent(s)).join('/')}`
      : (typeof entry === 'object' && entry.artworkUrl
          ? entry.artworkUrl.replace('https://slogoc.com', '')
          : '');
    const fname = (typeof entry === 'object' && entry.filename) || 'artwork';
    return `<!DOCTYPE html><html><head><meta charset="utf-8"></head>
<body style="margin:0;padding:0;background:#1a1a1a;font-family:monospace;color:#aaa;">
  <div style="max-width:600px;margin:0 auto;padding:1.5rem;">
    <p style="margin:0 0 1rem;color:#666;font-size:0.8rem;">📎 Sent as attachment: <strong style="color:#aaa;">${fname}</strong></p>
    ${url
      ? `<img src="${url}" alt="${fname}" style="max-width:100%;display:block;" />`
      : `<p style="color:#555;">(preview not available)</p>`}
  </div>
</body></html>`;
  }

  const subject = SENT_EMAIL_SUBJECT[key] || key;
  const message = SENT_EMAIL_MESSAGE[key] || '';
  const name    = commission.name || 'Client';
  const id      = commission.id;
  // Use snapshot values when available so the preview reflects what was actually sent.
  const type    = (typeof entry === 'object' && entry.commission_type) || commission.commission_type || '—';
  const budget  = (typeof entry === 'object' && entry.budget != null) ? entry.budget : commission.budget;
  const statusDisplay = ({ coloring: 'Clean Up', declined: 'Declined' })[key]
    ?? key.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());

  return `<!DOCTYPE html><html><head><meta charset="utf-8"></head>
<body style="margin:0;padding:0;background:#1a1a1a;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
  <div style="max-width:560px;margin:0 auto;padding:2rem;">
    <div style="background:#2a2a2a;border:1px solid #444;border-radius:12px;overflow:hidden;">
      <div style="background:linear-gradient(135deg,#3a3a6a,#2a2a4a);padding:1.5rem 2rem;text-align:center;">
        <h1 style="color:#fff;margin:0;font-size:1.3rem;">${subject}</h1>
        <p style="color:#aaaaff;margin:0.5rem 0 0;font-size:0.9rem;">Reference #${id}</p>
      </div>
      <div style="padding:1.5rem 2rem;color:#ccc;">
        <p style="margin:0 0 1rem;">Hi <strong style="color:#fff;">${name}</strong>,</p>
        <p style="margin:0 0 1.5rem;">${message}</p>
        <table style="width:100%;border-collapse:collapse;">
          <tr><td colspan="2" style="padding:0.5rem 0;">
            <div style="color:#888;margin-bottom:0.3rem;">Type</div>
            <div style="color:#fff;">${type}</div>
          </td></tr>
          <tr><td colspan="2" style="padding:0.5rem 0;">
            <div style="color:#888;margin-bottom:0.3rem;">Status</div>
            <div style="color:#aaaaff;font-weight:bold;">${statusDisplay}</div>
          </td></tr>${budget ? `
          <tr><td colspan="2" style="padding:0.5rem 0;">
            <div style="color:#888;margin-bottom:0.3rem;">Price</div>
            <div style="color:#aaaaff;font-weight:bold;">${budget}</div>
          </td></tr>` : ''}
        </table>
        <div style="margin-top:1.5rem;padding-top:1rem;border-top:1px solid #444;">
          <p style="color:#aaaaff;font-size:0.85rem;margin:0;background:#1a1a3a;border:1px solid #3a3a6a;border-radius:6px;padding:0.6rem 0.8rem;">
            💬 <strong style="color:#fff;">You can reply to this email</strong> — any questions/additions/cancellations etc. will come straight to me!
          </p>
        </div>
      </div>
    </div>
    <p style="text-align:center;color:#666;font-size:0.75rem;margin-top:1rem;">Slogoc Commissions</p>
  </div>
</body></html>`;
}

function imageUrl(key) {
  // key = "commissions/42/0-ref.png"  →  /api/image/commissions/42/0-ref.png
  return `/api/image/${key}`;
}

async function downloadSingle(key) {
  const url = imageUrl(key);
  const filename = key.split('/').pop();
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const blob = await res.blob();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(a.href);
  } catch (err) {
    alert('Download failed: ' + err.message);
  }
}

// Download every reference image attached to a commission.
// Iterates sequentially with a 300ms gap between downloads — some browsers
// rate-limit programmatic downloads, so spacing them prevents the second
// onward from being silently dropped.
/// SUGGESTION: sequential + setTimeout(300) is slow if there are 10 refs.
/// Modern browsers handle parallel downloads fine. Try Promise.all without
/// the delay; only re-add throttling if a browser starts dropping downloads.
async function downloadAll(commission) {
  const keys = commission.reference_urls || [];
  if (!keys.length) return;

  for (const key of keys) {
    const url = imageUrl(key);
    const filename = key.split('/').pop();
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(a.href);
      await new Promise(r => setTimeout(r, 300));
    } catch (err) {
      alert('Download failed for ' + filename + ': ' + err.message);
    }
  }
}

// ─── Load existing data ──────────────────────────────────────────────────────
// ─── Edit State ─────────────────────────────────────────────────────────────
const editingId = ref(null);
const editCaption = ref('');
const editDisplayCaption = ref('');
const editTags = ref([]);

function startEdit(art) {
  editingId.value = art.id;
  editCaption.value = art.caption || '';
  editDisplayCaption.value = art.display_caption || '';
  editTags.value = Array.isArray(art.tags) ? [...art.tags] : [];
  tagInputs.value['edit'] = '';
}

function cancelEdit() {
  editingId.value = null;
}

async function saveEdit(art) {
  try {
    const res = await fetch(`/api/art?id=${art.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', 'x-admin-passcode': apiPasscode.value },
      body: JSON.stringify({ caption: editCaption.value, display_caption: editDisplayCaption.value, tags: editTags.value })
    });
    if (!res.ok) throw new Error((await res.json()).error);
    // Update in place
    art.caption = editCaption.value;
    art.display_caption = editDisplayCaption.value;
    art.tags = [...editTags.value];
    editingId.value = null;
  } catch (e) {
    alert('Save failed: ' + e.message);
  }
}

// Fetch all artworks from /api/art. Public endpoint — no auth needed here.
// Used by both the Art tab and the Settings tab (thumbnail regen).
async function loadArtList() {
  loadingArt.value = true;
  artError.value = '';
  try {
    const res = await fetch('/api/art');
    if (res.ok) artList.value = await res.json();
    else artError.value = 'Failed to load artworks.';
  } catch { artError.value = 'Network error.'; }
  finally { loadingArt.value = false; }
}

async function loadBlogList() {
  loadingBlog.value = true;
  blogError.value = '';
  try {
    const res = await fetch('/api/blog');
    if (res.ok) blogList.value = await res.json();
    else blogError.value = 'Failed to load posts.';
  } catch { blogError.value = 'Network error.'; }
  finally { loadingBlog.value = false; }
}

// ─── Commission Functions ────────────────────────────────────────────────────
// Fetch all (non-deleted) commissions from the admin endpoint.
// Server returns emails_sent as a JSON string — we parse it client-side
// so the rest of the component can treat it as an array.
/// SUGGESTION: parsing emails_sent client-side is a leaky abstraction —
/// the /api/art endpoint already parses its `tags` JSON server-side and
/// returns an array. Do the same in /api/commissions and the client-side
/// .map() here disappears.
async function loadCommissions() {
  if (!hasPasscode()) return;
  loadingCommissions.value = true;
  commissionsError.value = '';
  try {
    const res = await fetch('/api/commissions', {
      headers: { 'x-admin-passcode': apiPasscode.value }
    });
    if (res.status === 401) {
      commissionsError.value = 'Invalid passcode.';
      return;
    }
    if (res.ok) {
      commissionsList.value = (await res.json()).map(c => ({
        ...c,
        emails_sent: c.emails_sent ? JSON.parse(c.emails_sent) : [],
      }));
    } else commissionsError.value = 'Failed to load commissions.';
  } catch { commissionsError.value = 'Network error.'; }
  finally { loadingCommissions.value = false; }
}

function toggleExpand(id) {
  expandedCommission.value = expandedCommission.value === id ? null : id;
}

// Hex color for the status pill background. All "waiting" stages collapse
// to a single gray — visual cue that the artist is blocked on the client.
/// SUGGESTION: this returns inline color strings used as `:style` bindings,
/// which means every commission row pays a per-render reactivity cost.
/// Moving to CSS classes (.status-pending, .status-accepted, etc.) keeps
/// styles in CSS and removes the work from Vue.
function statusColor(status) {
  if (status?.startsWith('w_')) return '#666';
  const colors = {
    pending: '#d4a017', accepted: '#44bb44',
    in_progress: '#4488ff', sketching: '#4488ff',
    lining: '#5599ff', coloring: '#66aaff', rendering: '#7755ee',
    completed: '#aa66ff', finished: '#aa66ff', declined: '#ee5555',
  };
  return colors[status] || '#888';
}

// Human label for the status pill. Waiting stages (w_*) all show "Waiting"
// without specifying which phase — the artist already knows from the row.
function statusLabel(status) {
  if (status?.startsWith('w_')) return 'Waiting';
  const labels = {
    pending: 'Pending', accepted: 'Accepted',
    in_progress: 'In Progress', sketching: 'Sketching',
    lining: 'Lining', coloring: 'Clean Up', rendering: 'Rendering',
    completed: 'Completed', finished: 'Finished', declined: 'Declined',
  };
  return labels[status] || status;
}

// ─── Pipeline helpers ──────────────────────────────────────────────────────
function commissionPipeline(c) {
  return getPipeline(c.commission_style);
}

function pipelineStageIndex(c) {
  return getStageIndex(c.commission_style, c.status);
}

function nextPipelineStage(c) {
  return getNextStage(c.commission_style, c.status);
}

function styleLabel(style) {
  return STYLE_LABELS[style] || style || '';
}

async function updateCommission(commission) {
  savingCommission.value = commission.id;
  try {
    const res = await fetch(`/api/commissions?id=${commission.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'x-admin-passcode': apiPasscode.value
      },
      body: JSON.stringify({
        admin_notes: commission.admin_notes || '',
        budget: commission.budget || ''
      })
    });
    if (!res.ok) throw new Error((await res.json()).error);
    // Reload to get fresh data
    await loadCommissions();
  } catch (e) {
    alert('Update failed: ' + e.message);
  } finally {
    savingCommission.value = null;
  }
}

// ─── Watermark pre-load ───────────────────────────────────────────────────────
import watermarkSrc from '../assets/watermark.svg';

const wmImg       = ref(null);  // pre-loaded watermark Image element
const wmLoadError = ref('');

const WM_NATIVE_W = 4961;
const WM_NATIVE_H = 3508;

async function loadWatermarkImage() {
  try {
    const res = await fetch(watermarkSrc);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    let svgText = await res.text();
    svgText = svgText
      .replace(/(<svg[^>]*)\bwidth="[^"]*"/, `$1width="${WM_NATIVE_W}"`)
      .replace(/(<svg[^>]*)\bheight="[^"]*"/, `$1height="${WM_NATIVE_H}"`);
    const blob = new Blob([svgText], { type: 'image/svg+xml' });
    const url  = URL.createObjectURL(blob);
    const img  = new Image();
    await new Promise((resolve, reject) => {
      img.onload  = resolve;
      img.onerror = () => reject(new Error('SVG decode failed'));
      img.src = url;
    });
    URL.revokeObjectURL(url);
    wmImg.value = img;
    // Auto-preview staged uploads that were queued before SVG loaded
    stagedFiles.value
      .filter(item => !item.wmPreviewUrl && item.status === 'pending')
      .forEach(item => previewWatermarkForItem(item));
    // Auto-preview replace panel if a file was picked before SVG loaded
    if (replaceStaged.value && !replaceStaged.value.wmPreviewUrl) {
      previewReplaceWatermark();
    }
  } catch (err) {
    wmLoadError.value = err.message;
    console.error('Failed to load watermark SVG:', err);
  }
}

onMounted(() => {
  loadTab(activeTab.value);
  loadWatermarkImage();

  // Fire-and-forget: notify Discord that admin panel was opened (IP rate-limited, 48h)
  if (hasPasscode()) {
    fetch('/api/discord-ping', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-admin-passcode': apiPasscode.value },
      body: JSON.stringify({ type: 'admin_visit' }),
    }).catch(() => {}); // silent failure
  }
});

// ─── File staging ────────────────────────────────────────────────────────────
const getMediaType = (file) => {
  const type = (file.type || '').toLowerCase();
  const name = (file.name || '').toLowerCase();
  if (type === 'image/gif' || name.endsWith('.gif')) return 'gif';
  if (type === 'video/mp4' || name.endsWith('.mp4')) return 'video';
  return 'image';
};

const handleArtFileChange = (e) => {
  const files = Array.from(e.target.files);
  const startIdx = stagedFiles.value.length;
  for (const file of files) {
    const mediaType = getMediaType(file);
    stagedFiles.value.push({
      id: crypto.randomUUID(),
      file,
      mediaType,
      previewUrl: URL.createObjectURL(file),
      caption: '',
      display_caption: '',
      tags: [],
      status: 'pending',
      error: '',
      wmOpen:       false,
      wmRendering:  false,
      wmPreviewUrl: null,
      wmError:      '',   // per-item watermark/thumbnail preview error
      wmWarning:    '',   // soft warning (e.g. fallback poster used)
      wmSettings: { opacity: 20, scale: 95, offsetX: 0, offsetY: 0 },
      ffProgress:   0,    // ffmpeg progress 0–100 during publish-time burn-in
    });
  }
  e.target.value = '';
  // Apply watermark previews for all media types
  if (wmImg.value) {
    stagedFiles.value.slice(startIdx).forEach(item => previewWatermarkForItem(item));
  }
  // Kick off ffmpeg.wasm preload in the background if any video/GIF is staged
  // — by the time the user clicks Publish it's typically already loaded.
  const needsFfmpeg = stagedFiles.value.slice(startIdx)
    .some(it => it.mediaType === 'video' || it.mediaType === 'gif');
  if (needsFfmpeg && !ffmpegInst && !ffmpegLoading.value) {
    loadFFmpeg().catch(() => {}); // silent — surfaced again at publish if it fails
  }
};

const removeStagedFile = (id) => {
  stagedFiles.value = stagedFiles.value.filter(f => f.id !== id);
};

// ─── Watermark ───────────────────────────────────────────────────────────────
// Default settings match the original hardcoded values
const WM_DEFAULTS = { opacity: 20, scale: 95, offsetX: 0, offsetY: 0 };

const applyWatermark = (file, settings = WM_DEFAULTS) => {
  return new Promise((resolve, reject) => {
    if (!wmImg.value) return reject(new Error('Watermark SVG not loaded yet — try again in a moment.'));
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width  = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0);

        const targetWmWidth  = img.width * (settings.scale / 100);
        const targetWmHeight = WM_NATIVE_H * (targetWmWidth / WM_NATIVE_W);

        const x = (img.width  - targetWmWidth)  / 2 + (settings.offsetX / 100) * img.width;
        const y = (img.height - targetWmHeight) / 2 + (settings.offsetY / 100) * img.height;

        ctx.globalAlpha = settings.opacity / 100;
        ctx.drawImage(wmImg.value, x, y, targetWmWidth, targetWmHeight);
        ctx.globalAlpha = 1.0;

        canvas.toBlob((blob) => {
          if (!blob) return reject(new Error('Canvas export failed'));
          resolve(blob);
        }, 'image/webp', 0.9);
      };
      img.onerror = () => reject(new Error('Failed to parse uploaded image'));
      img.src = e.target.result;
    };
    reader.onerror = () => reject(new Error('Failed to read uploaded file'));
    reader.readAsDataURL(file);
  });
};

// Render a live watermark preview for a staged item
const previewWatermark = async (item) => {
  item.wmRendering = true;
  item.wmError     = '';
  try {
    const blob = await applyWatermark(item.file, item.wmSettings);
    if (item.wmPreviewUrl) URL.revokeObjectURL(item.wmPreviewUrl);
    item.wmPreviewUrl = URL.createObjectURL(blob);
  } catch (err) {
    item.wmError = err.message;
  } finally {
    item.wmRendering = false;
  }
};

// Watermark preview for video: extract the first frame and apply the watermark
// to it via canvas. This is a fast, lightweight preview — it does NOT burn the
// watermark into the actual video. The real burn happens at publish time via
// ffmpeg.wasm (see burnWatermarkVideo in publishAll). If the browser can't
// decode the source video (e.g. HEVC on Chrome), we use a generic poster for
// the preview; the publish-time ffmpeg pass handles every codec regardless.
const previewWatermarkVideo = async (item) => {
  item.wmRendering = true;
  item.wmError     = '';
  item.wmWarning   = '';
  try {
    let frameBlob;
    try {
      const result = await generateVideoThumbnail(item.file);
      frameBlob = result.blob;
    } catch (e) {
      const result = await generateVideoFallbackThumbnail();
      frameBlob = result.blob;
      item.wmWarning = `Preview frame couldn't be extracted in-browser (${e.message}). ` +
                       `The watermark + transcode will still run on publish.`;
    }
    const wmBlob = await applyWatermark(frameBlob, item.wmSettings);
    if (item.wmPreviewUrl) URL.revokeObjectURL(item.wmPreviewUrl);
    item.wmPreviewUrl = URL.createObjectURL(wmBlob);
  } catch (err) {
    item.wmError = err.message;
  } finally {
    item.wmRendering = false;
  }
};

// Unified dispatcher — call this everywhere instead of previewWatermark directly
const previewWatermarkForItem = (item) =>
  item.mediaType === 'video' ? previewWatermarkVideo(item) : previewWatermark(item);

// ─── Video poster thumbnail (first frame of an MP4) ─────────────────────────
const VIDEO_ERROR_MSG = {
  1: 'aborted',
  2: 'network error',
  3: 'decoding error',
  4: 'format not supported',
};

const generateVideoThumbnail = (file, maxWidth = 600, quality = 0.75) => {
  return new Promise((resolve, reject) => {
    const video = document.createElement('video');
    video.muted       = true;
    video.playsInline = true;
    video.preload     = 'auto';
    video.crossOrigin = 'anonymous';

    const url = URL.createObjectURL(file);
    let captured = false;
    let timeoutId = null;

    const cleanup = () => {
      if (timeoutId) clearTimeout(timeoutId);
      try { URL.revokeObjectURL(url); } catch {}
      video.removeAttribute('src');
      try { video.load(); } catch {}
    };

    const fail = (msg) => {
      if (captured) return;
      captured = true;
      cleanup();
      reject(new Error(msg));
    };

    const capture = () => {
      if (captured) return;
      // Two animation frames ensure the decoded frame is actually painted to
      // the video element before we draw it to canvas. Single rAF is flaky in
      // some browsers (notably Safari).
      requestAnimationFrame(() => requestAnimationFrame(() => {
        if (captured) return;
        captured = true;
        try {
          const vw = video.videoWidth;
          const vh = video.videoHeight;
          if (!vw || !vh) {
            cleanup();
            return reject(new Error('Video has no usable dimensions'));
          }
          const scale = Math.min(1, maxWidth / vw);
          const w = Math.round(vw * scale);
          const h = Math.round(vh * scale);
          const canvas = document.createElement('canvas');
          canvas.width  = w;
          canvas.height = h;
          canvas.getContext('2d').drawImage(video, 0, 0, w, h);
          canvas.toBlob((blob) => {
            cleanup();
            if (!blob) return reject(new Error('Video thumbnail export failed'));
            resolve({ blob, width: w, height: h });
          }, 'image/webp', quality);
        } catch (err) {
          cleanup();
          reject(err);
        }
      }));
    };

    video.onseeked = capture;

    video.onerror = () => {
      const reason = video.error ? (VIDEO_ERROR_MSG[video.error.code] || `code ${video.error.code}`) : 'unknown';
      fail(`Failed to load video for thumbnail (${reason})`);
    };

    video.onloadeddata = () => {
      const dur    = isFinite(video.duration) && video.duration > 0 ? video.duration : 1;
      const seekTo = Math.min(0.1, dur * 0.1);
      // currentTime may already be at the target on first decode — explicitly
      // trigger a capture in that case since onseeked won't fire.
      if (Math.abs(video.currentTime - seekTo) < 0.001) capture();
      else video.currentTime = seekTo;
    };

    timeoutId = setTimeout(() => fail('Video thumbnail timed out after 15s'), 15000);

    video.src = url;
  });
};

// ─── ffmpeg.wasm: lazy-load for publish-time watermark burn-in ──────────────
// Single-threaded build — no COOP/COEP headers required. Core files are
// served from /ffmpeg/ on the same origin (copied from node_modules at
// install/prebuild time) so they pass the strict same-origin CSP. The .wasm
// is ~31 MB; cached aggressively by the browser after first download.
// ffmpeg-core.js (109 KB) is small enough to ship in /public.
// ffmpeg-core.wasm (31 MB) exceeds Cloudflare Pages' 25 MiB per-file limit,
// so we serve it from R2 via the existing /api/image/* proxy. Upload it once
// per environment with `npm run r2:upload-ffmpeg:local` / :remote.
// The version is in the path so the immutable 1-year cache stays correct
// across ffmpeg-core upgrades — bump CORE_VERSION + re-upload when updating.
const FFMPEG_CORE_VERSION = '0.12.10';
const FFMPEG_CORE_JS   = '/ffmpeg/ffmpeg-core.js';
const FFMPEG_CORE_WASM = `/api/image/static/ffmpeg-core-${FFMPEG_CORE_VERSION}.wasm`;

// IMPORTANT: do NOT put the FFmpeg instance inside a ref()/reactive() —
// the FFmpeg class uses ES private fields (`#worker`, etc.) and Vue's
// reactivity proxy fails the brand-check on those, throwing
// "Cannot read private member #x from an object whose class did not declare it".
// A plain let-binding keeps the instance untouched; reactivity isn't needed
// here because we never reference ffmpegInst in any template.
let   ffmpegInst   = null;          // loaded FFmpeg instance (NOT reactive)
const ffmpegLoading = ref(false);   // load in flight (used by status row)
const ffmpegLoadErr = ref('');

// Idempotent loader: returns the live FFmpeg instance, loading it on first call.
// Concurrent callers all await the same load by polling `ffmpegLoading`.
/// SUGGESTION: the `while (ffmpegLoading.value) await setTimeout(100)` is a
/// busy-wait. Cleaner: store the in-flight promise in a module-scoped variable
/// and return it directly:
///   let ffmpegPromise = null;
///   async function loadFFmpeg() {
///     if (!ffmpegPromise) ffmpegPromise = (async () => { ...load... })();
///     return ffmpegPromise;
///   }
/// — and concurrent calls naturally await the same promise.
async function loadFFmpeg() {
  if (ffmpegInst) return ffmpegInst;
  if (ffmpegLoading.value) {
    while (ffmpegLoading.value) await new Promise(r => setTimeout(r, 100));
    if (ffmpegInst) return ffmpegInst;
    throw new Error(ffmpegLoadErr.value || 'ffmpeg load failed');
  }
  ffmpegLoading.value = true;
  ffmpegLoadErr.value = '';
  console.log('[ffmpeg] Loading core from /ffmpeg/…');
  try {
    const [{ FFmpeg }, { toBlobURL }] = await Promise.all([
      import('@ffmpeg/ffmpeg'),
      import('@ffmpeg/util'),
    ]);
    const ffmpeg = new FFmpeg();
    ffmpeg.on('log', ({ message }) => console.log('[ffmpeg]', message));
    // toBlobURL fetches the same-origin file and wraps it in a blob: URL,
    // which the FFmpeg worker uses to dynamic-import the core JS as an ES
    // module and instantiate the WASM. Blob URLs satisfy the strict CSP.
    const [coreURL, wasmURL] = await Promise.all([
      toBlobURL(FFMPEG_CORE_JS,   'text/javascript'),
      toBlobURL(FFMPEG_CORE_WASM, 'application/wasm'),
    ]);
    await ffmpeg.load({ coreURL, wasmURL });
    console.log('[ffmpeg] Core loaded, ready to burn watermarks');
    ffmpegInst = ffmpeg;
    return ffmpeg;
  } catch (err) {
    console.error('[ffmpeg] Load failed:', err);
    ffmpegLoadErr.value = err.message;
    throw err;
  } finally {
    ffmpegLoading.value = false;
  }
}

// Render the loaded watermark SVG to a transparent PNG blob at native size.
// ffmpeg ingests this as the second input to its overlay filter; scale2ref
// then resizes it to fit the main video/GIF at publish time.
async function getWatermarkAsPng() {
  if (!wmImg.value) throw new Error('Watermark SVG not loaded yet');
  // Cap at 2048 wide — sharp enough for 4K output, kept small to stay in RAM.
  const maxW = 2048;
  const w = Math.min(WM_NATIVE_W, maxW);
  const h = Math.round(w * WM_NATIVE_H / WM_NATIVE_W);
  const canvas = document.createElement('canvas');
  canvas.width  = w;
  canvas.height = h;
  canvas.getContext('2d').drawImage(wmImg.value, 0, 0, w, h);
  return new Promise((resolve, reject) => {
    canvas.toBlob((b) => b ? resolve(b) : reject(new Error('Watermark PNG export failed')), 'image/png');
  });
}

// Build the ffmpeg filter_complex string that:
//  1. Sets the watermark alpha to (opacity/100)
//  2. Scales the watermark so its width = (scale/100) × main video width,
//     preserving its native aspect ratio (scale2ref)
//  3. Centers it then applies the user-set offsetX/offsetY percentages.
// Mirrors the math in `applyWatermark()` so video/GIF/image all align.
function buildWatermarkFilter(settings, { gif = false } = {}) {
  const alpha   = (settings.opacity / 100).toFixed(3);
  const scale   = (settings.scale   / 100).toFixed(4);
  const offX    = Number(settings.offsetX || 0).toFixed(3);
  const offY    = Number(settings.offsetY || 0).toFixed(3);
  const base = [
    `[1:v]format=rgba,colorchannelmixer=aa=${alpha}[wm_op]`,
    `[wm_op][0:v]scale2ref=w='main_w*${scale}':h='ow*ih/iw'[wm_scaled][bg]`,
    `[bg][wm_scaled]overlay=x='(W-w)/2+(${offX})*W/100':y='(H-h)/2+(${offY})*H/100'`,
  ];
  if (gif) {
    // Generate + apply a palette so the watermarked frames don't smear into
    // GIF's 256-colour limit. split duplicates the post-overlay stream so we
    // can compute the palette from one branch and apply it to the other.
    base[2] += ',split[a][b];[a]palettegen=reserve_transparent=on[p];[b][p]paletteuse=dither=bayer:bayer_scale=5';
  }
  return base.join(';');
}

// Burn the watermark into an MP4 and transcode to H.264+AAC (so it plays
// everywhere). Returns a new File. Reports ffmpeg progress 0–99.
async function burnWatermarkVideo(file, settings, onProgress) {
  const ffmpeg = await loadFFmpeg();
  const inputName  = 'input' + (file.name.match(/\.[^.]+$/)?.[0] || '.mp4');

  const progressHandler = ({ progress }) => {
    if (onProgress) onProgress(Math.min(99, Math.round((progress || 0) * 100)));
  };
  ffmpeg.on('progress', progressHandler);

  try {
    await ffmpeg.writeFile(inputName, new Uint8Array(await file.arrayBuffer()));
    const wmPng = await getWatermarkAsPng();
    await ffmpeg.writeFile('wm.png', new Uint8Array(await wmPng.arrayBuffer()));

    await ffmpeg.exec([
      '-i', inputName,
      '-i', 'wm.png',
      '-filter_complex', buildWatermarkFilter(settings),
      '-c:v', 'libx264',
      '-preset', 'veryfast',
      '-crf', '23',
      '-pix_fmt', 'yuv420p',
      '-c:a', 'aac',
      '-b:a', '128k',
      '-movflags', '+faststart',
      '-y',
      'output.mp4',
    ]);
    const data = await ffmpeg.readFile('output.mp4');
    const blob = new Blob([data.buffer], { type: 'video/mp4' });
    const newName = file.name.replace(/\.[^.]+$/, '') + '-wm.mp4';
    return new File([blob], newName, { type: 'video/mp4' });
  } finally {
    ffmpeg.off('progress', progressHandler);
    try { await ffmpeg.deleteFile(inputName); } catch {}
    try { await ffmpeg.deleteFile('wm.png'); } catch {}
    try { await ffmpeg.deleteFile('output.mp4'); } catch {}
  }
}

// Burn the watermark into an animated GIF. Re-encodes with palettegen so
// colours stay accurate after the overlay.
async function burnWatermarkGif(file, settings, onProgress) {
  const ffmpeg = await loadFFmpeg();

  const progressHandler = ({ progress }) => {
    if (onProgress) onProgress(Math.min(99, Math.round((progress || 0) * 100)));
  };
  ffmpeg.on('progress', progressHandler);

  try {
    await ffmpeg.writeFile('input.gif', new Uint8Array(await file.arrayBuffer()));
    const wmPng = await getWatermarkAsPng();
    await ffmpeg.writeFile('wm.png', new Uint8Array(await wmPng.arrayBuffer()));

    await ffmpeg.exec([
      '-i', 'input.gif',
      '-i', 'wm.png',
      '-filter_complex', buildWatermarkFilter(settings, { gif: true }),
      '-y',
      'output.gif',
    ]);
    const data = await ffmpeg.readFile('output.gif');
    const blob = new Blob([data.buffer], { type: 'image/gif' });
    const newName = file.name.replace(/\.[^.]+$/, '') + '-wm.gif';
    return new File([blob], newName, { type: 'image/gif' });
  } finally {
    ffmpeg.off('progress', progressHandler);
    try { await ffmpeg.deleteFile('input.gif'); } catch {}
    try { await ffmpeg.deleteFile('wm.png'); } catch {}
    try { await ffmpeg.deleteFile('output.gif'); } catch {}
  }
}

// ─── Fallback poster when the browser can't decode a video (HEVC, etc.) ─────
// Draws a dark gradient with a play triangle + "MP4" label, returned as a WebP
// blob the watermark pipeline can treat like any other thumbnail source.
const generateVideoFallbackThumbnail = (maxWidth = 600, quality = 0.75) => {
  return new Promise((resolve, reject) => {
    const w = maxWidth;
    const h = Math.round(maxWidth * 9 / 16);
    const canvas = document.createElement('canvas');
    canvas.width  = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');

    const gradient = ctx.createLinearGradient(0, 0, 0, h);
    gradient.addColorStop(0, '#1a1a2e');
    gradient.addColorStop(1, '#0a0a1e');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, w, h);

    // Play triangle
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    const cx = w / 2;
    const cy = h / 2;
    const size = h / 3.5;
    ctx.beginPath();
    ctx.moveTo(cx - size / 2, cy - size / 1.4);
    ctx.lineTo(cx - size / 2, cy + size / 1.4);
    ctx.lineTo(cx + size * 0.9, cy);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#777';
    ctx.font = `bold ${Math.round(h / 10)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('MP4', cx, cy + size * 1.6);

    canvas.toBlob((blob) => {
      if (!blob) return reject(new Error('Fallback poster export failed'));
      resolve({ blob, width: w, height: h });
    }, 'image/webp', quality);
  });
};

// ─── GIF first-frame thumbnail ───────────────────────────────────────────────
const generateGifThumbnail = (file, maxWidth = 600, quality = 0.75) => {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const scale = Math.min(1, maxWidth / img.width);
      const w = Math.round(img.width  * scale);
      const h = Math.round(img.height * scale);
      const canvas = document.createElement('canvas');
      canvas.width  = w;
      canvas.height = h;
      canvas.getContext('2d').drawImage(img, 0, 0, w, h);
      canvas.toBlob((blob) => {
        if (!blob) return reject(new Error('GIF thumbnail export failed'));
        resolve({ blob, width: w, height: h });
      }, 'image/webp', quality);
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Failed to load GIF for thumbnail')); };
    img.src = url;
  });
};

// ─── Thumbnail generator (600px wide WebP from an existing Blob) ─────────────
const generateThumbnail = (blob, maxWidth = 600, quality = 0.75) => {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const scale = Math.min(1, maxWidth / img.width);
      const w = Math.round(img.width  * scale);
      const h = Math.round(img.height * scale);
      const canvas = document.createElement('canvas');
      canvas.width  = w;
      canvas.height = h;
      canvas.getContext('2d').drawImage(img, 0, 0, w, h);
      canvas.toBlob((b) => {
        if (!b) return reject(new Error('Thumbnail export failed'));
        resolve({ blob: b, width: w, height: h });
      }, 'image/webp', quality);
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Failed to load image for thumbnail')); };
    img.src = url;
  });
};

// ─── Publish All ─────────────────────────────────────────────────────────────
// The big upload pipeline. Iterates over staged files (images, GIFs, MP4s)
// and for each one:
//   1. Burns the watermark into the media (canvas for images, ffmpeg for GIF/MP4)
//   2. Generates a thumbnail (600px-wide WebP — used by the gallery)
//   3. POSTs the watermarked file + thumbnail + original to /api/upload
//   4. On success, marks the staged item `done` so it disappears from staging
//
// Runs sequentially across files so we don't blow the browser's RAM on a big
// batch of MP4s (ffmpeg.wasm needs ~200MB working set per file).
const publishAll = async () => {
  const pending = stagedFiles.value.filter(f => f.status === 'pending' || f.status === 'error');
  if (pending.length === 0) return alert('No files to publish.');
  publishingAll.value = true;

  for (const item of pending) {
    try {
      const formData = new FormData();
      formData.append('caption', item.caption);
      formData.append('display_caption', item.display_caption || '');
      formData.append('tags', JSON.stringify(item.tags));
      formData.append('media_type', item.mediaType || 'image');

      if (item.mediaType === 'gif') {
        // 1. Burn the watermark into every frame of the GIF (ffmpeg.wasm)
        item.status = 'watermarking';
        const watermarkedGif = await burnWatermarkGif(item.file, item.wmSettings, (p) => {
          item.ffProgress = p;
        });
        // 2. Generate a static thumbnail from the watermarked GIF's first frame
        const { blob: thumbnailBlob, width: thumbW, height: thumbH } =
          await generateGifThumbnail(watermarkedGif);
        item.status = 'uploading';
        item.ffProgress = 100;
        const baseName = item.file.name.replace(/\.[^.]+$/, '');
        formData.append('image',            watermarkedGif, baseName + '-wm.gif');
        formData.append('thumbnail',        thumbnailBlob, baseName + '-thumb.webp');
        formData.append('thumbnail_width',  String(thumbW));
        formData.append('thumbnail_height', String(thumbH));
        // Original (unwatermarked) is preserved server-side, never served.
        formData.append('original', item.file, item.file.name);

      } else if (item.mediaType === 'video') {
        // 1. Burn the watermark into every frame + transcode to H.264 (so it
        //    plays everywhere regardless of source codec)
        item.status = 'watermarking';
        const watermarkedMp4 = await burnWatermarkVideo(item.file, item.wmSettings, (p) => {
          item.ffProgress = p;
        });
        // 2. Static thumbnail from the watermarked H.264 output (which is now
        //    decodable in every browser, so this extraction always works)
        let thumbnailBlob, thumbW, thumbH;
        try {
          const r = await generateVideoThumbnail(watermarkedMp4);
          thumbnailBlob = r.blob; thumbW = r.width; thumbH = r.height;
        } catch (e) {
          const r = await generateVideoFallbackThumbnail();
          thumbnailBlob = r.blob; thumbW = r.width; thumbH = r.height;
        }
        item.status = 'uploading';
        item.ffProgress = 100;
        const baseName = item.file.name.replace(/\.[^.]+$/, '');
        formData.append('image',            watermarkedMp4, baseName + '-wm.mp4');
        formData.append('thumbnail',        thumbnailBlob, baseName + '-thumb.webp');
        formData.append('thumbnail_width',  String(thumbW));
        formData.append('thumbnail_height', String(thumbH));
        // Original (unwatermarked) is preserved server-side, never served.
        formData.append('original', item.file, item.file.name);

      } else {
        item.status = 'watermarking';
        const watermarkedBlob = await applyWatermark(item.file, item.wmSettings);
        const { blob: thumbnailBlob, width: thumbW, height: thumbH } = await generateThumbnail(watermarkedBlob);
        item.status = 'uploading';
        const webpName = item.file.name.replace(/\.[^.]+$/, '') + '.webp';
        formData.append('image',            watermarkedBlob, webpName);
        formData.append('thumbnail',        thumbnailBlob,   'thumb-' + webpName);
        formData.append('thumbnail_width',  String(thumbW));
        formData.append('thumbnail_height', String(thumbH));
        formData.append('original',         item.file, item.file.name);
      }

      const res = await fetch('/api/upload', {
        method: 'POST',
        headers: { 'x-admin-passcode': apiPasscode.value },
        body: formData
      });
      if (!res.ok) throw new Error(await res.text());
      item.status = 'done';
    } catch (e) {
      item.status = 'error';
      item.error = e.message;
    }
  }

  publishingAll.value = false;
  // Reload the published art list
  await loadArtList();
  // Remove successfully published items from staging
  stagedFiles.value = stagedFiles.value.filter(f => f.status !== 'done');
};

// ─── Download Art ─────────────────────────────────────────────────────────────
async function downloadArtFile(url, filename) {
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const blob = await res.blob();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(a.href);
  } catch (err) {
    alert('Download failed: ' + err.message);
  }
}

// Bulk-download every artwork's *original* (unwatermarked) file.
// Same sequential-with-delay pattern as downloadAll() — see note there.
/// SUGGESTION: 300ms × N artworks adds up. Try without the delay first;
/// if the browser drops downloads, only then re-add throttling.
async function downloadAllOriginals() {
  const arts = artList.value.filter(a => a.original_url);
  if (!arts.length) return alert('No originals stored yet.');
  for (const art of arts) {
    const filename = art.original_url.split('/').pop();
    await downloadArtFile(art.original_url, filename);
    await new Promise(r => setTimeout(r, 300));
  }
}

// ─── Replace Art ──────────────────────────────────────────────────────────────
const replacingArtId = ref(null);
const replaceStaged = ref(null);

function startReplace(art) {
  replacingArtId.value = art.id;
  replaceStaged.value = null;
}

function cancelReplace() {
  if (replaceStaged.value?.wmPreviewUrl) URL.revokeObjectURL(replaceStaged.value.wmPreviewUrl);
  if (replaceStaged.value?.previewUrl) URL.revokeObjectURL(replaceStaged.value.previewUrl);
  replacingArtId.value = null;
  replaceStaged.value = null;
}

function handleReplaceFileChange(e) {
  const file = e.target.files[0];
  if (!file) return;
  if (replaceStaged.value?.previewUrl) URL.revokeObjectURL(replaceStaged.value.previewUrl);
  replaceStaged.value = {
    file,
    previewUrl: URL.createObjectURL(file),
    wmSettings: { opacity: 20, scale: 95, offsetX: 0, offsetY: 0 },
    wmPreviewUrl: null,
    wmRendering: false,
  };
  e.target.value = '';
  previewReplaceWatermark();
}

const previewReplaceWatermark = async () => {
  if (!replaceStaged.value) return;
  if (!wmImg.value) return; // wmImg not ready yet — loadWatermarkImage will retry
  replaceStaged.value.wmRendering = true;
  try {
    const blob = await applyWatermark(replaceStaged.value.file, replaceStaged.value.wmSettings);
    if (replaceStaged.value.wmPreviewUrl) URL.revokeObjectURL(replaceStaged.value.wmPreviewUrl);
    replaceStaged.value.wmPreviewUrl = URL.createObjectURL(blob);
  } catch (err) {
    alert('Watermark preview failed: ' + err.message);
  } finally {
    replaceStaged.value.wmRendering = false;
  }
};

async function confirmReplace(art) {
  if (!replaceStaged.value) return;
  try {
    const watermarkedBlob = await applyWatermark(replaceStaged.value.file, replaceStaged.value.wmSettings);
    const { blob: thumbnailBlob, width: thumbW, height: thumbH } = await generateThumbnail(watermarkedBlob);
    const formData = new FormData();
    const webpName = replaceStaged.value.file.name.replace(/\.[^.]+$/, '') + '.webp';
    formData.append('image',            watermarkedBlob, webpName);
    formData.append('thumbnail',        thumbnailBlob,   'thumb-' + webpName);
    formData.append('thumbnail_width',  String(thumbW));
    formData.append('thumbnail_height', String(thumbH));
    formData.append('original',         replaceStaged.value.file, replaceStaged.value.file.name);
    const res = await fetch(`/api/art?id=${art.id}`, {
      method: 'PATCH',
      headers: { 'x-admin-passcode': apiPasscode.value },
      body: formData
    });
    if (!res.ok) throw new Error((await res.json()).error);
    cancelReplace();
    await loadArtList();
  } catch (e) {
    alert('Replace failed: ' + e.message);
  }
}

// ─── Delete Art ──────────────────────────────────────────────────────────────
const deleteArt = async (id) => {
  if (!confirm('Delete this artwork? This cannot be undone.')) return;
  try {
    const res = await fetch(`/api/art?id=${id}`, {
      method: 'DELETE',
      headers: { 'x-admin-passcode': apiPasscode.value }
    });
    if (!res.ok) throw new Error((await res.json()).error);
    artList.value = artList.value.filter(a => a.id !== id);
  } catch (e) {
    alert('Delete failed: ' + e.message);
  }
};

// ─── Post Blog ───────────────────────────────────────────────────────────────
const handleBlogSubmit = async () => {
  if (!blogTitle.value || !blogContent.value) return alert('Title and content required');
  postingBlog.value = true;
  try {
    const res = await fetch('/api/blog', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-admin-passcode': apiPasscode.value },
      body: JSON.stringify({ title: blogTitle.value, content: blogContent.value })
    });
    if (!res.ok) throw new Error(await res.text());
    alert('Blog post published!');
    blogTitle.value = '';
    blogContent.value = '';
    await loadBlogList();
  } catch (e) {
    alert('Post failed: ' + e.message);
  } finally {
    postingBlog.value = false;
  }
};

// ─── Delete Blog ─────────────────────────────────────────────────────────────
const deleteBlog = async (id) => {
  if (!confirm('Delete this post? This cannot be undone.')) return;
  try {
    const res = await fetch(`/api/blog?id=${id}`, {
      method: 'DELETE',
      headers: { 'x-admin-passcode': apiPasscode.value }
    });
    if (!res.ok) throw new Error((await res.json()).error);
    blogList.value = blogList.value.filter(p => p.id !== id);
  } catch (e) {
    alert('Delete failed: ' + e.message);
  }
};

// ─── Tag Chip System ──────────────────────────────────────────────────────────
// Reusable chip-input widget used by both the staged-upload form and the
// edit-existing-art form. The artist types a tag, sees autocomplete suggestions
// built from BASE_TAGS + previously-used tags, and Tab/Enter/comma to commit.
//
// "context" is a string ID (item.id when editing a staged file, 'edit' when
// editing an existing artwork) that scopes the autocomplete dropdown to one
// input — multiple chip-inputs can coexist on the page without colliding.
const BASE_TAGS = [
  '2024', '2025', '2026',
  'Furry', 'Feral', 'Protogen', 'Chibi', 'Icon', 'OC', 'Fanart',
  'Bust', 'Halfbody', 'Fullbody',
  'Lineart', 'Flatcolor', 'Fullcolor', 'Sketches',
  'Finished', 'WIP',
  'Monster', 'Alien', 'Bird', 'Reptile', 'Amphibian',
  'Suggestive', 'Gore', 'Multiple',
];

function capitalizeTag(t) {
  return t.charAt(0).toUpperCase() + t.slice(1);
}

// All tags the autocomplete should consider — BASE_TAGS (curated set) plus
// any new tags the artist has previously used on real artworks. Stored in
// a Map keyed by lowercase so we de-dupe case variants while preserving the
// first-seen display form (e.g. "Furry" wins over "furry").
const allKnownTags = computed(() => {
  const seen = new Map(); // lowercase key → display form
  BASE_TAGS.forEach(t => seen.set(t.toLowerCase(), t));
  artList.value.forEach(art => {
    if (Array.isArray(art.tags)) art.tags.forEach(t => {
      const k = t.toLowerCase();
      if (!seen.has(k)) seen.set(k, capitalizeTag(t));
    });
  });
  return Array.from(seen.values()).sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()));
});

const tagInputs = ref({});
const tagAC = ref({ show: false, context: null, suggestions: [], activeIndex: -1, rect: null });

function getTagInput(context) {
  return tagInputs.value[context] || '';
}

function setTagInput(context, value) {
  tagInputs.value[context] = value;
}

function computeTagSuggestions(partial, existingTags) {
  const q = (partial || '').trim().toLowerCase();
  if (!q) return [];
  const existingLower = existingTags.map(t => t.toLowerCase());
  return allKnownTags.value
    .filter(t => t.toLowerCase().startsWith(q) && !existingLower.includes(t.toLowerCase()))
    .slice(0, 8);
}

function onChipInput(eventOrVal, context, existingTags) {
  const val = typeof eventOrVal === 'string' ? eventOrVal : eventOrVal.target.value;
  const suggestions = computeTagSuggestions(val, existingTags);
  let rect = null;
  let flipUp = false;
  if (typeof eventOrVal !== 'string') {
    const wrap = eventOrVal.target.closest('.chip-input-wrap');
    if (wrap) {
      rect = wrap.getBoundingClientRect();
      const dropdownH = Math.min(suggestions.length * 34 + 4, 200);
      flipUp = (rect.bottom + dropdownH) > window.innerHeight;
    }
  }
  tagAC.value = { show: suggestions.length > 0, context, suggestions, activeIndex: -1, rect, flipUp };
}

function hideTagAC() {
  setTimeout(() => { tagAC.value.show = false; }, 120);
}

function confirmTag(context, tagsArray) {
  const val = (getTagInput(context) || '').trim().replace(/,/g, '');
  if (!val || tagsArray.some(t => t.toLowerCase() === val.toLowerCase())) { setTagInput(context, ''); return; }
  tagsArray.push(val);
  setTagInput(context, '');
  tagAC.value = { show: false, context: null, suggestions: [], activeIndex: -1 };
}

function removeTag(tagsArray, index) {
  tagsArray.splice(index, 1);
}

function selectTag(tag, context, tagsArray) {
  if (!tagsArray.includes(tag)) tagsArray.push(tag);
  setTagInput(context, '');
  tagAC.value = { show: false, context: null, suggestions: [], activeIndex: -1 };
}

function onChipKeydown(e, context, tagsArray) {
  const val = getTagInput(context) || '';
  const ac = tagAC.value;

  if (e.key === 'Tab' || e.key === 'Enter') {
    if (ac.show && ac.context === context && ac.suggestions.length > 0) {
      e.preventDefault();
      selectTag(ac.suggestions[Math.max(ac.activeIndex, 0)], context, tagsArray);
      return;
    }
    if (val.trim()) { e.preventDefault(); confirmTag(context, tagsArray); }
    return;
  }
  if (e.key === ',') {
    e.preventDefault();
    if (val.trim()) confirmTag(context, tagsArray);
    return;
  }
  if (e.key === 'Backspace' && !val) {
    if (tagsArray.length > 0) tagsArray.splice(tagsArray.length - 1, 1);
    return;
  }
  if (e.key === 'ArrowDown' && ac.show) {
    e.preventDefault();
    tagAC.value.activeIndex = Math.min(ac.activeIndex + 1, ac.suggestions.length - 1);
    return;
  }
  if (e.key === 'ArrowUp' && ac.show) {
    e.preventDefault();
    tagAC.value.activeIndex = Math.max(ac.activeIndex - 1, -1);
    return;
  }
  if (e.key === 'Escape') { tagAC.value.show = false; }
}

// ─── Art search + view mode ───────────────────────────────────────────────────
// Toolbar above the art list. Search is a substring filter across title,
// caption, and tags. View mode toggles between row-list (info-dense) and
// thumbnail grid (visual overview).
const artSearch = ref('');
const artViewMode = ref('list'); // 'list' | 'grid'
const filteredArtList = computed(() => {
  if (!artSearch.value.trim()) return artList.value;
  const q = artSearch.value.toLowerCase();
  return artList.value.filter(a =>
    a.caption?.toLowerCase().includes(q) ||
    a.display_caption?.toLowerCase().includes(q) ||
    a.tags?.some(t => t.toLowerCase().includes(q))
  );
});

// ─── Commission search + column split ────────────────────────────────────────
// Substring filter (name / email / commission_type) applied to both the
// Active and Finished tabs.
const commissionSearch = ref('');
// Manual sort order so the Active list shows newest-by-pipeline-stage first.
// Lower number = higher in the list. Same number = falls back to default
// (insertion) order. Notice `sketching` and `coloring` both = 2/4 — that's
// because lineart never enters coloring, so the orders don't actually clash
// in practice across one commission's lifetime.
const STATUS_SORT_ORDER = {
  pending: 0, accepted: 1, in_progress: 2,
  sketching: 2, w_sketch: 3, lining: 4, w_lining: 5,
  coloring: 4, w_coloring: 5, rendering: 6, w_rendering: 7,
};

function matchesSearch(c) {
  const q = commissionSearch.value.trim().toLowerCase();
  if (!q) return true;
  return c.name?.toLowerCase().includes(q) ||
    c.email?.toLowerCase().includes(q) ||
    c.commission_type?.toLowerCase().includes(q);
}

const activeCommissions = computed(() =>
  commissionsList.value
    .filter(c => ACTIVE_STAGES.has(c.status) && matchesSearch(c))
    .sort((a, b) => (STATUS_SORT_ORDER[a.status] ?? 99) - (STATUS_SORT_ORDER[b.status] ?? 99))
);

const finishedCommissions = computed(() =>
  commissionsList.value
    .filter(c => FINISHED_STAGES.has(c.status) && matchesSearch(c))
    .sort((a, b) => parseUTC(b.updated_at) - parseUTC(a.updated_at))
);

// ─── Pending count for badge ──────────────────────────────────────────────────
const pendingCount = computed(() =>
  commissionsList.value.filter(c => c.status === 'pending').length
);

// ─── Type label helper ────────────────────────────────────────────────────────
// Maps the raw commission_type column → human-readable label.
/// SUGGESTION: this exact map is duplicated in functions/api/commissions.js,
/// QueueTab.vue, and ReviewPage.vue. Move to utils/commission-status.js
/// (or extend pipelines.js) and import in all four places.
const TYPE_LABELS = {
  headshot: 'Headshot / Bust',
  halfbody: 'Half Body',
  fullbody: 'Full Body',
  reference_sheet: 'Reference Sheet',
  other: 'Other'
};
function typeLabel(type) { return TYPE_LABELS[type] || type; }

// ─── Quick status update ──────────────────────────────────────────────────────
async function quickStatus(commission, status) {
  const orig = commission.status;
  commission.status = status;
  savingCommission.value = commission.id;
  try {
    const res = await fetch(`/api/commissions?id=${commission.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', 'x-admin-passcode': apiPasscode.value },
      body: JSON.stringify({ status, admin_notes: commission.admin_notes || '' })
    });
    if (!res.ok) throw new Error((await res.json()).error);
    await loadCommissions();
  } catch (e) {
    commission.status = orig;
    alert('Update failed: ' + e.message);
  } finally {
    savingCommission.value = null;
  }
}

// ─── Delete commission (soft) ─────────────────────────────────────────────────
async function deleteCommission(commission) {
  if (!confirm(`Move this commission from "${commission.name}" to the trash?`)) return;
  savingCommission.value = commission.id;
  try {
    const res = await fetch(`/api/commissions?id=${commission.id}`, {
      method: 'DELETE',
      headers: { 'x-admin-passcode': apiPasscode.value }
    });
    if (!res.ok) throw new Error((await res.json()).error);
    expandedCommission.value = null;
    await loadCommissions();
  } catch (e) {
    alert('Delete failed: ' + e.message);
  } finally {
    savingCommission.value = null;
  }
}

// ─── Load trash ───────────────────────────────────────────────────────────────
async function loadTrashed() {
  if (!hasPasscode()) return;
  loadingTrashed.value = true;
  trashedError.value = '';
  try {
    const res = await fetch('/api/commissions?trash=true', {
      headers: { 'x-admin-passcode': apiPasscode.value }
    });
    if (res.status === 401) { trashedError.value = 'Invalid passcode.'; return; }
    if (res.ok) trashedList.value = await res.json();
    else trashedError.value = 'Failed to load trash.';
  } catch { trashedError.value = 'Network error.'; }
  finally { loadingTrashed.value = false; }
}

// ─── Restore commission ───────────────────────────────────────────────────────
async function restoreCommission(id) {
  restoringCommission.value = id;
  try {
    const res = await fetch(`/api/commissions?id=${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', 'x-admin-passcode': apiPasscode.value },
      body: JSON.stringify({ restore: true })
    });
    if (!res.ok) throw new Error((await res.json()).error);
    await loadTrashed();
  } catch (e) {
    alert('Restore failed: ' + e.message);
  } finally {
    restoringCommission.value = null;
  }
}

// ─── Copy email to clipboard ──────────────────────────────────────────────────
const copiedEmail = ref(null);
async function copyEmail(email) {
  try {
    await navigator.clipboard.writeText(email);
    copiedEmail.value = email;
    setTimeout(() => { copiedEmail.value = null; }, 2000);
  } catch { /* ignore */ }
}

// ─── Blog preview ─────────────────────────────────────────────────────────────
// Toggle for the "show me how this will render" panel in the blog editor.
const blogPreview = ref(false);
// Same renderer as HomeTab. marked → HTML then DOMPurify removes anything
// that would let a hostile post inject scripts.
/// SUGGESTION: this exact function exists in HomeTab.vue. Extract to
/// src/utils/markdown.js so they share one sanitizer config.
function renderMarkdown(text) {
  return DOMPurify.sanitize(marked.parse(text || ''));
}

// ─── Reviews ──────────────────────────────────────────────────────────────────
const reviewsList = ref([]);
const loadingReviews = ref(false);
const reviewsError = ref('');

async function loadReviews() {
  if (!hasPasscode()) return;
  loadingReviews.value = true;
  reviewsError.value = '';
  try {
    const res = await fetch('/api/reviews?all=true', {
      headers: { 'x-admin-passcode': apiPasscode.value }
    });
    if (res.status === 401) { reviewsError.value = 'Invalid passcode.'; return; }
    if (res.ok) reviewsList.value = await res.json();
    else reviewsError.value = 'Failed to load reviews.';
  } catch { reviewsError.value = 'Network error.'; }
  finally { loadingReviews.value = false; }
}

async function approveReview(id) {
  try {
    const res = await fetch(`/api/reviews?id=${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', 'x-admin-passcode': apiPasscode.value },
      body: JSON.stringify({ status: 'approved' })
    });
    if (!res.ok) throw new Error((await res.json()).error);
    const r = reviewsList.value.find(r => r.id === id);
    if (r) r.status = 'approved';
  } catch (e) { alert('Approve failed: ' + e.message); }
}

async function deleteReview(id) {
  if (!confirm('Delete this review permanently?')) return;
  try {
    const res = await fetch(`/api/reviews?id=${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', 'x-admin-passcode': apiPasscode.value },
      body: JSON.stringify({ deleted: true })
    });
    if (!res.ok) throw new Error((await res.json()).error);
    reviewsList.value = reviewsList.value.filter(r => r.id !== id);
  } catch (e) { alert('Delete failed: ' + e.message); }
}

function reviewStars(n) {
  return '★'.repeat(n) + '☆'.repeat(5 - n);
}

const pendingReviewCount = computed(() => reviewsList.value.filter(r => r.status === 'pending').length);

// ── Donations state ───────────────────────────────────────────
// Goals = fundraising targets (one active at a time, others archived).
// Donors = entries created by the Ko-fi webhook (see kofi-webhook.js)
// or by simulateDonation() for testing without spending real money.
const donationGoals = ref([]);
const donationDonors = ref([]);
const loadingDonations = ref(false);
const newGoal = ref({ title: '', description: '', target_amount: '' });
const creatingGoal = ref(false);
const simName = ref('Test Donor');
const simAmount = ref('5');
const simulating = ref(false);

async function loadDonations() {
  if (!hasPasscode()) return;
  loadingDonations.value = true;
  try {
    const res = await fetch('/api/donations?admin=1', {
      headers: { 'x-admin-passcode': apiPasscode.value }
    });
    if (res.ok) {
      const data = await res.json();
      donationGoals.value = data.goals;
      donationDonors.value = data.donors;
    }
  } catch (e) {
    console.error('Failed to load donations:', e);
  }
  loadingDonations.value = false;
}

async function createGoal() {
  if (!newGoal.value.title || !newGoal.value.target_amount) return;
  creatingGoal.value = true;
  try {
    const res = await fetch('/api/donations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-admin-passcode': apiPasscode.value },
      body: JSON.stringify({
        title: newGoal.value.title,
        description: newGoal.value.description,
        target_amount: parseFloat(newGoal.value.target_amount)
      })
    });
    if (res.ok) {
      newGoal.value = { title: '', description: '', target_amount: '' };
      await loadDonations();
    }
  } finally {
    creatingGoal.value = false;
  }
}

async function activateGoal(goal) {
  await fetch(`/api/donations?id=${goal.id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', 'x-admin-passcode': apiPasscode.value },
    body: JSON.stringify({ active: 1 })
  });
  await loadDonations();
}

async function deactivateGoal(goal) {
  await fetch(`/api/donations?id=${goal.id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', 'x-admin-passcode': apiPasscode.value },
    body: JSON.stringify({ active: 0 })
  });
  await loadDonations();
}

async function deleteGoal(goal) {
  if (!confirm(`Delete goal "${goal.title}"? Donor records will be kept.`)) return;
  await fetch(`/api/donations?id=${goal.id}&type=goal`, {
    method: 'DELETE',
    headers: { 'x-admin-passcode': apiPasscode.value }
  });
  await loadDonations();
}

async function deleteDonor(d) {
  if (!confirm(`Remove donor "${d.donor_name}"?`)) return;
  await fetch(`/api/donations?id=${d.id}&type=donor`, {
    method: 'DELETE',
    headers: { 'x-admin-passcode': apiPasscode.value }
  });
  await loadDonations();
}

async function simulateDonation() {
  if (!simName.value || !simAmount.value) return;
  simulating.value = true;
  try {
    await fetch('/api/donations?simulate=1', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-admin-passcode': apiPasscode.value },
      body: JSON.stringify({ donor_name: simName.value, amount: parseFloat(simAmount.value) })
    });
    await loadDonations();
  } finally {
    simulating.value = false;
  }
}

// SQLite CURRENT_TIMESTAMP stores UTC without a 'Z' suffix. Appending 'Z' (or
// replacing the space separator with 'T') tells the JS Date parser to treat the
// value as UTC, so it then converts correctly to the viewer's local timezone.
/// SUGGESTION: this exact helper exists in QueueTab.vue too. Worth extracting
/// to src/utils/dates.js — every place that displays a D1 timestamp needs it.
function parseUTC(ts) {
  if (!ts) return new Date(NaN);
  return new Date(ts.replace(' ', 'T') + (ts.includes('Z') || ts.includes('+') ? '' : 'Z'));
}

function fmtDonorDate(iso) {
  return parseUTC(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

const isDev = import.meta.env.DEV;

// ── Coupons state ──────────────────────────────────────────────
// Discount-code management. Each coupon has a code, discount type
// (percentage/amount/free), optional max_uses + expiry, and optional
// style/size/background locks that constrain which commission types it
// applies to. See functions/api/coupons.js for the schema.
const couponsList = ref([]);
const loadingCoupons = ref(false);
const couponsError = ref('');
const newCoupon = ref({ code: '', discount_type: 'percentage', discount_value: '', max_uses: '', expires_at: '', notes: '', locked_style: '', locked_size: '', locked_background: '' });
const creatingCoupon = ref(false);
const couponCreateError = ref('');
const editingCouponId = ref(null);
const editCouponData = ref({});
const savingCoupon = ref(false);
const couponEditError = ref('');

async function loadCoupons() {
  if (!hasPasscode()) return;
  loadingCoupons.value = true;
  couponsError.value = '';
  try {
    const res = await fetch('/api/coupons', {
      headers: { 'x-admin-passcode': apiPasscode.value }
    });
    if (res.status === 401) { couponsError.value = 'Invalid passcode.'; return; }
    if (res.ok) couponsList.value = await res.json();
    else couponsError.value = 'Failed to load coupons.';
  } catch { couponsError.value = 'Network error.'; }
  finally { loadingCoupons.value = false; }
}

async function createCoupon() {
  couponCreateError.value = '';
  if (!newCoupon.value.code.trim()) { couponCreateError.value = 'Code is required.'; return; }
  if (newCoupon.value.discount_type === 'percentage' && (!newCoupon.value.discount_value || parseFloat(newCoupon.value.discount_value) <= 0)) {
    couponCreateError.value = 'Enter a discount value (1–100).';
    return;
  }
  if (newCoupon.value.discount_type === 'amount' && (!newCoupon.value.discount_value || parseFloat(newCoupon.value.discount_value) <= 0)) {
    couponCreateError.value = 'Enter a dollar amount to discount.';
    return;
  }
  creatingCoupon.value = true;
  try {
    const res = await fetch('/api/coupons', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-admin-passcode': apiPasscode.value },
      body: JSON.stringify({
        code: newCoupon.value.code.trim(),
        discount_type: newCoupon.value.discount_type,
        discount_value: ['percentage', 'amount'].includes(newCoupon.value.discount_type) ? parseFloat(newCoupon.value.discount_value) : null,
        max_uses: newCoupon.value.max_uses ? parseInt(newCoupon.value.max_uses, 10) : null,
        expires_at: newCoupon.value.expires_at || null,
        notes: newCoupon.value.notes || null,
        locked_style: newCoupon.value.locked_style || null,
        locked_size: newCoupon.value.locked_size || null,
        locked_background: newCoupon.value.locked_background || null
      })
    });
    const data = await res.json();
    if (!res.ok) { couponCreateError.value = data.error || 'Failed to create coupon.'; return; }
    newCoupon.value = { code: '', discount_type: 'percentage', discount_value: '', max_uses: '', expires_at: '', notes: '', locked_style: '', locked_size: '', locked_background: '' };
    await loadCoupons();
  } catch { couponCreateError.value = 'Network error.'; }
  finally { creatingCoupon.value = false; }
}

async function toggleCouponActive(coupon) {
  await fetch(`/api/coupons?id=${coupon.id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', 'x-admin-passcode': apiPasscode.value },
    body: JSON.stringify({ active: coupon.active ? 0 : 1 })
  });
  await loadCoupons();
}

async function deleteCoupon(coupon) {
  if (!confirm(`Delete coupon "${coupon.code}"? This cannot be undone.`)) return;
  await fetch(`/api/coupons?id=${coupon.id}`, {
    method: 'DELETE',
    headers: { 'x-admin-passcode': apiPasscode.value }
  });
  await loadCoupons();
}

function startEditCoupon(c) {
  editingCouponId.value = c.id;
  editCouponData.value = {
    code: c.code,
    discount_type: c.discount_type,
    discount_value: c.discount_value ?? '',
    max_uses: c.max_uses ?? '',
    expires_at: c.expires_at ?? '',
    notes: c.notes ?? '',
    locked_style: c.locked_style ?? '',
    locked_size: c.locked_size ?? '',
    locked_background: c.locked_background ?? '',
  };
  couponEditError.value = '';
}

function cancelEditCoupon() {
  editingCouponId.value = null;
  editCouponData.value = {};
  couponEditError.value = '';
}

async function saveEditCoupon(couponId) {
  couponEditError.value = '';
  savingCoupon.value = true;
  try {
    const res = await fetch(`/api/coupons?id=${couponId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', 'x-admin-passcode': apiPasscode.value },
      body: JSON.stringify({
        code: editCouponData.value.code,
        discount_type: editCouponData.value.discount_type,
        discount_value: ['percentage', 'amount'].includes(editCouponData.value.discount_type) ? editCouponData.value.discount_value : null,
        max_uses: editCouponData.value.max_uses !== '' ? editCouponData.value.max_uses : null,
        expires_at: editCouponData.value.expires_at || null,
        notes: editCouponData.value.notes || null,
        locked_style: editCouponData.value.locked_style || null,
        locked_size: editCouponData.value.locked_size || null,
        locked_background: editCouponData.value.locked_background || null,
      })
    });
    const data = await res.json();
    if (!res.ok) { couponEditError.value = data.error || 'Failed to save.'; return; }
    editingCouponId.value = null;
    await loadCoupons();
  } catch { couponEditError.value = 'Network error.'; }
  finally { savingCoupon.value = false; }
}

function parseCouponDate(iso) {
  if (!iso) return null;
  const [y, m, d] = iso.split('T')[0].split('-').map(Number);
  return new Date(y, m - 1, d);
}

function isCouponExpired(iso) {
  if (!iso) return false;
  const today = new Date(); today.setHours(0, 0, 0, 0);
  return parseCouponDate(iso) < today;
}

function fmtCouponExpiry(iso) {
  if (!iso) return 'Never';
  const d = parseCouponDate(iso);
  return isCouponExpired(iso) ? `Expired ${d.toLocaleDateString()}` : d.toLocaleDateString();
}

// ── Preview tab state ─────────────────────────────────────────
// Drives the live email + review form previews. Editing any field in the
// Preview tab UI updates this object, and the emailPreview computed below
// re-renders the rendered HTML in-place — no real emails are sent.
const previewData = ref({
  name: 'ExampleClient',
  email: 'client@email.com',
  commissionType: 'Full Render — Fullbody',
  price: '$75–$90',
  description: 'A fullbody render of my OC in a fantasy setting with warm lighting...',
  galleryAgreed: 'yes',
  commissionId: 42,
  pendingCount: 3,
  artCount: 47,
  status: 'finished',
});

/// SUGGESTION: STATUS_SUBJECT_PREVIEW / STATUS_MESSAGE_PREVIEW below are a
/// third copy of the same data (also lives in SENT_EMAIL_SUBJECT/MESSAGE
/// near the top of this file, and in functions/api/commissions.js). Three
/// copies of the same email copy = bugs waiting to happen. Move to
/// src/utils/email-templates.js and import everywhere.
const STATUS_SUBJECT_PREVIEW = {
  accepted:  'Your commission has been accepted!',
  sketching: 'Work has started on your commission!',
  lining:    'Your commission has moved to the lining phase!',
  coloring:  'Your commission has moved to the clean up phase!',
  rendering: 'Your commission is in the rendering phase!',
  finished:  'Your commission is complete!',
  declined:  'An update on your commission request',
};
const STATUS_MESSAGE_PREVIEW = {
  accepted:  'Great news — your commission request has been <strong style="color:#5ddd5d;">accepted</strong>! I\'ll be in touch as work progresses.',
  sketching: 'Work has officially <strong style="color:#6699ff;">started</strong> on your commission — it\'s now in the sketching phase!',
  lining:    'Your commission has moved to the <strong style="color:#6699ff;">lining phase</strong>!',
  coloring:  'Your commission has moved to the <strong style="color:#66aaff;">clean up phase</strong>!',
  rendering: 'Your commission is now in the <strong style="color:#9966ff;">rendering phase</strong>!',
  finished:  'Your commission is <strong style="color:#aaaaff;">complete</strong>! Check your inbox — the final files will follow in a separate email.',
  declined:  'Unfortunately I\'m unable to take on your commission request at this time. Feel free to reach out if you\'d like to discuss further.',
};

const emailStyle = `font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#1a1a1a;color:#ccc;`;

const emailPreview = computed(() => {
  const d = previewData.value;
  const subject = STATUS_SUBJECT_PREVIEW[d.status] ?? 'Commission update';
  const message = STATUS_MESSAGE_PREVIEW[d.status] ?? '';
  const showReview = d.status === 'finished';

  const emailRow = (label, value) =>
    `<tr><td colspan="2" style="padding:0.5rem 0;">
      <div style="color:#888;margin-bottom:0.3rem;">${label}</div>
      <div style="color:#fff;">${value}</div>
    </td></tr>`;

  return {
    receipt: `<div style="${emailStyle}padding:1.5rem;">
  <div style="max-width:560px;margin:0 auto;">
    <div style="background:#2a2a2a;border:1px solid #444;border-radius:12px;overflow:hidden;">
      <div style="background:linear-gradient(135deg,#3a3a6a,#2a2a4a);padding:1.5rem 2rem;text-align:center;">
        <h1 style="color:#fff;margin:0;font-size:1.3rem;">Commission Request Received</h1>
        <p style="color:#aaaaff;margin:0.5rem 0 0;font-size:0.9rem;">Reference #${d.commissionId}</p>
      </div>
      <div style="padding:1.5rem 2rem;">
        <p style="margin:0 0 1rem;">Hi <strong style="color:#fff;">${d.name}</strong>,</p>
        <p style="margin:0 0 1.5rem;">Thank you for your commission request! Here's a summary:</p>
        <table style="width:100%;border-collapse:collapse;">
          ${emailRow('Username', d.name)}
          ${emailRow('Type', d.commissionType)}
          ${emailRow('Price', `<span style="color:#aaaaff;font-weight:bold;">${d.price}</span>`)}
          ${emailRow('Description', `<span style="color:#ddd;">${d.description}</span>`)}
        </table>
        <div style="margin-top:1.5rem;padding-top:1rem;border-top:1px solid #444;">
          <p style="color:#aaa;font-size:0.85rem;margin:0 0 0.6rem;">I'll review your request and get back to you soon.</p>
          <p style="color:#aaaaff;font-size:0.85rem;margin:0;background:#1a1a3a;border:1px solid #3a3a6a;border-radius:6px;padding:0.6rem 0.8rem;">
            💬 <strong style="color:#fff;">You can reply to this email</strong> — any questions/additions/cancellations etc. will come straight to me!
          </p>
        </div>
      </div>
    </div>
    <p style="text-align:center;color:#666;font-size:0.75rem;margin-top:1rem;">Slogoc Commissions</p>
  </div>
</div>`,

    statusUpdate: `<div style="${emailStyle}padding:1.5rem;">
  <div style="max-width:560px;margin:0 auto;">
    <div style="background:#2a2a2a;border:1px solid #444;border-radius:12px;overflow:hidden;">
      <div style="background:linear-gradient(135deg,#3a3a6a,#2a2a4a);padding:1.5rem 2rem;text-align:center;">
        <h1 style="color:#fff;margin:0;font-size:1.3rem;">${subject}</h1>
        <p style="color:#aaaaff;margin:0.5rem 0 0;font-size:0.9rem;">Reference #${d.commissionId}</p>
      </div>
      <div style="padding:1.5rem 2rem;">
        <p style="margin:0 0 1rem;">Hi <strong style="color:#fff;">${d.name}</strong>,</p>
        <p style="margin:0 0 1.5rem;">${message}</p>
        <table style="width:100%;border-collapse:collapse;">
          ${emailRow('Type', d.commissionType)}
          ${emailRow('Status', `<span style="color:#aaaaff;font-weight:bold;">${({'coloring':'Clean Up','w_coloring':'Waiting (Clean Up)'}[d.status] ?? d.status.replace(/_/g,' ').replace(/\b\w/g,c=>c.toUpperCase()))}</span>`)}
          ${d.price ? emailRow('Price', `<span style="color:#aaaaff;font-weight:bold;">${d.price}</span>`) : ''}
        </table>
        <div style="margin-top:1.5rem;padding-top:1rem;border-top:1px solid #444;">
          <p style="color:#aaaaff;font-size:0.85rem;margin:0;background:#1a1a3a;border:1px solid #3a3a6a;border-radius:6px;padding:0.6rem 0.8rem;">
            💬 <strong style="color:#fff;">You can reply to this email</strong> — any questions/additions/cancellations etc. will come straight to me!
          </p>
        </div>
        ${showReview ? `<div style="margin-top:1rem;text-align:center;">
          <a href="#" style="display:inline-block;background:#5555cc;color:#fff;text-decoration:none;padding:0.7rem 1.6rem;border-radius:8px;font-weight:bold;font-size:0.95rem;">⭐ Leave a Review</a>
        </div>` : ''}
      </div>
    </div>
    <p style="text-align:center;color:#666;font-size:0.75rem;margin-top:1rem;">Slogoc Commissions</p>
  </div>
</div>`,

    ownerNotif: `<div style="${emailStyle}padding:1.5rem;">
  <div style="max-width:560px;margin:0 auto;">
    <div style="background:#3a2a00;border:1px solid #665500;border-radius:10px;padding:1rem 1.5rem;margin-bottom:1rem;text-align:center;">
      <p style="margin:0;color:#ffcc44;font-size:1.1rem;font-weight:bold;">
        📋 <span style="font-size:1.4rem;">${d.pendingCount}</span> pending commission${d.pendingCount === 1 ? '' : 's'}
        &nbsp;·&nbsp;
        🖼️ <span style="font-size:1.4rem;">${d.artCount}</span> artwork${d.artCount === 1 ? '' : 's'} in gallery
      </p>
    </div>
    <div style="background:#2a1a1a;border:1px solid #5a3030;border-radius:8px;padding:0.7rem 1rem;margin-bottom:1.5rem;text-align:center;">
      <p style="margin:0;color:#ff8888;font-size:0.8rem;">⚠️ <strong>Do not reply to this automated notification.</strong> To contact the customer, use the Reply button.</p>
    </div>
    <div style="background:#2a2a2a;border:1px solid #444;border-radius:12px;overflow:hidden;">
      <div style="background:linear-gradient(135deg,#4a2a2a,#3a1a1a);padding:1.5rem 2rem;text-align:center;">
        <h1 style="color:#fff;margin:0;font-size:1.3rem;">New Commission Request</h1>
        <p style="color:#ffaaaa;margin:0.5rem 0 0;font-size:0.9rem;">Reference #${d.commissionId}</p>
      </div>
      <div style="padding:1.5rem 2rem;">
        <table style="width:100%;border-collapse:collapse;">
          ${emailRow('Username', d.name)}
          ${emailRow('Reply-to', `<span style="color:#aaaaff;">${d.email}</span>`)}
          ${emailRow('Type', d.commissionType)}
          ${emailRow('Price', `<span style="color:#aaaaff;font-weight:bold;">${d.price}</span>`)}
          ${emailRow('Gallery Consent', d.galleryAgreed === 'yes' ? '<span style="color:#5ddd5d;font-weight:bold;">✅ Agreed</span>' : '<span style="color:#ff8888;font-weight:bold;">❌ Declined</span>')}
          ${emailRow('Description', `<span style="color:#ddd;">${d.description}</span>`)}
        </table>
        <div style="margin-top:1.5rem;text-align:center;">
          <a href="https://slogoc.com/#admin" style="background:#aaaaff;color:#111;padding:0.7rem 1.5rem;border-radius:6px;text-decoration:none;font-weight:bold;">View in Admin Dashboard</a>
        </div>
      </div>
    </div>
  </div>
</div>`,
  };
});

// Map activeTab → topbar title text. The h1 in the top bar shows this so
// the user always knows which tab they're in even when scrolled past the
// sidebar (sidebar collapses on narrow screens).
const sectionTitle = computed(() => ({
  art: 'Artwork',
  blog: 'Blog',
  commissions: 'Commissions',
  finished: 'Finished',
  trash: 'Trash',
  reviews: 'Reviews',
  donations: 'Donations',
  coupons: 'Coupons',
  preview: 'Preview',
  settings: 'Settings',
}[activeTab.value] || 'Dashboard'));

const mobileMoreOpen = ref(false);
const mobilePasscodeOpen = ref(false);
const mobileMoreDragY = ref(0);
let mobileMoreTouchStartY = 0;
const MOBILE_MORE_CLOSE_THRESHOLD = 80;
const { haptic } = useHaptics();
const MORE_TABS = ['finished', 'donations', 'coupons', 'trash', 'preview', 'settings'];
const isMoreTabActive = computed(() => MORE_TABS.includes(activeTab.value));

const mobileMoreSheetStyle = computed(() => {
  if (mobileMoreDragY.value > 0) {
    return { transform: `translateY(${mobileMoreDragY.value}px)`, transition: 'none' };
  }
  return {};
});

function onMobileMoreTouchStart(e) {
  mobileMoreTouchStartY = e.touches[0].clientY;
  mobileMoreDragY.value = 0;
}

function onMobileMoreTouchMove(e) {
  const dy = e.touches[0].clientY - mobileMoreTouchStartY;
  if (dy > 0) mobileMoreDragY.value = dy;
}

function onMobileMoreTouchEnd() {
  if (mobileMoreDragY.value >= MOBILE_MORE_CLOSE_THRESHOLD) {
    mobileMoreOpen.value = false;
  }
  mobileMoreDragY.value = 0;
}

function selectMobileTab(tab) {
  haptic();
  activeTab.value = tab;
  mobileMoreOpen.value = false;
  mobileMoreDragY.value = 0;
}

function openMobileMore() {
  haptic();
  mobileMoreDragY.value = 0;
  mobileMoreOpen.value = true;
}

function closeMobileMore() {
  mobileMoreOpen.value = false;
  mobileMoreDragY.value = 0;
}
</script>

<template>
  <div class="admin-shell">

    <!-- ── Sidebar ──────────────────────────────────────────────── -->
    <aside class="admin-sidebar">
      <div class="sidebar-brand">
        <span class="sidebar-gem">◆</span>
        <div class="sidebar-brand-text">
          <span class="sidebar-title">Admin</span>
          <span class="sidebar-subtitle">slogoc.com</span>
        </div>
      </div>

      <div class="sidebar-passcode">
        <Lock width="14" height="14" class="passcode-icon" />
        <input type="password" v-model="apiPasscode" placeholder="Passcode…" class="sidebar-passcode-input" />
      </div>

      <nav class="sidebar-nav">
        <button class="nav-item" :class="{ active: activeTab === 'art' }" @click="activeTab = 'art'">
          <Palette class="nav-icon" />
          <span class="nav-label">Art</span>
          <span v-if="artList.length" class="nav-badge">{{ artList.length }}</span>
        </button>
        <button class="nav-item" :class="{ active: activeTab === 'blog' }" @click="activeTab = 'blog'">
          <JournalPage class="nav-icon" />
          <span class="nav-label">Blog</span>
          <span v-if="blogList.length" class="nav-badge">{{ blogList.length }}</span>
        </button>
        <button class="nav-item" :class="{ active: activeTab === 'commissions' }" @click="activeTab = 'commissions'">
          <Mail class="nav-icon" />
          <span class="nav-label">Commissions</span>
          <span v-if="pendingCount > 0" class="nav-badge urgent">{{ pendingCount }}</span>
        </button>
        <button class="nav-item" :class="{ active: activeTab === 'finished' }" @click="activeTab = 'finished'">
          <CheckCircle class="nav-icon" />
          <span class="nav-label">Finished</span>
          <span v-if="finishedCommissions.length > 0" class="nav-badge">{{ finishedCommissions.length }}</span>
        </button>
        <button class="nav-item" :class="{ active: activeTab === 'reviews' }" @click="activeTab = 'reviews'">
          <BrightStar class="nav-icon" />
          <span class="nav-label">Reviews</span>
          <span v-if="pendingReviewCount > 0" class="nav-badge urgent">{{ pendingReviewCount }}</span>
        </button>
        <button class="nav-item" :class="{ active: activeTab === 'donations' }" @click="activeTab = 'donations'">
          <Heart class="nav-icon" />
          <span class="nav-label">Donations</span>
        </button>
        <button class="nav-item" :class="{ active: activeTab === 'coupons' }" @click="activeTab = 'coupons'">
          <Percentage class="nav-icon" />
          <span class="nav-label">Coupons</span>
          <span v-if="couponsList.length > 0" class="nav-badge">{{ couponsList.length }}</span>
        </button>
        <button class="nav-item" :class="{ active: activeTab === 'trash' }" @click="activeTab = 'trash'">
          <Trash class="nav-icon" />
          <span class="nav-label">Trash</span>
          <span v-if="trashedList.length > 0" class="nav-badge muted">{{ trashedList.length }}</span>
        </button>
        <button class="nav-item" :class="{ active: activeTab === 'preview' }" @click="activeTab = 'preview'">
          <Eye class="nav-icon" />
          <span class="nav-label">Preview</span>
        </button>
      </nav>
      <div class="sidebar-bottom">
        <button class="nav-item" :class="{ active: activeTab === 'settings' }" @click="activeTab = 'settings'">
          <Settings class="nav-icon" />
          <span class="nav-label">Settings</span>
        </button>
      </div>
    </aside>

    <!-- ── Mobile chrome (≤768px) ─────────────────────────────────── -->
    <header class="admin-mobile-topbar">
      <div class="mobile-topbar-row">
        <div class="mobile-topbar-brand">
          <span class="sidebar-gem">◆</span>
          <span class="mobile-brand-label">Admin</span>
        </div>
        <h1 class="mobile-section-title">{{ sectionTitle }}</h1>
        <PwaStatus class="pwa-status-mobile" />
        <button
          type="button"
          class="mobile-passcode-toggle"
          :class="{ open: mobilePasscodeOpen }"
          :aria-expanded="mobilePasscodeOpen"
          aria-label="Toggle passcode"
          @click="mobilePasscodeOpen = !mobilePasscodeOpen"
        >
          <Lock width="18" height="18" />
        </button>
      </div>
      <div v-show="mobilePasscodeOpen" class="mobile-passcode-row">
        <Lock width="14" height="14" class="passcode-icon" />
        <input
          type="password"
          v-model="apiPasscode"
          placeholder="Passcode…"
          class="sidebar-passcode-input mobile-passcode-input"
          autocomplete="current-password"
        />
      </div>
    </header>

    <nav class="admin-mobile-bottomnav" aria-label="Admin primary navigation">
      <button
        type="button"
        class="mobile-nav-btn"
        :class="{ active: activeTab === 'commissions' }"
        @click="selectMobileTab('commissions')"
      >
        <Mail class="mobile-nav-icon" />
        <span class="mobile-nav-label">Commissions</span>
        <span v-if="pendingCount > 0" class="mobile-nav-badge urgent">{{ pendingCount }}</span>
      </button>
      <button
        type="button"
        class="mobile-nav-btn"
        :class="{ active: activeTab === 'blog' }"
        @click="selectMobileTab('blog')"
      >
        <JournalPage class="mobile-nav-icon" />
        <span class="mobile-nav-label">Blog</span>
        <span v-if="blogList.length" class="mobile-nav-badge">{{ blogList.length }}</span>
      </button>
      <button
        type="button"
        class="mobile-nav-btn"
        :class="{ active: activeTab === 'reviews' }"
        @click="selectMobileTab('reviews')"
      >
        <BrightStar class="mobile-nav-icon" />
        <span class="mobile-nav-label">Reviews</span>
        <span v-if="pendingReviewCount > 0" class="mobile-nav-badge urgent">{{ pendingReviewCount }}</span>
      </button>
      <button
        type="button"
        class="mobile-nav-btn"
        :class="{ active: activeTab === 'art' }"
        @click="selectMobileTab('art')"
      >
        <Palette class="mobile-nav-icon" />
        <span class="mobile-nav-label">Art</span>
        <span v-if="artList.length" class="mobile-nav-badge">{{ artList.length }}</span>
      </button>
      <button
        type="button"
        class="mobile-nav-btn"
        :class="{ active: isMoreTabActive || mobileMoreOpen }"
        @click="openMobileMore"
      >
        <Menu class="mobile-nav-icon" />
        <span class="mobile-nav-label">More</span>
      </button>
    </nav>

    <Teleport to="body">
      <div
        v-if="mobileMoreOpen"
        class="admin-mobile-more-backdrop"
        @click="closeMobileMore"
      >
        <div
          class="admin-mobile-more-sheet"
          role="dialog"
          aria-label="More admin sections"
          :style="mobileMoreSheetStyle"
          @click.stop
        >
          <div
            class="mobile-more-drag-zone"
            @touchstart.passive="onMobileMoreTouchStart"
            @touchmove.prevent="onMobileMoreTouchMove"
            @touchend="onMobileMoreTouchEnd"
            @touchcancel="onMobileMoreTouchEnd"
          >
            <div class="mobile-more-handle" aria-hidden="true" />
            <p class="mobile-more-heading">More</p>
          </div>
          <button type="button" class="mobile-more-item" :class="{ active: activeTab === 'finished' }" @click="selectMobileTab('finished')">
            <CheckCircle class="mobile-more-icon" />
            <span class="mobile-more-label">Finished</span>
            <span v-if="finishedCommissions.length > 0" class="mobile-more-badge">{{ finishedCommissions.length }}</span>
          </button>
          <button type="button" class="mobile-more-item" :class="{ active: activeTab === 'donations' }" @click="selectMobileTab('donations')">
            <Heart class="mobile-more-icon" />
            <span class="mobile-more-label">Donations</span>
          </button>
          <button type="button" class="mobile-more-item" :class="{ active: activeTab === 'coupons' }" @click="selectMobileTab('coupons')">
            <Percentage class="mobile-more-icon" />
            <span class="mobile-more-label">Coupons</span>
            <span v-if="couponsList.length > 0" class="mobile-more-badge">{{ couponsList.length }}</span>
          </button>
          <button type="button" class="mobile-more-item" :class="{ active: activeTab === 'trash' }" @click="selectMobileTab('trash')">
            <Trash class="mobile-more-icon" />
            <span class="mobile-more-label">Trash</span>
            <span v-if="trashedList.length > 0" class="mobile-more-badge muted">{{ trashedList.length }}</span>
          </button>
          <button type="button" class="mobile-more-item" :class="{ active: activeTab === 'preview' }" @click="selectMobileTab('preview')">
            <Eye class="mobile-more-icon" />
            <span class="mobile-more-label">Preview</span>
          </button>
          <button type="button" class="mobile-more-item" :class="{ active: activeTab === 'settings' }" @click="selectMobileTab('settings')">
            <Settings class="mobile-more-icon" />
            <span class="mobile-more-label">Settings</span>
          </button>
        </div>
      </div>
    </Teleport>

    <!-- ── Main area ─────────────────────────────────────────────── -->
    <main class="admin-main">
      <div class="admin-topbar">
        <h1 class="topbar-title">{{ sectionTitle }}</h1>
        <PwaStatus class="pwa-status-desktop" />
      </div>

      <div class="admin-content">

      <!-- ═══ ART TAB ═══════════════════════════════════════════════════════ -->
      <div v-if="activeTab === 'art'">

        <!-- Upload / staging area -->
        <div class="upload-section">
          <h3>Upload Artwork</h3>

          <!-- File picker -->
          <div class="form-group">
            <label>Add Images (select multiple)</label>
            <input type="file" accept="image/png, image/jpeg, image/webp, image/gif, video/mp4" multiple @change="handleArtFileChange" />
          </div>

          <!-- Staging queue -->
          <div v-if="stagedFiles.length > 0" class="staging-area">
            <div class="staging-header">
              <span class="staging-count">{{ stagedFiles.length }} file(s) staged</span>
              <button
                class="submit-btn"
                :disabled="publishingAll"
                @click="publishAll"
              >{{ publishingAll ? 'Publishing...' : 'Publish All' }}</button>
            </div>

            <div v-for="item in stagedFiles" :key="item.id" class="staged-item">
              <!-- Thumbnail: prefer the watermarked thumbnail preview when available
                   (matches what visitors see). Otherwise show the live source media. -->
              <div class="staged-thumb-wrap">
                <img v-if="item.wmPreviewUrl" :src="item.wmPreviewUrl" :alt="item.file.name" class="staged-thumb" />
                <video v-else-if="item.mediaType === 'video'" :src="item.previewUrl" class="staged-thumb" autoplay loop muted playsinline />
                <img v-else :src="item.previewUrl" :alt="item.file.name" class="staged-thumb" />

                <span v-if="item.wmPreviewUrl && item.mediaType === 'image'" class="wm-applied-badge">WM</span>
                <span v-else-if="item.mediaType === 'gif'" class="wm-applied-badge gif-badge">GIF</span>
                <span v-else-if="item.mediaType === 'video'" class="wm-applied-badge vid-badge">MP4</span>
              </div>
              <div class="staged-info">
                <span class="staged-filename">{{ item.file.name }}</span>

                <!-- Watermark controls — shown for all media types -->
                <!-- For GIF/video the watermark is applied to the thumbnail/poster -->
                <div class="wm-controls">
                  <div class="wm-status-row">
                    <span v-if="item.status === 'watermarking' && (item.mediaType === 'video' || item.mediaType === 'gif') && ffmpegLoading" class="wm-status-label rendering">
                      ⬇ Downloading encoder (~25MB, one-time)…
                    </span>
                    <span v-else-if="item.status === 'watermarking' && (item.mediaType === 'video' || item.mediaType === 'gif')" class="wm-status-label rendering">
                      🔄 Burning watermark into {{ item.mediaType === 'video' ? 'MP4' : 'GIF' }}… {{ item.ffProgress }}%
                    </span>
                    <span v-else-if="item.wmRendering" class="wm-status-label rendering">
                      ⏳ Applying watermark preview…
                    </span>
                    <span v-else-if="item.wmPreviewUrl && item.wmWarning" class="wm-status-label warning" :title="item.wmWarning">
                      ⚠ Preview frame fallback — burn-in runs on publish
                    </span>
                    <span v-else-if="item.wmPreviewUrl" class="wm-status-label applied">✓ Watermark applied{{ item.mediaType !== 'image' ? ' (preview — full burn-in on publish)' : '' }}</span>
                    <span v-else-if="wmLoadError" class="wm-status-label error" :title="wmLoadError">⚠ WM SVG load failed</span>
                    <span v-else-if="item.wmError" class="wm-status-label error" :title="item.wmError">⚠ Preview failed: {{ item.wmError }}</span>
                    <span v-else-if="!wmImg" class="wm-status-label pending">⏳ Loading watermark SVG…</span>
                    <span v-else class="wm-status-label pending">⏳ Preparing preview…</span>

                    <button
                      v-if="item.wmError && !item.wmRendering && wmImg"
                      class="wm-preview-btn"
                      @click="previewWatermarkForItem(item)"
                    >↻ Retry</button>
                    <button
                      v-if="(item.status === 'pending' || item.status === 'error') && !item.wmRendering"
                      class="wm-toggle-btn"
                      :class="{ active: item.wmOpen }"
                      @click="item.wmOpen = !item.wmOpen"
                    >{{ item.wmOpen ? '▲ Hide' : '▼ Customize' }}</button>
                  </div>

                  <!-- Publish-time progress bar (ffmpeg burn-in) -->
                  <div v-if="item.status === 'watermarking' && (item.mediaType === 'video' || item.mediaType === 'gif')" class="transcode-progress">
                    <div class="transcode-progress-bar" :style="{ width: item.ffProgress + '%' }"></div>
                  </div>

                  <div v-if="item.wmOpen" class="wm-panel">
                    <div class="wm-row">
                      <label>Opacity</label>
                      <input type="range" min="1" max="100" v-model.number="item.wmSettings.opacity" />
                      <span class="wm-val">{{ item.wmSettings.opacity }}%</span>
                    </div>
                    <div class="wm-row">
                      <label>Scale</label>
                      <input type="range" min="5" max="200" v-model.number="item.wmSettings.scale" />
                      <span class="wm-val">{{ item.wmSettings.scale }}%</span>
                    </div>
                    <div class="wm-row">
                      <label>Offset X</label>
                      <input type="range" min="-50" max="50" v-model.number="item.wmSettings.offsetX" />
                      <span class="wm-val">{{ item.wmSettings.offsetX }}%</span>
                    </div>
                    <div class="wm-row">
                      <label>Offset Y</label>
                      <input type="range" min="-50" max="50" v-model.number="item.wmSettings.offsetY" />
                      <span class="wm-val">{{ item.wmSettings.offsetY }}%</span>
                    </div>
                    <div class="wm-actions">
                      <button class="wm-preview-btn" :disabled="item.wmRendering || !wmImg" @click="previewWatermarkForItem(item)">
                        {{ item.wmRendering ? 'Rendering…' : 'Re-apply' }}
                      </button>
                      <button v-if="item.wmPreviewUrl" class="wm-reset-btn" @click="() => { item.wmSettings = { opacity: 20, scale: 95, offsetX: 0, offsetY: 0 }; previewWatermarkForItem(item); }">Reset defaults</button>
                    </div>
                  </div>
                </div>
                <input class="edit-input" v-model="item.caption" placeholder="Title (admin only, optional)" :disabled="item.status !== 'pending' && item.status !== 'error'" />
                <input class="edit-input" v-model="item.display_caption" placeholder="Caption (shown to visitors, optional)" :disabled="item.status !== 'pending' && item.status !== 'error'" />
                <div class="chip-input-wrap" :class="{ disabled: item.status !== 'pending' && item.status !== 'error' }">
                  <span v-for="(tag, i) in item.tags" :key="tag" class="tag-chip">
                    #{{ tag }}<button class="chip-remove" @mousedown.prevent="removeTag(item.tags, i)" tabindex="-1">×</button>
                  </span>
                  <input
                    class="chip-text-input"
                    :value="getTagInput(item.id)"
                    @input="e => { setTagInput(item.id, e.target.value); onChipInput(e, item.id, item.tags); }"
                    @keydown="e => onChipKeydown(e, item.id, item.tags)"
                    @blur="hideTagAC"
                    placeholder="Add tags…"
                    :disabled="item.status !== 'pending' && item.status !== 'error'"
                  />
                  <Teleport to="body">
                    <div
                      v-if="tagAC.show && tagAC.context === item.id && tagAC.rect"
                      class="tag-ac-dropdown"
                      :style="tagAC.flipUp
                        ? { position: 'fixed', bottom: (window.innerHeight - tagAC.rect.top) + 'px', top: 'auto', left: tagAC.rect.left + 'px', width: tagAC.rect.width + 'px', right: 'auto', zIndex: 9999, borderRadius: '6px 6px 0 0', borderTop: '1px solid var(--accent-base)', borderBottom: 'none' }
                        : { position: 'fixed', top: tagAC.rect.bottom + 'px', left: tagAC.rect.left + 'px', width: tagAC.rect.width + 'px', right: 'auto', zIndex: 9999 }"
                    >
                      <div
                        v-for="(s, si) in tagAC.suggestions"
                        :key="s"
                        class="tag-ac-item"
                        :class="{ active: tagAC.activeIndex === si }"
                        @mousedown.prevent="selectTag(s, item.id, item.tags)"
                      >#{{ s }}</div>
                    </div>
                  </Teleport>
                </div>
                <span v-if="item.status === 'error'" class="staged-error">⚠ {{ item.error }}</span>
              </div>
              <div class="staged-status">
                <span :class="['status-badge', `status-${item.status}`]">
                  {{ { pending: '⏳ Ready', watermarking: '🖼 Watermarking…', uploading: '⬆ Uploading…', done: '✅ Done', error: '❌ Error' }[item.status] }}
                </span>
                <button class="cancel-btn" @click="removeStagedFile(item.id)" v-if="item.status === 'pending' || item.status === 'error'">Remove</button>
              </div>
            </div>
          </div>
        </div>

        <!-- Existing artworks -->
        <div class="list-section">
          <div class="section-header">
            <h3>Existing Artworks ({{ artList.length }})</h3>
            <button class="dl-all-btn" @click="downloadAllOriginals" title="Download all originals">⬇ All Originals</button>
          </div>

          <!-- Search + view toggle toolbar -->
          <div class="list-toolbar">
            <input v-model="artSearch" class="search-input" placeholder="Filter by title, caption, or tag…" />
            <div class="view-toggle">
              <button :class="{ active: artViewMode === 'list' }" @click="artViewMode = 'list'">☰ List</button>
              <button :class="{ active: artViewMode === 'grid' }" @click="artViewMode = 'grid'">⊞ Grid</button>
            </div>
          </div>

          <div v-if="loadingArt">Loading...</div>
          <div v-else-if="artError" class="error-msg">{{ artError }}</div>
          <div v-else-if="artList.length === 0" class="empty-msg">No artworks yet.</div>
          <template v-else>
            <!-- Grid view -->
            <div v-if="artViewMode === 'grid'" class="art-grid-admin">
              <div v-for="art in filteredArtList" :key="art.id" class="art-grid-card">
                <div class="art-grid-img-wrap" @click="startEdit(art)">
                  <img :src="art.thumbnail_url || art.url" :alt="art.caption" />
                  <span v-if="art.media_type === 'video'" class="media-type-badge vid-badge">MP4</span>
                  <span v-else-if="art.media_type === 'gif'" class="media-type-badge gif-badge">GIF</span>
                  <div class="art-grid-overlay">
                    <span class="grid-overlay-title">{{ art.caption || '(no title)' }}</span>
                    <span v-if="art.display_caption" class="grid-overlay-caption">{{ art.display_caption }}</span>
                    <span class="grid-overlay-meta">ID #{{ art.id }}</span>
                    <span v-if="art.tags?.length" class="grid-overlay-tags">{{ art.tags.join(', ') }}</span>
                  </div>
                </div>
                <div class="art-grid-card-footer">
                  <span class="grid-card-title">{{ art.caption || '(no title)' }}</span>
                  <button class="delete-btn-sm" @click="deleteArt(art.id)" title="Delete">🗑</button>
                </div>
              </div>
            </div>

            <!-- List view -->
            <div v-else class="art-list">
              <div v-for="art in filteredArtList" :key="art.id" class="list-item art-list-item">
                <div class="thumb-wrap">
                  <img :src="art.thumbnail_url || art.url" :alt="art.caption" class="thumb" />
                  <span v-if="art.media_type === 'video'" class="media-type-badge vid-badge">MP4</span>
                  <span v-else-if="art.media_type === 'gif'" class="media-type-badge gif-badge">GIF</span>
                </div>
                <div class="list-item-info">
                  <!-- View mode -->
                  <template v-if="editingId !== art.id">
                    <span class="list-item-title">{{ art.caption || '(no title)' }}</span>
                    <span v-if="art.display_caption" class="list-item-meta">Caption: {{ art.display_caption }}</span>
                    <span class="list-item-meta">ID: {{ art.id }} · {{ art.tags?.join(', ') || 'no tags' }}</span>
                    <span class="list-item-meta">{{ art.filename }}</span>
                  </template>
                  <!-- Edit mode -->
                  <template v-else>
                    <input class="edit-input" v-model="editCaption" placeholder="Title (admin only)..." />
                    <input class="edit-input" v-model="editDisplayCaption" placeholder="Caption (shown to visitors)..." />
                    <div class="chip-input-wrap">
                      <span v-for="(tag, i) in editTags" :key="tag" class="tag-chip">
                        #{{ tag }}<button class="chip-remove" @mousedown.prevent="removeTag(editTags, i)" tabindex="-1">×</button>
                      </span>
                      <input
                        class="chip-text-input"
                        :value="getTagInput('edit')"
                        @input="e => { setTagInput('edit', e.target.value); onChipInput(e.target.value, 'edit', editTags); }"
                        @keydown="e => onChipKeydown(e, 'edit', editTags)"
                        @blur="hideTagAC"
                        placeholder="Add tags…"
                      />
                      <div v-if="tagAC.show && tagAC.context === 'edit'" class="tag-ac-dropdown">
                        <div
                          v-for="(s, si) in tagAC.suggestions"
                          :key="s"
                          class="tag-ac-item"
                          :class="{ active: tagAC.activeIndex === si }"
                          @mousedown.prevent="selectTag(s, 'edit', editTags)"
                        >#{{ s }}</div>
                      </div>
                    </div>
                    <div class="edit-actions">
                      <button class="save-btn" @click="saveEdit(art)">Save</button>
                      <button class="cancel-btn" @click="cancelEdit">Cancel</button>
                    </div>
                  </template>
                </div>
                <!-- Replace panel (inline) -->
                <div v-if="replacingArtId === art.id" class="replace-panel">
                  <div class="replace-header">
                    <strong>Replace Image</strong>
                    <button class="cancel-btn" @click="cancelReplace">Cancel</button>
                  </div>
                  <input type="file" accept="image/png, image/jpeg, image/webp" @change="handleReplaceFileChange" />
                  <template v-if="replaceStaged">
                    <div class="staged-thumb-wrap" style="margin-top:0.5rem;">
                      <img :src="replaceStaged.wmPreviewUrl || replaceStaged.previewUrl" class="staged-thumb" />
                      <span v-if="replaceStaged.wmPreviewUrl" class="wm-applied-badge">WM</span>
                    </div>
                    <div class="wm-panel" style="margin-top:0.5rem;">
                      <div class="wm-row"><label>Opacity</label><input type="range" min="1" max="100" v-model.number="replaceStaged.wmSettings.opacity" /><span class="wm-val">{{ replaceStaged.wmSettings.opacity }}%</span></div>
                      <div class="wm-row"><label>Scale</label><input type="range" min="5" max="200" v-model.number="replaceStaged.wmSettings.scale" /><span class="wm-val">{{ replaceStaged.wmSettings.scale }}%</span></div>
                      <div class="wm-row"><label>Offset X</label><input type="range" min="-50" max="50" v-model.number="replaceStaged.wmSettings.offsetX" /><span class="wm-val">{{ replaceStaged.wmSettings.offsetX }}%</span></div>
                      <div class="wm-row"><label>Offset Y</label><input type="range" min="-50" max="50" v-model.number="replaceStaged.wmSettings.offsetY" /><span class="wm-val">{{ replaceStaged.wmSettings.offsetY }}%</span></div>
                      <div class="wm-actions">
                        <button class="wm-preview-btn" :disabled="replaceStaged.wmRendering || !wmImg" @click="previewReplaceWatermark">
                          {{ replaceStaged.wmRendering ? 'Rendering…' : replaceStaged.wmPreviewUrl ? 'Re-preview' : 'Preview Watermark' }}
                        </button>
                      </div>
                    </div>
                    <button class="save-btn" style="margin-top:0.5rem;" @click="confirmReplace(art)">Confirm Replace</button>
                  </template>
                </div>
                <div class="item-btns">
                  <button class="edit-btn" v-if="editingId !== art.id && replacingArtId !== art.id" @click="startEdit(art)" title="Edit">✏️</button>
                  <button v-if="art.original_url && replacingArtId !== art.id" class="dl-btn" @click="downloadArtFile(art.original_url, art.original_url.split('/').pop())" title="Download Original">⬇ Original</button>
                  <button v-if="replacingArtId !== art.id" class="dl-btn" @click="downloadArtFile(art.url, art.url.split('/').pop())" title="Download Watermarked">⬇ WM</button>
                  <button v-if="replacingArtId !== art.id" class="replace-btn" @click="startReplace(art)">Replace</button>
                  <button class="delete-btn" v-if="replacingArtId !== art.id" @click="deleteArt(art.id)">Delete</button>
                </div>
              </div>
            </div>
          </template>
        </div>
      </div>

      <!-- ═══ BLOG TAB ══════════════════════════════════════════════════════ -->
      <div v-if="activeTab === 'blog'">

        <!-- New post form -->
        <form class="admin-form" @submit.prevent="handleBlogSubmit">
          <div class="section-header-row">
            <h3>New Blog Post</h3>
            <button type="button" class="preview-toggle" @click="blogPreview = !blogPreview">
              {{ blogPreview ? '✏️ Edit' : '👁 Preview' }}
            </button>
          </div>

          <div class="form-group">
            <label>Title *</label>
            <input type="text" v-model="blogTitle" placeholder="Announcement title..." required />
          </div>

          <div class="form-group">
            <label>Body Content * (Markdown supported)</label>
            <div v-if="blogPreview" class="markdown-preview" v-html="renderMarkdown(blogContent)"></div>
            <textarea v-else v-model="blogContent" rows="8" placeholder="Write your post here... Supports **bold**, *italic*, [links](url), lists, etc." required></textarea>
          </div>

          <button type="submit" class="submit-btn" :disabled="postingBlog">
            {{ postingBlog ? 'Publishing...' : 'Publish Post' }}
          </button>
        </form>

        <!-- Existing posts -->
        <div class="list-section">
          <h3>Existing Posts ({{ blogList.length }})</h3>
          <div v-if="loadingBlog">Loading...</div>
          <div v-else-if="blogError" class="error-msg">{{ blogError }}</div>
          <div v-else-if="blogList.length === 0" class="empty-msg">No posts yet.</div>
          <div v-else class="blog-list">
            <div v-for="post in blogList" :key="post.id" class="list-item blog-list-item" :class="{ 'blog-pinned': post.pinned }">
              <!-- View mode -->
              <template v-if="editingBlogId !== post.id">
                <div class="list-item-info">
                  <span class="list-item-title">{{ post.title }}</span>
                  <span class="list-item-meta">ID: {{ post.id }} · {{ parseUTC(post.created_at).toLocaleDateString() }}</span>
                  <span class="list-item-meta content-preview">{{ post.content.slice(0, 120) }}{{ post.content.length > 120 ? '…' : '' }}</span>
                </div>
                <div class="item-btns">
                  <button class="pin-btn" :class="{ 'pin-active': post.pinned }" @click="togglePin(post)" :title="post.pinned ? 'Unpin' : 'Pin'">📌</button>
                  <button class="edit-btn" @click="startEditBlog(post)" title="Edit">✏️</button>
                  <button class="delete-btn" @click="deleteBlog(post.id)">Delete</button>
                </div>
              </template>
              <!-- Edit mode -->
              <template v-else>
                <div class="blog-edit-form">
                  <input class="edit-input" v-model="editBlogTitle" placeholder="Post title..." />
                  <textarea class="edit-textarea" v-model="editBlogContent" rows="8" placeholder="Post content (Markdown)..."></textarea>
                  <div class="edit-actions">
                    <button class="save-btn" @click="saveEditBlog(post)" :disabled="savingBlog">{{ savingBlog ? 'Saving…' : 'Save' }}</button>
                    <button class="cancel-btn" @click="cancelEditBlog">Cancel</button>
                  </div>
                </div>
              </template>
            </div>
          </div>
        </div>
      </div>

      <!-- ═══ COMMISSIONS TAB ═══════════════════════════════════════════════ -->
      <div v-if="activeTab === 'commissions'">

        <!-- Toolbar -->
        <div class="commissions-toolbar">
          <h3>Commission Requests</h3>
          <div class="filter-bar">
            <button class="refresh-btn" @click="loadCommissions()" :disabled="loadingCommissions">↻ Refresh</button>
          </div>
        </div>
        <input v-model="commissionSearch" class="search-input commission-search" placeholder="Search by name or email…" />

        <div v-if="loadingCommissions" style="color: var(--accent-light); padding: 1rem;">Loading commissions...</div>
        <div v-else-if="commissionsError" class="error-msg">{{ commissionsError }}</div>
        <div v-else-if="activeCommissions.length === 0" class="empty-msg">No active commission requests.</div>

        <div v-else class="commissions-list">
          <div v-for="c in activeCommissions" :key="c.id" class="commission-card">
            <div class="commission-header" @click="toggleExpand(c.id)">
              <div class="commission-summary">
                <span class="commission-badge" :style="{ background: statusColor(c.status) + '22', color: statusColor(c.status), borderColor: statusColor(c.status) }">
                  {{ statusLabel(c.status) }}
                </span>
                <span class="commission-id">#{{ c.id }}</span>
                <span class="commission-name">{{ c.name }}</span>
                <span class="commission-type-label">{{ typeLabel(c.commission_type) }}</span>
                <span class="commission-date">Submitted {{ parseUTC(c.created_at).toLocaleDateString() }}</span>
              </div>
              <div class="commission-header-right">
                <div class="commission-quick-actions" @click.stop>
                  <template v-if="c.status === 'pending'">
                    <template v-if="pendingAction?.id !== c.id">
                      <button class="qa-btn accept" @click.stop="pendingAction = { id: c.id, type: 'accept' }" :disabled="savingCommission === c.id">Accept</button>
                      <span class="qa-divider">|</span>
                      <button class="qa-btn decline" @click.stop="pendingAction = { id: c.id, type: 'deny' }" :disabled="savingCommission === c.id">Deny</button>
                    </template>
                    <template v-else>
                      <span class="qa-confirm-label" :class="pendingAction.type">{{ pendingAction.type === 'accept' ? 'Accept?' : 'Deny?' }}</span>
                      <button class="qa-btn" :class="pendingAction.type === 'accept' ? 'confirm-accept' : 'confirm-deny'" @click.stop="quickStatus(c, pendingAction.type === 'accept' ? 'accepted' : 'declined'); pendingAction = null" :disabled="savingCommission === c.id">Yes</button>
                      <button class="qa-btn confirm-cancel" @click.stop="pendingAction = null">No</button>
                    </template>
                  </template>
                  <template v-if="c.commission_style && c.status === 'accepted'">
                    <button class="qa-btn progress" @click.stop="quickStatus(c, 'sketching')" :disabled="savingCommission === c.id">▶ Sketch</button>
                  </template>
                  <template v-else-if="!c.commission_style && c.status === 'accepted'">
                    <button class="qa-btn progress" @click.stop="quickStatus(c, 'in_progress')" :disabled="savingCommission === c.id">▶ Start</button>
                  </template>
                  <template v-if="c.commission_style && !['pending','accepted'].includes(c.status) && nextPipelineStage(c)">
                    <button class="qa-btn progress" @click.stop="quickStatus(c, nextPipelineStage(c).id)" :disabled="savingCommission === c.id">
                      → {{ nextPipelineStage(c).waiting ? 'Hold' : nextPipelineStage(c).label }}
                    </button>
                  </template>
                  <button v-if="!c.commission_style && c.status === 'in_progress'" class="qa-btn complete" @click.stop="quickStatus(c, 'completed')" :disabled="savingCommission === c.id">✓ Done</button>
                  <button v-if="c.status !== 'pending'" class="qa-btn undo" @click.stop="quickStatus(c, 'pending')" :disabled="savingCommission === c.id" title="Revert to pending">↩ Undo</button>
                </div>
                <span class="expand-arrow" :class="{ expanded: expandedCommission === c.id }">▸</span>
              </div>
            </div>
            <div v-if="expandedCommission === c.id" class="commission-details">
              <div class="detail-grid">
                <div class="detail-row">
                  <span class="detail-label">Email</span>
                  <span class="detail-value email-value">{{ c.email }}</span>
                  <div class="email-actions">
                    <button class="copy-btn" @click="copyEmail(c.email)">{{ copiedEmail === c.email ? '✓ Copied' : 'Copy' }}</button>
                    <a :href="'mailto:' + c.email" class="reply-btn">Reply ↗</a>
                    <button class="send-artwork-btn" @click.stop="openArtworkPicker(c)" :disabled="savingCommission === c.id">✉ Send Artwork</button>
                  </div>
                </div>
                <div class="detail-row" v-if="c.name_platform"><span class="detail-label">Platform</span><span class="detail-value">{{ c.name_platform }}</span></div>
                <div class="detail-row" v-if="c.discord"><span class="detail-label">Discord</span><span class="detail-value">{{ c.discord }}</span></div>
                <div class="detail-row"><span class="detail-label">Type</span><span class="detail-value">{{ typeLabel(c.commission_type) }}</span></div>
                <div class="detail-row"><span class="detail-label">Price</span><input class="price-input" v-model="c.budget" placeholder="e.g. $25" /></div>
                <div class="detail-row" v-if="c.coupon_code">
                  <span class="detail-label">Coupon</span>
                  <span class="detail-value" style="color:#5ddd5d">{{ c.discount_applied }}</span>
                </div>
                <div class="detail-row"><span class="detail-label">Gallery Consent</span><span class="detail-value" :style="c.gallery_agreed === 'yes' ? 'color:#5ddd5d;font-weight:bold' : 'color:#ff8888;font-weight:bold'">{{ c.gallery_agreed === 'yes' ? '✅ Yes' : '❌ No' }}</span></div>
                <div class="detail-row"><span class="detail-label">Description</span><span class="detail-value desc-value">{{ c.description }}</span></div>
                <div class="detail-row" v-if="c.reference_urls && c.reference_urls.length > 0">
                  <span class="detail-label">References</span>
                  <div class="ref-images">
                    <img v-for="(key, i) in c.reference_urls" :key="i" :src="imageUrl(key)" :alt="'Reference ' + (i+1)" class="ref-thumb" @click="openLightbox(c.reference_urls, i)" title="Click to enlarge" />
                    <button class="download-all-btn" @click="downloadAll(c)">⬇ Download All</button>
                  </div>
                </div>
                <div class="detail-row"><span class="detail-label">Submitted</span><span class="detail-value">{{ parseUTC(c.created_at).toLocaleString() }}</span></div>
                <div class="detail-row" v-if="c.ip_address"><span class="detail-label">IP</span><span class="detail-value" style="color:#666">{{ c.ip_address }}</span></div>
                <div class="detail-row">
                  <span class="detail-label">Emails Sent</span>
                  <div v-if="c.emails_sent && c.emails_sent.length" class="sent-emails">
                    <button
                      v-for="entry in c.emails_sent"
                      :key="emailEntryKey(entry)"
                      class="email-chip"
                      @click.stop="openSentEmailPreview(c, entry)"
                      :title="typeof entry === 'object' && entry.sentAt ? 'Sent ' + parseUTC(entry.sentAt).toLocaleString() : 'Preview email'"
                    >✉ {{ EMAIL_LABEL[emailEntryKey(entry)] || (emailEntryKey(entry).startsWith('artwork_') ? ('Artwork: ' + ((typeof entry === 'object' && entry.filename) || 'file')) : emailEntryKey(entry)) }}</button>
                  </div>
                  <span v-else class="detail-value" style="color:#555">None yet</span>
                </div>
              </div>
              <div v-if="commissionPipeline(c)" class="pipeline-block">
                <div class="pipeline-label">Pipeline — <span style="color:var(--accent-light)">{{ styleLabel(c.commission_style) }}</span> · Click a stage to select it</div>
                <div class="pipeline-timeline">
                  <template v-for="(stage, i) in commissionPipeline(c)" :key="stage.id">
                    <div
                      class="pipeline-node"
                      :class="{
                        'node-waiting': stage.waiting,
                        'node-active':  c.status === stage.id,
                        'node-done':    pipelineStageIndex(c) > i,
                        'node-future':  pipelineStageIndex(c) < i && c.status !== stage.id,
                      }"
                      @click.stop="quickStatus(c, stage.id)"
                      :title="stage.label"
                    >
                      <div class="node-circle">{{ stage.waiting ? 'W' : '' }}</div>
                      <div class="node-label" v-if="!stage.waiting">{{ stage.label }}</div>
                    </div>
                    <div v-if="i < commissionPipeline(c).length - 1" class="pipeline-connector" :class="{ 'connector-done': pipelineStageIndex(c) > i }"></div>
                  </template>
                </div>
              </div>
              <div class="admin-controls">
                <div class="control-row">
                  <label>Stage</label>
                  <select v-model="c.status">
                    <template v-if="commissionPipeline(c)">
                      <option v-for="stage in commissionPipeline(c)" :key="stage.id" :value="stage.id">
                        {{ stage.waiting ? '⏸ Waiting' : stage.label }}
                      </option>
                      <option value="declined">Declined</option>
                    </template>
                    <template v-else>
                      <option value="pending">Pending</option>
                      <option value="accepted">Accepted</option>
                      <option value="in_progress">In Progress</option>
                      <option value="completed">Completed</option>
                      <option value="declined">Declined</option>
                    </template>
                  </select>
                </div>
                <div class="control-row">
                  <label>Admin Notes</label>
                  <textarea v-model="c.admin_notes" rows="3" placeholder="Internal notes..."></textarea>
                </div>
                <div class="commission-controls-footer">
                  <button class="save-btn commission-save" @click="updateCommission(c)" :disabled="savingCommission === c.id">{{ savingCommission === c.id ? 'Saving...' : 'Save Changes' }}</button>
                  <button v-if="c.status === 'completed' || c.status === 'declined' || c.status === 'finished'" class="delete-commission-btn" @click="deleteCommission(c)" :disabled="savingCommission === c.id" title="Move to trash">🗑 Delete</button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- ═══ FINISHED TAB ══════════════════════════════════════════════════ -->
      <div v-if="activeTab === 'finished'">
        <div class="commissions-toolbar">
          <h3>Finished Commissions</h3>
          <div class="filter-bar">
            <button class="refresh-btn" @click="loadCommissions()" :disabled="loadingCommissions">↻ Refresh</button>
          </div>
        </div>
        <input v-model="commissionSearch" class="search-input commission-search" placeholder="Search by name or email…" />

        <div v-if="loadingCommissions" style="color: var(--accent-light); padding: 1rem;">Loading...</div>
        <div v-else-if="commissionsError" class="error-msg">{{ commissionsError }}</div>
        <div v-else-if="finishedCommissions.length === 0" class="empty-msg">No finished commissions yet.</div>

        <div v-else class="commissions-list">
          <div v-for="c in finishedCommissions" :key="c.id" class="commission-card">
            <div class="commission-header" @click="toggleExpand(c.id)">
              <div class="commission-summary">
                <span class="commission-badge" :style="{ background: statusColor(c.status) + '22', color: statusColor(c.status), borderColor: statusColor(c.status) }">
                  {{ statusLabel(c.status) }}
                </span>
                <span class="commission-id">#{{ c.id }}</span>
                <span class="commission-name">{{ c.name }}</span>
                <span class="commission-type-label">{{ typeLabel(c.commission_type) }}</span>
                <span class="commission-date finished-date">Finished {{ parseUTC(c.updated_at).toLocaleDateString() }}</span>
              </div>
              <div class="commission-header-right">
                <div class="commission-quick-actions" @click.stop>
                  <button class="qa-btn undo" @click.stop="quickStatus(c, 'pending')" :disabled="savingCommission === c.id" title="Revert to pending">↩ Reopen</button>
                </div>
                <span class="expand-arrow" :class="{ expanded: expandedCommission === c.id }">▸</span>
              </div>
            </div>
            <div v-if="expandedCommission === c.id" class="commission-details">
              <div class="detail-grid">
                <div class="detail-row">
                  <span class="detail-label">Email</span>
                  <span class="detail-value email-value">{{ c.email }}</span>
                  <div class="email-actions">
                    <button class="copy-btn" @click="copyEmail(c.email)">{{ copiedEmail === c.email ? '✓ Copied' : 'Copy' }}</button>
                    <a :href="'mailto:' + c.email" class="reply-btn">Reply ↗</a>
                    <button class="send-artwork-btn" @click.stop="openArtworkPicker(c)" :disabled="savingCommission === c.id">✉ Send Artwork</button>
                  </div>
                </div>
                <div class="detail-row" v-if="c.name_platform"><span class="detail-label">Platform</span><span class="detail-value">{{ c.name_platform }}</span></div>
                <div class="detail-row" v-if="c.discord"><span class="detail-label">Discord</span><span class="detail-value">{{ c.discord }}</span></div>
                <div class="detail-row"><span class="detail-label">Type</span><span class="detail-value">{{ typeLabel(c.commission_type) }}</span></div>
                <div class="detail-row"><span class="detail-label">Price</span><input class="price-input" v-model="c.budget" placeholder="e.g. $25" /></div>
                <div class="detail-row" v-if="c.coupon_code">
                  <span class="detail-label">Coupon</span>
                  <span class="detail-value" style="color:#5ddd5d">{{ c.discount_applied }}</span>
                </div>
                <div class="detail-row"><span class="detail-label">Gallery Consent</span><span class="detail-value" :style="c.gallery_agreed === 'yes' ? 'color:#5ddd5d;font-weight:bold' : 'color:#ff8888;font-weight:bold'">{{ c.gallery_agreed === 'yes' ? '✅ Yes' : '❌ No' }}</span></div>
                <div class="detail-row"><span class="detail-label">Description</span><span class="detail-value desc-value">{{ c.description }}</span></div>
                <div class="detail-row" v-if="c.reference_urls && c.reference_urls.length > 0">
                  <span class="detail-label">References</span>
                  <div class="ref-images">
                    <img v-for="(key, i) in c.reference_urls" :key="i" :src="imageUrl(key)" :alt="'Reference ' + (i+1)" class="ref-thumb" @click="openLightbox(c.reference_urls, i)" title="Click to enlarge" />
                    <button class="download-all-btn" @click="downloadAll(c)">⬇ Download All</button>
                  </div>
                </div>
                <div class="detail-row"><span class="detail-label">Submitted</span><span class="detail-value">{{ parseUTC(c.created_at).toLocaleString() }}</span></div>
                <div class="detail-row"><span class="detail-label">Finished</span><span class="detail-value" style="color:#aa66ff;font-weight:bold">{{ parseUTC(c.updated_at).toLocaleString() }}</span></div>
                <div class="detail-row" v-if="c.ip_address"><span class="detail-label">IP</span><span class="detail-value" style="color:#666">{{ c.ip_address }}</span></div>
                <div class="detail-row">
                  <span class="detail-label">Emails Sent</span>
                  <div v-if="c.emails_sent && c.emails_sent.length" class="sent-emails">
                    <button
                      v-for="entry in c.emails_sent"
                      :key="emailEntryKey(entry)"
                      class="email-chip"
                      @click.stop="openSentEmailPreview(c, entry)"
                      :title="typeof entry === 'object' && entry.sentAt ? 'Sent ' + parseUTC(entry.sentAt).toLocaleString() : 'Preview email'"
                    >✉ {{ EMAIL_LABEL[emailEntryKey(entry)] || (emailEntryKey(entry).startsWith('artwork_') ? ('Artwork: ' + ((typeof entry === 'object' && entry.filename) || 'file')) : emailEntryKey(entry)) }}</button>
                  </div>
                  <span v-else class="detail-value" style="color:#555">None yet</span>
                </div>
              </div>
              <div class="admin-controls">
                <div class="control-row">
                  <label>Stage</label>
                  <select :value="c.status" @change="quickStatus(c, $event.target.value)" :disabled="savingCommission === c.id">
                    <template v-if="commissionPipeline(c)">
                      <option v-for="stage in commissionPipeline(c)" :key="stage.id" :value="stage.id">
                        {{ stage.waiting ? '⏸ Waiting' : stage.label }}
                      </option>
                      <option value="declined">Declined</option>
                    </template>
                    <template v-else>
                      <option value="pending">Pending</option>
                      <option value="accepted">Accepted</option>
                      <option value="in_progress">In Progress</option>
                      <option value="completed">Completed</option>
                      <option value="declined">Declined</option>
                    </template>
                  </select>
                </div>
                <div class="control-row">
                  <label>Admin Notes</label>
                  <textarea v-model="c.admin_notes" rows="3" placeholder="Internal notes..."></textarea>
                </div>
                <div class="commission-controls-footer">
                  <button class="save-btn commission-save" @click="updateCommission(c)" :disabled="savingCommission === c.id">{{ savingCommission === c.id ? 'Saving...' : 'Save Changes' }}</button>
                  <button v-if="['completed','declined','finished'].includes(c.status)" class="delete-commission-btn" @click="deleteCommission(c)" :disabled="savingCommission === c.id" title="Move to trash">🗑 Delete</button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- ═══ TRASH TAB ════════════════════════════════════════════════════ -->
      <div v-if="activeTab === 'trash'">
        <div class="commissions-toolbar">
          <h3>🗑 Trash</h3>
          <button class="refresh-btn" @click="loadTrashed()" :disabled="loadingTrashed">↻ Refresh</button>
        </div>
        <p class="trash-hint">Deleted commissions are stored here. Only completed, finished, or declined commissions can be deleted. You can restore them at any time.</p>

        <div v-if="loadingTrashed" style="color: var(--accent-light); padding: 1rem;">Loading...</div>
        <div v-else-if="trashedError" class="error-msg">{{ trashedError }}</div>
        <div v-else-if="trashedList.length === 0" class="empty-msg">Trash is empty.</div>
        <div v-else class="commissions-list">
          <div v-for="c in trashedList" :key="c.id" class="commission-card trash-card">
            <div class="commission-header" style="cursor: default;">
              <div class="commission-summary">
                <span class="commission-badge" :style="{ background: statusColor(c.status) + '22', color: statusColor(c.status), borderColor: statusColor(c.status) }">
                  {{ statusLabel(c.status) }}
                </span>
                <span class="commission-name">{{ c.name }}</span>
                <span class="commission-type-label">{{ typeLabel(c.commission_type) }}</span>
                <span class="commission-date">{{ parseUTC(c.created_at).toLocaleDateString() }}</span>
                <span class="trash-deleted-at">Deleted {{ parseUTC(c.deleted_at).toLocaleDateString() }}</span>
              </div>
              <button
                class="restore-btn"
                @click="restoreCommission(c.id)"
                :disabled="restoringCommission === c.id"
              >{{ restoringCommission === c.id ? 'Restoring…' : '↩ Restore' }}</button>
            </div>
          </div>
        </div>
      </div>

      <!-- ═══ REVIEWS TAB ══════════════════════════════════════════════════ -->
      <div v-if="activeTab === 'reviews'">
        <div class="commissions-toolbar">
          <h3>⭐ Reviews</h3>
          <button class="refresh-btn" @click="loadReviews()" :disabled="loadingReviews">↻ Refresh</button>
        </div>
        <div v-if="loadingReviews" style="color: var(--accent-light); padding: 1rem;">Loading...</div>
        <div v-else-if="reviewsError" class="error-msg">{{ reviewsError }}</div>
        <div v-else-if="reviewsList.length === 0" class="empty-msg">No reviews yet.</div>
        <div v-else class="reviews-list">
          <div v-for="r in reviewsList" :key="r.id" class="review-admin-card">
            <div class="review-admin-header">
              <div class="review-admin-meta">
                <span class="review-admin-stars">{{ reviewStars(r.overall_rating) }}</span>
                <strong class="review-admin-nickname">{{ r.nickname }}</strong>
                <span class="review-admin-commission">Commission #{{ r.commission_id }} — {{ r.client_name }}</span>
                <span class="review-admin-date">{{ parseUTC(r.created_at).toLocaleDateString() }}</span>
              </div>
              <div class="review-admin-actions">
                <span
                  class="review-status-badge"
                  :class="r.status === 'approved' ? 'approved' : 'pending'"
                >{{ r.status }}</span>
                <button
                  v-if="r.status !== 'approved'"
                  class="approve-btn"
                  @click="approveReview(r.id)"
                >✓ Approve</button>
                <button class="deny-btn" @click="deleteReview(r.id)">✕ Delete</button>
              </div>
            </div>
            <div class="review-admin-ratings">
              <span>Comms {{ reviewStars(r.communication_rating) }}</span>
              <span>Turnaround {{ reviewStars(r.turnaround_rating) }}</span>
              <span>Cost {{ reviewStars(r.cost_rating) }}</span>
            </div>
            <p class="review-admin-text">{{ r.review_text }}</p>
            <div v-if="r.private_feedback" class="review-admin-private">
              <span class="private-label">🔒 Private feedback:</span>
              <p>{{ r.private_feedback }}</p>
            </div>
          </div>
        </div>
      </div>

      <!-- ═══ PREVIEW TAB ════════════════════════════════════════════════════ -->
      <div v-if="activeTab === 'preview'" class="preview-tab">

        <!-- Live sample data controls -->
        <div class="preview-controls">
          <h3 class="preview-controls-title">Sample Data</h3>
          <div class="preview-controls-grid">
            <label class="preview-ctrl-label">Client Name
              <input v-model="previewData.name" class="preview-ctrl-input" />
            </label>
            <label class="preview-ctrl-label">Email
              <input v-model="previewData.email" class="preview-ctrl-input" />
            </label>
            <label class="preview-ctrl-label">Commission Type
              <input v-model="previewData.commissionType" class="preview-ctrl-input" />
            </label>
            <label class="preview-ctrl-label">Price
              <input v-model="previewData.price" class="preview-ctrl-input" />
            </label>
            <label class="preview-ctrl-label">Description
              <input v-model="previewData.description" class="preview-ctrl-input" />
            </label>
            <label class="preview-ctrl-label">Gallery Consent
              <select v-model="previewData.galleryAgreed" class="preview-ctrl-input">
                <option value="yes">Agreed</option>
                <option value="no">Declined</option>
              </select>
            </label>
            <label class="preview-ctrl-label">Commission #
              <input v-model.number="previewData.commissionId" type="number" class="preview-ctrl-input" />
            </label>
            <label class="preview-ctrl-label">Pending Count
              <input v-model.number="previewData.pendingCount" type="number" class="preview-ctrl-input" />
            </label>
          </div>
          <label class="preview-ctrl-label" style="margin-top:0.5rem;">
            Status <span style="color:rgba(243,234,255,0.4);font-size:0.78rem;">(affects Status Update email)</span>
            <select v-model="previewData.status" class="preview-ctrl-input">
              <option value="accepted">Accepted</option>
              <option value="sketching">Sketching</option>
              <option value="lining">Lining</option>
              <option value="coloring">Clean Up</option>
              <option value="rendering">Rendering</option>
              <option value="finished">Finished</option>
              <option value="declined">Declined</option>
            </select>
          </label>
        </div>

        <!-- Review Page -->
        <section class="preview-section">
          <h3 class="preview-section-title">Review Page</h3>
          <p class="preview-section-desc">What clients see when they open their review link.</p>
          <div class="preview-review-wrap">
            <ReviewPage :preview="true" />
          </div>
        </section>

        <!-- Receipt Email -->
        <section class="preview-section">
          <h3 class="preview-section-title">Customer Receipt Email</h3>
          <p class="preview-section-desc">Sent to the client immediately after submitting a commission request.</p>
          <div class="preview-email-wrap" v-html="emailPreview.receipt"></div>
        </section>

        <!-- Status Update Email -->
        <section class="preview-section">
          <h3 class="preview-section-title">Status Update Email</h3>
          <p class="preview-section-desc">Sent to the client on each status change. Change the Status above to see different versions.</p>
          <div class="preview-email-wrap" v-html="emailPreview.statusUpdate"></div>
        </section>

        <!-- Owner Notification Email -->
        <section class="preview-section">
          <h3 class="preview-section-title">Owner Notification Email</h3>
          <p class="preview-section-desc">Sent to you when a new commission comes in.</p>
          <div class="preview-email-wrap" v-html="emailPreview.ownerNotif"></div>
        </section>

      </div>

      <!-- ═══ SETTINGS TAB ═════════════════════════════════════════════════ -->
      <!-- ═══ DONATIONS TAB ════════════════════════════════════════════════════ -->
      <div v-if="activeTab === 'donations'" class="donations-tab">

        <!-- New goal form -->
        <section class="donations-section">
          <h3 class="donations-section-title">New Goal</h3>
          <div class="donations-form">
            <input v-model="newGoal.title" class="don-input" placeholder="Goal title (e.g. $300 Raffle!)" />
            <input v-model="newGoal.description" class="don-input" placeholder="Short description (optional)" />
            <input v-model="newGoal.target_amount" class="don-input" type="number" min="1" placeholder="Target amount ($)" />
            <button class="submit-btn" :disabled="creatingGoal || !newGoal.title || !newGoal.target_amount" @click="createGoal">
              {{ creatingGoal ? 'Creating…' : 'Create Goal' }}
            </button>
          </div>
        </section>

        <!-- Goals list -->
        <section class="donations-section">
          <h3 class="donations-section-title">Goals</h3>
          <div v-if="loadingDonations" class="don-empty">Loading…</div>
          <div v-else-if="donationGoals.length === 0" class="don-empty">No goals yet.</div>
          <div v-else class="don-goal-list">
            <div v-for="g in donationGoals" :key="g.id" class="don-goal-card" :class="{ 'don-goal-active': g.active }">
              <div class="don-goal-header">
                <span class="don-goal-name">{{ g.title }}</span>
                <span v-if="g.active" class="don-badge active">Active</span>
                <span v-else class="don-badge inactive">Inactive</span>
              </div>
              <p v-if="g.description" class="don-goal-desc">{{ g.description }}</p>
              <div class="don-goal-amounts">
                <span>${{ Number(g.raised).toFixed(2) }} raised of ${{ Number(g.target_amount).toFixed(2) }}</span>
                <span v-if="g.raised >= g.target_amount" class="don-badge complete">Completed</span>
              </div>
              <div class="don-goal-actions">
                <button v-if="!g.active" class="action-btn" @click="activateGoal(g)">Set Active</button>
                <button v-else class="action-btn muted" @click="deactivateGoal(g)">Deactivate</button>
                <button class="action-btn danger" @click="deleteGoal(g)">Delete</button>
              </div>
            </div>
          </div>
        </section>

        <!-- Simulate donation (dev only) -->
        <section v-if="isDev" class="donations-section don-simulate">
          <h3 class="donations-section-title">Simulate Donation <span class="don-dev-badge">DEV</span></h3>
          <p class="don-simulate-note">Inserts a test donor directly — use this since Ko-fi webhooks won't hit localhost.</p>
          <div class="donations-form donations-form--inline">
            <input v-model="simName" class="don-input" placeholder="Donor name" />
            <input v-model="simAmount" class="don-input" type="number" min="0.01" step="0.01" placeholder="Amount ($)" style="width:110px" />
            <button class="submit-btn" :disabled="simulating" @click="simulateDonation">
              {{ simulating ? 'Sending…' : 'Simulate' }}
            </button>
          </div>
        </section>

        <!-- Donors list -->
        <section class="donations-section">
          <div class="donations-section-header">
            <h3 class="donations-section-title">All Donors</h3>
            <button class="refresh-btn" @click="loadDonations()" :disabled="loadingDonations">↻ Refresh</button>
          </div>
          <div v-if="donationDonors.length === 0" class="don-empty">No donors yet.</div>
          <ul v-else class="don-donor-list">
            <li v-for="d in donationDonors" :key="d.id" class="don-donor-item">
              <span class="don-donor-name">{{ d.donor_name }}</span>
              <div class="don-donor-meta">
                <span class="don-donor-date">{{ fmtDonorDate(d.created_at) }}</span>
                <span class="don-donor-amount">${{ Number(d.amount).toFixed(2) }}</span>
                <button class="del-btn" title="Remove donor" @click="deleteDonor(d)">✕</button>
              </div>
            </li>
          </ul>
        </section>

      </div>

      <!-- ═══ COUPONS TAB ═══════════════════════════════════════════════════════ -->
      <div v-if="activeTab === 'coupons'" class="coupons-tab">

        <!-- Create Coupon -->
        <section class="coupons-section">
          <h3 class="coupons-section-title">New Coupon</h3>
          <div class="coupon-form">
            <div class="coupon-form-row">
              <input v-model="newCoupon.code" class="coupon-input-field" placeholder="Code (e.g. SAVE20)" maxlength="32" style="text-transform:uppercase" />
              <select v-model="newCoupon.discount_type" class="coupon-select">
                <option value="percentage">Percentage Off</option>
                <option value="amount">Amount Off ($)</option>
                <option value="free">Free Service</option>
              </select>
              <input
                v-if="newCoupon.discount_type === 'percentage'"
                v-model="newCoupon.discount_value"
                type="number" min="1" max="100" step="1"
                class="coupon-input-field coupon-value-input"
                placeholder="% off (e.g. 20)"
              />
              <input
                v-if="newCoupon.discount_type === 'amount'"
                v-model="newCoupon.discount_value"
                type="number" min="1" step="1"
                class="coupon-input-field coupon-value-input"
                placeholder="$ off (e.g. 10)"
              />
            </div>
            <div class="coupon-form-row">
              <input v-model="newCoupon.max_uses" type="number" min="1" class="coupon-input-field" placeholder="Max uses (leave blank = unlimited)" />
              <input v-model="newCoupon.expires_at" type="date" class="coupon-input-field" title="Expiry date (optional)" />
            </div>
            <div class="coupon-form-row">
              <select v-model="newCoupon.locked_style" class="coupon-select" title="Lock to commission style (optional)">
                <option value="">Any Style</option>
                <option value="lineart">Lineart only</option>
                <option value="flat_color">Flat Color only</option>
                <option value="full_render">Full Render only</option>
              </select>
              <select v-model="newCoupon.locked_size" class="coupon-select" title="Lock to commission size (optional)">
                <option value="">Any Size</option>
                <option value="bust">Bust only</option>
                <option value="halfbody">Halfbody only</option>
                <option value="fullbody">Fullbody only</option>
              </select>
              <select v-model="newCoupon.locked_background" class="coupon-select" title="Lock to background (optional)">
                <option value="">Any Background</option>
                <option value="transparent">Simple only</option>
                <option value="flat_color">Standard only</option>
                <option value="detailed">Detailed only</option>
              </select>
            </div>
            <input v-model="newCoupon.notes" class="coupon-input-field" placeholder="Internal notes (optional)" />
            <div v-if="couponCreateError" class="coupons-error">{{ couponCreateError }}</div>
            <button class="submit-btn" :disabled="creatingCoupon" @click="createCoupon">
              {{ creatingCoupon ? 'Creating…' : 'Create Coupon' }}
            </button>
          </div>
        </section>

        <!-- Coupon List -->
        <section class="coupons-section">
          <div class="coupons-section-header">
            <h3 class="coupons-section-title">All Coupons</h3>
            <button class="refresh-btn" @click="loadCoupons()" :disabled="loadingCoupons">↻ Refresh</button>
          </div>
          <div v-if="loadingCoupons" class="coupon-empty">Loading…</div>
          <div v-else-if="couponsError" class="coupons-error">{{ couponsError }}</div>
          <div v-else-if="couponsList.length === 0" class="coupon-empty">No coupons yet.</div>
          <div v-else class="coupon-list">
            <div v-for="c in couponsList" :key="c.id" class="coupon-card" :class="{ 'coupon-inactive': !c.active }">
              <!-- View mode -->
              <template v-if="editingCouponId !== c.id">
                <div class="coupon-card-header">
                  <span class="coupon-code-badge">{{ c.code }}</span>
                  <span v-if="c.active" class="coupon-status-badge active">Active</span>
                  <span v-else class="coupon-status-badge inactive">Inactive</span>
                </div>
                <div class="coupon-card-body">
                  <div class="coupon-meta">
                    <span class="coupon-discount">
                      {{ c.discount_type === 'free' ? 'Free Service' : c.discount_type === 'amount' ? `$${c.discount_value} off` : `${c.discount_value}% off` }}
                    </span>
                    <span v-if="c.locked_style || c.locked_size" class="coupon-locked-type">
                      Locked: {{ [c.locked_style, c.locked_size].filter(Boolean).map(v => v.replace('_', ' ')).join(' / ') }}
                    </span>
                    <span class="coupon-uses">{{ c.uses_count }}{{ c.max_uses ? ` / ${c.max_uses}` : '' }} uses</span>
                    <span class="coupon-expiry" :class="{ expired: isCouponExpired(c.expires_at) }">
                      Expires: {{ fmtCouponExpiry(c.expires_at) }}
                    </span>
                  </div>
                  <p v-if="c.notes" class="coupon-notes">{{ c.notes }}</p>
                </div>
                <div class="coupon-card-actions">
                  <button class="action-btn" @click="startEditCoupon(c)">Edit</button>
                  <button class="action-btn" @click="toggleCouponActive(c)">
                    {{ c.active ? 'Deactivate' : 'Activate' }}
                  </button>
                  <button class="action-btn danger" @click="deleteCoupon(c)">Delete</button>
                </div>
              </template>

              <!-- Edit mode -->
              <template v-else>
                <div class="coupon-edit-form">
                  <div class="coupon-form-row">
                    <input v-model="editCouponData.code" class="coupon-input-field" placeholder="Code" maxlength="32" style="text-transform:uppercase" />
                    <select v-model="editCouponData.discount_type" class="coupon-select">
                      <option value="percentage">Percentage Off</option>
                      <option value="amount">Amount Off ($)</option>
                      <option value="free">Free Service</option>
                    </select>
                    <input
                      v-if="editCouponData.discount_type === 'percentage'"
                      v-model="editCouponData.discount_value"
                      type="number" min="1" max="100" step="1"
                      class="coupon-input-field coupon-value-input"
                      placeholder="% off"
                    />
                    <input
                      v-if="editCouponData.discount_type === 'amount'"
                      v-model="editCouponData.discount_value"
                      type="number" min="1" step="1"
                      class="coupon-input-field coupon-value-input"
                      placeholder="$ off"
                    />
                  </div>
                  <div class="coupon-form-row">
                    <input v-model="editCouponData.max_uses" type="number" min="1" class="coupon-input-field" placeholder="Max uses (blank = unlimited)" />
                    <input v-model="editCouponData.expires_at" type="date" class="coupon-input-field" />
                  </div>
                  <div class="coupon-form-row">
                    <select v-model="editCouponData.locked_style" class="coupon-select">
                      <option value="">Any Style</option>
                      <option value="lineart">Lineart only</option>
                      <option value="flat_color">Flat Color only</option>
                      <option value="full_render">Full Render only</option>
                    </select>
                    <select v-model="editCouponData.locked_size" class="coupon-select">
                      <option value="">Any Size</option>
                      <option value="bust">Bust only</option>
                      <option value="halfbody">Halfbody only</option>
                      <option value="fullbody">Fullbody only</option>
                    </select>
                    <select v-model="editCouponData.locked_background" class="coupon-select">
                      <option value="">Any Background</option>
                      <option value="transparent">Simple only</option>
                      <option value="flat_color">Standard only</option>
                      <option value="detailed">Detailed only</option>
                    </select>
                  </div>
                  <input v-model="editCouponData.notes" class="coupon-input-field" placeholder="Internal notes (optional)" />
                  <div v-if="couponEditError" class="coupons-error">{{ couponEditError }}</div>
                  <div class="coupon-card-actions">
                    <button class="action-btn" :disabled="savingCoupon" @click="saveEditCoupon(c.id)">
                      {{ savingCoupon ? 'Saving…' : 'Save' }}
                    </button>
                    <button class="action-btn" @click="cancelEditCoupon">Cancel</button>
                  </div>
                </div>
              </template>
            </div>
          </div>
        </section>

      </div>

      <div v-if="activeTab === 'settings'" class="settings-tab">

        <!-- Commissions -->
        <section class="settings-section">
          <h3 class="settings-section-title">Commissions</h3>
          <div class="settings-group">
            <div class="settings-row">
              <div class="settings-row-info">
                <span class="settings-row-label">Commission Queue</span>
                <span class="settings-row-desc">Open or close commissions sitewide. When closed, the form is hidden and a message is shown.</span>
              </div>
              <span class="settings-badge planned">Planned</span>
            </div>
            <div class="settings-row">
              <div class="settings-row-info">
                <span class="settings-row-label">Max Queue Size</span>
                <span class="settings-row-desc">Automatically close commissions once the active queue reaches a set number.</span>
              </div>
              <span class="settings-badge planned">Planned</span>
            </div>
            <div class="settings-row">
              <div class="settings-row-info">
                <span class="settings-row-label">Accepted Commission Types</span>
                <span class="settings-row-desc">Enable or disable individual commission types (Lineart, Flat Color, Full Render) from the request form.</span>
              </div>
              <span class="settings-badge planned">Planned</span>
            </div>
          </div>
        </section>

        <!-- Reviews -->
        <section class="settings-section">
          <h3 class="settings-section-title">Reviews</h3>
          <div class="settings-group">
            <div class="settings-row">
              <div class="settings-row-info">
                <span class="settings-row-label">Minimum Rating to Display</span>
                <span class="settings-row-desc">Hide approved reviews below a star threshold on the public queue.</span>
              </div>
              <span class="settings-badge planned">Planned</span>
            </div>
            <div class="settings-row">
              <div class="settings-row-info">
                <span class="settings-row-label">Auto-approve Reviews</span>
                <span class="settings-row-desc">Publish reviews immediately without manual approval.</span>
              </div>
              <span class="settings-badge planned">Planned</span>
            </div>
          </div>
        </section>

        <!-- Gallery -->
        <section class="settings-section">
          <h3 class="settings-section-title">Gallery</h3>
          <div class="settings-group">
            <div class="settings-row">
              <div class="settings-row-info">
                <span class="settings-row-label">Default Sort Order</span>
                <span class="settings-row-desc">Control whether the gallery shows newest or oldest first by default.</span>
              </div>
              <span class="settings-badge planned">Planned</span>
            </div>
            <div class="settings-row">
              <div class="settings-row-info">
                <span class="settings-row-label">Watermark on New Uploads</span>
                <span class="settings-row-desc">Automatically apply the watermark when a new artwork is uploaded.</span>
              </div>
              <span class="settings-badge planned">Planned</span>
            </div>
          </div>
        </section>

        <!-- Notifications -->
        <section class="settings-section">
          <h3 class="settings-section-title">Notifications</h3>
          <div class="settings-group">
            <div class="settings-row">
              <div class="settings-row-info">
                <span class="settings-row-label">Email on New Commission</span>
                <span class="settings-row-desc">Send an owner notification email when a new commission is submitted.</span>
              </div>
              <span class="settings-badge planned">Planned</span>
            </div>
            <div class="settings-row">
              <div class="settings-row-info">
                <span class="settings-row-label">Email on New Review</span>
                <span class="settings-row-desc">Get notified when a client submits a review for approval.</span>
              </div>
              <span class="settings-badge planned">Planned</span>
            </div>
          </div>
        </section>

        <!-- Site Info -->
        <section class="settings-section">
          <h3 class="settings-section-title">Site</h3>
          <div class="settings-group">
            <div class="settings-row">
              <div class="settings-row-info">
                <span class="settings-row-label">Contact Form</span>
                <span class="settings-row-desc">Enable or disable the public contact form entirely.</span>
              </div>
              <span class="settings-badge planned">Planned</span>
            </div>
            <div class="settings-row">
              <div class="settings-row-info">
                <span class="settings-row-label">Donation Link</span>
                <span class="settings-row-desc">Set a Ko-fi or other donation URL to display on the site.</span>
              </div>
              <span class="settings-badge planned">Planned</span>
            </div>
          </div>
        </section>

        <!-- Thumbnails -->
        <section class="settings-section">
          <h3 class="settings-section-title">Thumbnail Quality</h3>
          <div class="settings-group">
            <div class="thumb-regen-body">

              <!-- Quality slider -->
              <div class="thumb-quality-row">
                <label class="thumb-quality-label">
                  Quality: <strong>{{ thumbQuality }}%</strong>
                </label>
                <input
                  type="range" min="40" max="95" step="1"
                  v-model.number="thumbQuality"
                  class="thumb-slider"
                  @input="updateThumbPreview"
                />
              </div>

              <!-- Before / After preview -->
              <div class="thumb-preview-row">
                <div class="thumb-preview-box">
                  <div class="thumb-preview-label">Reference (full size)</div>
                  <img
                    :src="THUMB_REF_URL"
                    class="thumb-preview-img"
                    ref="thumbRefImg"
                    @load="updateThumbPreview"
                    alt="Dixie portrait reference"
                  />
                  <div class="thumb-preview-size">{{ thumbRefSize }}</div>
                </div>
                <div class="thumb-preview-box">
                  <div class="thumb-preview-label">Thumbnail at {{ thumbQuality }}%</div>
                  <canvas ref="thumbCanvas" class="thumb-preview-img"></canvas>
                  <div class="thumb-preview-size" :class="thumbOutSize < 50 ? 'size-good' : 'size-warn'">
                    {{ thumbOutSize }} KB
                  </div>
                </div>
              </div>

              <!-- Progress / status -->
              <div v-if="thumbRegenState.running" class="thumb-progress">
                <div class="thumb-progress-bar">
                  <div class="thumb-progress-fill" :style="{ width: thumbRegenState.pct + '%' }"></div>
                </div>
                <div class="thumb-progress-text">
                  {{ thumbRegenState.done }} / {{ thumbRegenState.total }} — {{ thumbRegenState.current }}
                </div>
              </div>
              <div v-else-if="thumbRegenState.done > 0 && !thumbRegenState.running" class="thumb-done">
                ✅ {{ thumbRegenState.done }} thumbnails regenerated at {{ thumbQuality }}% quality.
              </div>
              <div v-if="thumbRegenState.error" class="thumb-error">{{ thumbRegenState.error }}</div>

              <!-- Action button -->
              <button
                class="thumb-regen-btn"
                :disabled="thumbRegenState.running"
                @click="regenAllThumbnails"
              >
                {{ thumbRegenState.running ? 'Regenerating…' : `Regenerate All Thumbnails (${artList.length})` }}
              </button>
            </div>
          </div>
        </section>

        <!-- Discord -->
        <section class="settings-section">
          <h3 class="settings-section-title">Discord</h3>
          <div class="settings-group">
            <div class="settings-row">
              <div class="settings-row-info">
                <span class="settings-row-label">Ping Discord Bot</span>
                <span class="settings-row-desc">Send a test ping to verify the Discord webhook is configured and working.</span>
              </div>
              <button
                class="ping-btn"
                :class="discordPingState"
                :disabled="discordPingState === 'loading'"
                @click="pingDiscordBot"
              >
                <span v-if="discordPingState === 'idle'">Ping</span>
                <span v-else-if="discordPingState === 'loading'">Pinging…</span>
                <span v-else-if="discordPingState === 'success'">Sent!</span>
                <span v-else>Failed</span>
              </button>
            </div>
          </div>
        </section>

      </div>

      </div>
    </main>
  </div>

  <!-- ═══ LIGHTBOX ══════════════════════════════════════════════════════════ -->
  <Teleport to="body">
    <div v-if="lightbox.open" class="lightbox-overlay" @click.self="closeLightbox">
      <button class="lightbox-close" @click="closeLightbox">✕</button>
      <button class="lightbox-nav lightbox-prev" @click="lightboxPrev" :disabled="lightbox.index === 0">‹</button>
      <div class="lightbox-img-wrap">
        <img :src="imageUrl(lightbox.images[lightbox.index])" class="lightbox-img" alt="Reference image" />
        <div class="lightbox-counter">{{ lightbox.index + 1 }} / {{ lightbox.images.length }}</div>
        <button @click="downloadSingle(lightbox.images[lightbox.index])" class="lightbox-download-btn">⬇ Download</button>
      </div>
      <button class="lightbox-nav lightbox-next" @click="lightboxNext" :disabled="lightbox.index === lightbox.images.length - 1">›</button>
    </div>
  </Teleport>

  <!-- ═══ ARTWORK SEND MODAL ═══════════════════════════════════════════════ -->
  <Teleport to="body">
    <div v-if="artworkPickerCommission" class="email-preview-overlay" @click.self="closeArtworkPicker">
      <div class="artwork-send-modal">
        <div class="artwork-send-header">
          <span>✉ Send Artwork — #{{ artworkPickerCommission.id }} ({{ artworkPickerCommission.name }})</span>
          <button class="email-preview-close" @click="closeArtworkPicker">✕</button>
        </div>
        <p class="artwork-send-meta">To: <strong>{{ artworkPickerCommission.email }}</strong></p>

        <label class="artwork-drop-zone" :class="{ 'has-file': artworkFile }">
          <input type="file" accept="image/*" @change="onArtworkFileChange" :disabled="sendingArtwork" style="display:none" />
          <template v-if="!artworkFile">
            <span class="artwork-drop-icon">🖼️</span>
            <span class="artwork-drop-label">Click to choose an image file</span>
            <span class="artwork-drop-sub">PNG, JPG, WebP, GIF</span>
          </template>
          <template v-else>
            <img :src="artworkPreviewUrl" class="artwork-preview-img" alt="Preview" />
            <span class="artwork-drop-label change-label">{{ artworkFile.name }}</span>
            <span class="artwork-drop-sub">Click to choose a different file</span>
          </template>
        </label>

        <div class="artwork-send-actions">
          <button class="qa-btn confirm-cancel" @click="closeArtworkPicker" :disabled="sendingArtwork">Cancel</button>
          <button class="qa-btn artwork send-confirm" @click="sendArtworkEmail" :disabled="!artworkFile || sendingArtwork">
            {{ sendingArtwork ? 'Sending…' : '✉ Send to Client' }}
          </button>
        </div>
      </div>
    </div>
  </Teleport>

  <!-- ═══ EMAIL PREVIEW MODAL ══════════════════════════════════════════════ -->
  <Teleport to="body">
    <div v-if="sentEmailPreview" class="email-preview-overlay" @click.self="closeSentEmailPreview">
      <div class="email-preview-modal">
        <div class="email-preview-header">
          <span>✉ {{ emailEntryKey(sentEmailPreview.entry).startsWith('artwork_') ? ('Artwork: ' + (sentEmailPreview.entry.filename || 'file')) : (EMAIL_LABEL[emailEntryKey(sentEmailPreview.entry)] || emailEntryKey(sentEmailPreview.entry)) }} — #{{ sentEmailPreview.commission.id }}</span>
          <button class="email-preview-close" @click="closeSentEmailPreview">✕</button>
        </div>
        <div class="email-preview-meta">
          <span>To: <strong>{{ sentEmailPreview.commission.email }}</strong></span>
          <span>Subject: {{ emailEntryKey(sentEmailPreview.entry).startsWith('artwork_') ? `Slogoc : Commission #${sentEmailPreview.commission.id} - Final Image` : `Re: Commission Request Received — #${sentEmailPreview.commission.id}` }}</span>
          <span v-if="typeof sentEmailPreview.entry === 'object' && sentEmailPreview.entry.sentAt">
            Sent: <strong>{{ parseUTC(sentEmailPreview.entry.sentAt).toLocaleString() }}</strong>
          </span>
          <span v-if="typeof sentEmailPreview.entry === 'object' && sentEmailPreview.entry.filename">
            File: <strong>{{ sentEmailPreview.entry.filename }}</strong>
          </span>
          <span v-if="typeof sentEmailPreview.entry === 'object' && sentEmailPreview.entry.budget">
            Price at send time: <strong style="color:#aaaaff">{{ sentEmailPreview.entry.budget }}</strong>
          </span>
        </div>
        <iframe
          class="email-preview-frame"
          :srcdoc="buildEmailHtml(sentEmailPreview.commission, sentEmailPreview.entry)"
          sandbox="allow-same-origin"
          title="Email preview"
        ></iframe>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
/* ═══ Shell layout ══════════════════════════════════════════ */
.admin-shell {
  display: flex;
  min-height: 100vh;
  background: var(--bg-dark);
}

/* ═══ Sidebar ═══════════════════════════════════════════════ */
.admin-sidebar {
  width: 210px;
  flex-shrink: 0;
  background: var(--bg-panel);
  border-right: 1px solid rgba(94,64,156,0.35);
  display: flex;
  flex-direction: column;
  position: sticky;
  top: 0;
  height: 100vh;
  overflow-y: auto;
  backdrop-filter: blur(12px);
}

.sidebar-brand {
  display: flex;
  align-items: center;
  gap: 0.7rem;
  padding: 1.4rem 1.2rem 1rem;
  border-bottom: 1px solid rgba(94,64,156,0.25);
}

.sidebar-gem {
  font-size: 1.4rem;
  color: var(--accent-light);
  line-height: 1;
  filter: drop-shadow(0 0 6px rgba(243,234,255,0.5));
  flex-shrink: 0;
}

.sidebar-brand-text {
  display: flex;
  flex-direction: column;
  gap: 0.1rem;
  min-width: 0;
}

.sidebar-title {
  font-size: 0.95rem;
  font-weight: 700;
  color: #fff;
  letter-spacing: 0.02em;
}

.sidebar-subtitle {
  font-size: 0.68rem;
  color: rgba(255,255,255,0.35);
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

/* Passcode field */
.sidebar-passcode {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.8rem 1rem;
  margin: 0.8rem 0.8rem 0;
  background: rgba(0,0,0,0.2);
  border: 1px solid rgba(94,64,156,0.3);
  border-radius: 8px;
}

.passcode-icon {
  color: rgba(255,255,255,0.3);
  flex-shrink: 0;
}

.sidebar-passcode-input {
  background: none;
  border: none;
  outline: none;
  color: var(--accent-light);
  font-size: 0.82rem;
  width: 100%;
  font-family: monospace;
  letter-spacing: 0.1em;
}
.sidebar-passcode-input::placeholder {
  color: rgba(255,255,255,0.2);
  font-family: inherit;
  letter-spacing: normal;
}

/* Nav */
.sidebar-nav {
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
  padding: 1rem 0.6rem;
  flex: 1;
}

.nav-item {
  display: flex;
  align-items: center;
  gap: 0.7rem;
  padding: 0.6rem 0.8rem;
  border-radius: 8px;
  border: 1px solid transparent;
  background: transparent;
  color: rgba(255,255,255,0.45);
  font-size: 0.88rem;
  font-weight: 500;
  cursor: pointer;
  text-align: left;
  width: 100%;
  transition: background 0.15s, color 0.15s, border-color 0.15s;
  position: relative;
}

.nav-item:hover:not(.active) {
  background: rgba(255,255,255,0.05);
  color: rgba(255,255,255,0.75);
}

.nav-item.active {
  background: rgba(94,64,156,0.22);
  border-color: rgba(94,64,156,0.5);
  color: var(--accent-light);
  box-shadow: inset 0 0 0 1px rgba(243,234,255,0.06);
}

.nav-item.active::before {
  content: '';
  position: absolute;
  left: -7px;
  top: 50%;
  transform: translateY(-50%);
  width: 3px;
  height: 60%;
  background: var(--accent-light);
  border-radius: 0 2px 2px 0;
  box-shadow: 0 0 8px rgba(243,234,255,0.6);
}

.nav-icon {
  width: 16px;
  height: 16px;
  flex-shrink: 0;
  opacity: 0.8;
}
.nav-item.active .nav-icon { opacity: 1; }

.nav-label { flex: 1; }

.nav-badge {
  font-size: 0.68rem;
  font-weight: 700;
  padding: 0.1rem 0.4rem;
  border-radius: 8px;
  background: rgba(255,255,255,0.1);
  color: #aaa;
  min-width: 18px;
  text-align: center;
}
.nav-badge.urgent {
  background: rgba(212,115,23,0.25);
  color: #f0a040;
}
.nav-badge.muted {
  background: rgba(255,255,255,0.06);
  color: #666;
}

/* ═══ Main area ═════════════════════════════════════════════ */
.admin-main {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-width: 0;
  overflow-x: hidden;
}

.admin-topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  padding: 1.5rem 2rem 0;
  border-bottom: 1px solid rgba(94,64,156,0.2);
  margin-bottom: 0;
  background: linear-gradient(180deg, rgba(29,20,78,0.5) 0%, transparent 100%);
}

.topbar-title {
  flex: 1;
  margin: 0 0 1rem;
  font-size: 1.4rem;
  font-weight: 700;
  color: #fff;
  letter-spacing: -0.01em;
}

.pwa-status-desktop {
  margin-bottom: 1rem;
}

.pwa-status-mobile {
  display: none;
}

.admin-content { padding: 2rem; }

/* Mobile shell — hidden on desktop/tablet-wide */
.admin-mobile-topbar,
.admin-mobile-bottomnav {
  display: none;
}

.admin-mobile-topbar {
  flex-direction: column;
  flex-shrink: 0;
  background: var(--bg-panel);
  border-bottom: 1px solid rgba(94, 64, 156, 0.35);
  backdrop-filter: blur(12px);
  z-index: 90;
}

.mobile-topbar-row {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.65rem 1rem;
  min-height: 44px;
}

.mobile-topbar-brand {
  display: flex;
  align-items: center;
  gap: 0.35rem;
  flex-shrink: 0;
}

.mobile-brand-label {
  font-size: 0.85rem;
  font-weight: 700;
  color: #fff;
}

.mobile-section-title {
  flex: 1;
  margin: 0;
  font-size: 0.95rem;
  font-weight: 600;
  color: var(--accent-light);
  text-align: center;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  min-width: 0;
}

.mobile-passcode-toggle {
  display: flex;
  align-items: center;
  justify-content: center;
  min-width: 44px;
  min-height: 44px;
  padding: 0;
  background: rgba(0, 0, 0, 0.2);
  border: 1px solid rgba(94, 64, 156, 0.35);
  border-radius: 8px;
  color: rgba(255, 255, 255, 0.45);
  cursor: pointer;
  flex-shrink: 0;
  transition: color 0.15s, border-color 0.15s, background 0.15s;
}

.mobile-passcode-toggle.open,
.mobile-passcode-toggle:hover {
  color: var(--accent-light);
  border-color: rgba(94, 64, 156, 0.55);
  background: rgba(94, 64, 156, 0.15);
}

.mobile-passcode-row {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0 1rem 0.75rem;
}

.mobile-passcode-input {
  flex: 1;
  min-width: 0;
}

.admin-mobile-bottomnav {
  position: fixed;
  bottom: 0;
  left: 0;
  right: 0;
  z-index: 100;
  flex-direction: row;
  align-items: stretch;
  justify-content: space-around;
  background: var(--bg-panel);
  border-top: 1px solid rgba(94, 64, 156, 0.4);
  padding-bottom: env(safe-area-inset-bottom, 0);
  backdrop-filter: blur(16px);
  box-shadow: 0 -4px 24px rgba(0, 0, 0, 0.35);
}

.mobile-nav-btn {
  position: relative;
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.15rem;
  min-height: 56px;
  padding: 0.35rem 0.2rem;
  background: none;
  border: none;
  color: rgba(255, 255, 255, 0.5);
  cursor: pointer;
  transition: color 0.15s, background 0.15s;
}

.mobile-nav-btn.active {
  color: var(--accent-light);
  background: rgba(94, 64, 156, 0.18);
  box-shadow: inset 0 2px 0 var(--accent-light);
}

.mobile-nav-icon {
  width: 20px;
  height: 20px;
  flex-shrink: 0;
}

.mobile-nav-label {
  font-size: 0.58rem;
  font-weight: 600;
  letter-spacing: 0.02em;
  line-height: 1.1;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.mobile-nav-badge {
  position: absolute;
  top: 4px;
  right: calc(50% - 22px);
  font-size: 0.6rem;
  font-weight: 700;
  padding: 0.05rem 0.35rem;
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.12);
  color: #aaa;
  min-width: 16px;
  text-align: center;
  line-height: 1.3;
}

.mobile-nav-badge.urgent {
  background: rgba(212, 115, 23, 0.35);
  color: #f0a040;
}

.admin-mobile-more-backdrop {
  position: fixed;
  inset: 0;
  z-index: 200;
  background: rgba(0, 0, 0, 0.55);
  backdrop-filter: blur(4px);
  display: flex;
  align-items: flex-end;
  justify-content: center;
  animation: mobile-more-fade 0.2s ease;
}

@keyframes mobile-more-fade {
  from { opacity: 0; }
  to { opacity: 1; }
}

.admin-mobile-more-sheet {
  width: 100%;
  max-width: 480px;
  max-height: min(70dvh, 520px);
  overflow-y: auto;
  background: var(--bg-panel);
  border: 1px solid rgba(94, 64, 156, 0.45);
  border-radius: 16px 16px 0 0;
  padding: 0 0 calc(1rem + env(safe-area-inset-bottom, 0));
  animation: mobile-more-slide 0.25s ease;
  transition: transform 0.2s ease;
  will-change: transform;
}

@keyframes mobile-more-slide {
  from { transform: translateY(100%); }
  to { transform: translateY(0); }
}

.mobile-more-drag-zone {
  touch-action: none;
  cursor: grab;
  flex-shrink: 0;
}

.mobile-more-handle {
  width: 40px;
  height: 5px;
  margin: 0.5rem auto 0.5rem;
  background: rgba(255, 255, 255, 0.28);
  border-radius: 3px;
}

.mobile-more-heading {
  margin: 0 1rem 0.5rem;
  font-size: 0.75rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: rgba(255, 255, 255, 0.35);
}

.mobile-more-item {
  display: flex;
  align-items: center;
  gap: 0.85rem;
  width: 100%;
  min-height: 48px;
  padding: 0.75rem 1.25rem;
  background: none;
  border: none;
  border-bottom: 1px solid rgba(94, 64, 156, 0.15);
  color: rgba(255, 255, 255, 0.85);
  font-size: 1rem;
  cursor: pointer;
  text-align: left;
  transition: background 0.15s;
}

.mobile-more-item:last-child {
  border-bottom: none;
}

.mobile-more-item:hover {
  background: rgba(94, 64, 156, 0.12);
}

.mobile-more-item.active {
  background: rgba(94, 64, 156, 0.22);
  color: var(--accent-light);
}

.mobile-more-icon {
  width: 20px;
  height: 20px;
  flex-shrink: 0;
  opacity: 0.85;
}

.mobile-more-item.active .mobile-more-icon {
  opacity: 1;
}

.mobile-more-label {
  flex: 1;
}

.mobile-more-badge {
  font-size: 0.75rem;
  font-weight: 700;
  padding: 0.15rem 0.5rem;
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.1);
  color: #aaa;
}

.mobile-more-badge.muted {
  color: #666;
}

.admin-form { display: flex; flex-direction: column; gap: 1.2rem; margin-bottom: 2.5rem; }
.admin-form h3 { margin: 0; color: rgba(255,255,255,0.9); }

.form-group { display: flex; flex-direction: column; gap: 0.4rem; }
.form-group label { color: #bbb; font-weight: bold; font-size: 0.9rem; }
.form-group input[type="text"],
.form-group textarea {
  background: var(--bg-lighter); border: 1px solid var(--bg-lighter); color: #fff;
  padding: 0.7rem; border-radius: 6px; font-family: inherit;
}
.form-group input[type="file"] {
  background: var(--bg-lighter); padding: 0.8rem; border-radius: 6px;
  border: 1px dashed #666; color: #fff; cursor: pointer;
}

.preview-box {
  display: flex; flex-direction: column; gap: 0.4rem;
}
.preview-box img {
  max-height: 220px; max-width: 100%; border-radius: 6px;
  object-fit: contain; border: 1px solid var(--accent-base); background: #222;
}
.preview-label { font-size: 0.8rem; color: #888; }

.submit-btn {
  background: var(--accent-light); color: #111; border: none;
  padding: 0.8rem 1.5rem; border-radius: 6px;
  font-size: 1rem; font-weight: bold; cursor: pointer;
  align-self: flex-start; transition: background 0.2s;
}
.submit-btn:hover { background: #8888ff; }
.submit-btn:disabled { background: var(--bg-lighter); color: #888; cursor: not-allowed; }

/* ─── Section headers ────────────────────────────────────── */
.section-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 1rem;
}
.section-header h3 { margin: 0; color: rgba(255,255,255,0.9); }

.section-header-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
}
.section-header-row h3 { margin: 0; color: rgba(255,255,255,0.9); }

/* ─── Preview toggle ─────────────────────────────────────── */
.preview-toggle {
  background: rgba(140,120,255,0.12);
  color: var(--accent-light);
  border: 1px solid var(--accent-base);
  padding: 0.35rem 0.9rem;
  border-radius: 20px;
  font-size: 0.85rem;
  cursor: pointer;
  transition: background 0.2s;
  white-space: nowrap;
}
.preview-toggle:hover { background: rgba(140,120,255,0.22); }

.markdown-preview {
  background: var(--bg-lighter);
  border: 1px solid var(--bg-lighter);
  color: #ddd;
  padding: 0.7rem;
  border-radius: 6px;
  font-family: inherit;
  min-height: 160px;
  line-height: 1.6;
}
.markdown-preview :deep(h1),
.markdown-preview :deep(h2),
.markdown-preview :deep(h3) { color: var(--accent-light); }
.markdown-preview :deep(a) { color: var(--accent-light); }
.markdown-preview :deep(code) { background: #2a2a3a; padding: 0.1rem 0.3rem; border-radius: 3px; }

/* ─── List toolbar ───────────────────────────────────────── */
.list-toolbar {
  display: flex;
  align-items: center;
  gap: 0.8rem;
  margin-bottom: 1rem;
  flex-wrap: wrap;
}

.search-input {
  flex: 1;
  min-width: 160px;
  background: var(--bg-lighter);
  border: 1px solid var(--bg-lighter);
  color: #fff;
  padding: 0.5rem 0.8rem;
  border-radius: 20px;
  font-size: 0.9rem;
  font-family: inherit;
  outline: none;
  transition: border-color 0.2s;
}
.search-input:focus { border-color: var(--accent-base); }
.search-input::placeholder { color: #666; }

.commission-search {
  display: block;
  width: 100%;
  box-sizing: border-box;
  margin-bottom: 1rem;
}

.view-toggle {
  display: flex;
  gap: 0.3rem;
  flex-shrink: 0;
}
.view-toggle button {
  background: rgba(255,255,255,0.05);
  color: #888;
  border: 1px solid transparent;
  border-radius: 6px;
  padding: 0.4rem 0.7rem;
  font-size: 0.82rem;
  cursor: pointer;
  transition: all 0.15s;
}
.view-toggle button.active {
  background: rgba(140,120,255,0.18);
  color: var(--accent-light);
  border-color: var(--accent-base);
}
.view-toggle button:hover:not(.active) { background: rgba(255,255,255,0.1); color: #ccc; }

/* ─── Art grid ───────────────────────────────────────────── */
.art-grid-admin {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
  gap: 0.8rem;
  margin-bottom: 1rem;
}

.art-grid-card {
  border-radius: 8px;
  overflow: hidden;
  background: var(--bg-panel);
  border: 1px solid #444;
  display: flex;
  flex-direction: column;
}

.art-grid-img-wrap {
  position: relative;
  aspect-ratio: 1;
  cursor: pointer;
  overflow: hidden;
  background: var(--bg-lighter);
}
.art-grid-img-wrap img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
  transition: transform 0.2s;
}
.art-grid-img-wrap:hover img { transform: scale(1.04); }

.art-grid-overlay {
  position: absolute;
  inset: 0;
  background: rgba(0,0,0,0.72);
  opacity: 0;
  transition: opacity 0.2s;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  gap: 0.2rem;
  padding: 0.6rem;
  text-align: left;
}
.art-grid-img-wrap:hover .art-grid-overlay { opacity: 1; }

.grid-overlay-title {
  color: #fff;
  font-size: 0.78rem;
  font-weight: bold;
  word-break: break-word;
  line-height: 1.3;
}
.grid-overlay-caption {
  color: #ccc;
  font-size: 0.72rem;
  word-break: break-word;
  line-height: 1.2;
}
.grid-overlay-meta {
  color: #aaaaff;
  font-size: 0.68rem;
}
.grid-overlay-tags {
  color: #888;
  font-size: 0.68rem;
  word-break: break-word;
}

.art-grid-card-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0.35rem 0.5rem;
  gap: 0.4rem;
  border-top: 1px solid #333;
  min-height: 32px;
}
.grid-card-title {
  color: #aaa;
  font-size: 0.75rem;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  flex: 1;
}

.delete-btn-sm {
  background: rgba(180,30,30,0.8);
  border: none;
  border-radius: 5px;
  padding: 0.25rem 0.5rem;
  font-size: 0.85rem;
  cursor: pointer;
  transition: background 0.15s;
}
.delete-btn-sm:hover { background: rgba(220,40,40,0.9); }

/* ─── Lists ─────────────────────────────────────────────── */
.list-section { border-top: 1px solid rgba(94,64,156,0.35); padding-top: 2rem; }
.list-section h3 { margin: 0 0 1rem; color: rgba(255,255,255,0.9); }

.list-item {
  display: flex; align-items: center; gap: 1rem;
  background: var(--bg-panel); border: 1px solid var(--accent-base); border-radius: 8px;
  padding: 0.8rem 1rem; margin-bottom: 0.8rem;
}
.art-list-item { align-items: flex-start; }

.thumb {
  width: 70px; height: 70px; object-fit: cover;
  border-radius: 4px; flex-shrink: 0; background: var(--bg-lighter);
}

.list-item-info {
  flex: 1; display: flex; flex-direction: column; gap: 0.25rem; min-width: 0;
}
.list-item-title { color: #ddd; font-weight: bold; font-size: 0.95rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.list-item-meta { font-size: 0.78rem; color: #888; }
.content-preview { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

.delete-btn {
  background: #5a1f1f; color: #ffaaaa; border: 1px solid #7a2f2f;
  padding: 0.4rem 0.8rem; border-radius: 6px; cursor: pointer;
  font-size: 0.85rem; white-space: nowrap; flex-shrink: 0;
  transition: background 0.2s;
}
.delete-btn:hover { background: #8a2f2f; }

.dl-btn {
  background: #1a3a2a; color: #88ddaa; border: 1px solid #2a5a3a;
  padding: 0.4rem 0.8rem; border-radius: 6px; cursor: pointer;
  font-size: 0.8rem; white-space: nowrap; flex-shrink: 0;
  transition: background 0.2s;
}
.dl-btn:hover { background: #2a5a3a; }

.dl-all-btn {
  background: #1a3a2a; color: #88ddaa; border: 1px solid #2a5a3a;
  padding: 0.4rem 0.9rem; border-radius: 6px; cursor: pointer;
  font-size: 0.85rem; white-space: nowrap;
  transition: background 0.2s;
}
.dl-all-btn:hover { background: #2a5a3a; }

.replace-btn {
  background: #2a2a1a; color: #ddcc88; border: 1px solid #5a5a2a;
  padding: 0.4rem 0.8rem; border-radius: 6px; cursor: pointer;
  font-size: 0.85rem; white-space: nowrap; flex-shrink: 0;
  transition: background 0.2s;
}
.replace-btn:hover { background: #4a4a1a; }

.replace-panel {
  background: var(--bg-panel);
  border: 1px solid #5a5a2a;
  border-radius: 8px;
  padding: 0.75rem;
  margin-top: 0.5rem;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}
.replace-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 0.9rem;
}

.error-msg { color: #ff8888; }
.item-btns {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
  flex-shrink: 0;
}

.edit-btn {
  background: #2a2a4a;
  border: 1px solid #44448a;
  padding: 0.4rem 0.6rem;
  border-radius: 6px;
  cursor: pointer;
  font-size: 1rem;
  line-height: 1;
  transition: background 0.2s;
}
.edit-btn:hover { background: #3a3a7a; }

.edit-input {
  background: var(--bg-panel);
  border: 1px solid #666;
  color: #fff;
  padding: 0.4rem 0.6rem;
  border-radius: 4px;
  font-size: 0.85rem;
  width: 100%;
  box-sizing: border-box;
}

/* ─── Tag Chip Input ─────────────────────────────────────────────────────── */
.chip-input-wrap {
  position: relative;
  z-index: 1;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.3rem;
  min-height: 38px;
  padding: 0.3rem 0.5rem;
  background: var(--bg-panel);
  border: 1px solid #666;
  border-radius: 4px;
  cursor: text;
  transition: border-color 0.2s;
  width: 100%;
  box-sizing: border-box;
}
.chip-input-wrap:focus-within { border-color: var(--accent-light); }
.chip-input-wrap.disabled { opacity: 0.5; pointer-events: none; }

.tag-chip {
  display: inline-flex;
  align-items: center;
  gap: 0.2rem;
  background: rgba(140, 99, 197, 0.2);
  border: 1px solid var(--accent-base);
  color: var(--accent-light);
  border-radius: 12px;
  padding: 0.15rem 0.45rem;
  font-size: 0.78rem;
  white-space: nowrap;
  user-select: none;
}

.chip-remove {
  background: none;
  border: none;
  color: var(--accent-light);
  cursor: pointer;
  padding: 0 0 0 0.1rem;
  font-size: 1rem;
  line-height: 1;
  opacity: 0.6;
  display: flex;
  align-items: center;
}
.chip-remove:hover { opacity: 1; color: #ff8888; }

.chip-text-input {
  background: none;
  border: none;
  outline: none;
  color: #fff;
  font-size: 0.85rem;
  min-width: 90px;
  flex: 1;
  padding: 0.1rem 0;
}
.chip-text-input::placeholder { color: rgba(255,255,255,0.3); }

.tag-ac-dropdown {
  position: absolute;
  top: 100%;
  left: 0;
  right: 0;
  background: #2a2a3a;
  border: 1px solid var(--accent-base);
  border-top: none;
  border-radius: 0 0 6px 6px;
  z-index: 500;
  max-height: 200px;
  overflow-y: auto;
}

.tag-ac-item {
  padding: 0.38rem 0.75rem;
  color: var(--accent-light);
  font-size: 0.85rem;
  cursor: pointer;
  transition: background 0.1s;
}
.tag-ac-item:hover,
.tag-ac-item.active {
  background: #3a3a5a;
  color: #fff;
}

.edit-actions { display: flex; gap: 0.5rem; margin-top: 0.2rem; }

.save-btn {
  background: #2a4a2a; color: #aaffaa;
  border: 1px solid #3a7a3a;
  padding: 0.35rem 0.8rem; border-radius: 5px;
  cursor: pointer; font-size: 0.85rem;
  transition: background 0.2s;
}
.save-btn:hover { background: #3a7a3a; }

.cancel-btn {
  background: #3a3a3a; color: var(--accent-light);
  border: 1px solid var(--bg-lighter);
  padding: 0.35rem 0.8rem; border-radius: 5px;
  cursor: pointer; font-size: 0.85rem;
  transition: background 0.2s;
}
.upload-section { margin-bottom: 2.5rem; }
.upload-section h3 { margin: 0 0 1.2rem; color: rgba(255,255,255,0.9); }

.staging-area { margin-top: 1.2rem; border: 1px solid var(--accent-base); border-radius: 8px; overflow: visible; }

.staging-header {
  display: flex; align-items: center; justify-content: space-between;
  padding: 0.8rem 1rem; background: var(--bg-panel); border-bottom: 1px solid var(--accent-base);
}
.staging-count { color: var(--accent-light); font-size: 0.9rem; }

.staged-item {
  display: flex; align-items: flex-start; gap: 1rem;
  padding: 0.8rem 1rem; border-bottom: 1px solid var(--bg-lighter);
  position: relative; z-index: 0;
}
.staged-item:last-child { border-bottom: none; }
.staged-item:focus-within { z-index: 10; }

.staged-thumb-wrap {
  position: relative; flex-shrink: 0;
}
.staged-thumb {
  width: 80px; height: 80px; object-fit: cover;
  border-radius: 4px; background: var(--bg-lighter); display: block;
}

.staged-info {
  flex: 1; display: flex; flex-direction: column; gap: 0.4rem; min-width: 0;
}
.staged-filename { font-size: 0.8rem; color: #888; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.staged-error   { font-size: 0.78rem; color: #ff8888; }

.wm-applied-badge {
  position: absolute; bottom: 3px; right: 3px;
  background: rgba(102,85,204,0.85); color: #fff;
  font-size: 0.6rem; font-weight: bold; padding: 1px 4px;
  border-radius: 3px; letter-spacing: 0.05em;
}
.gif-badge { background: rgba(40,160,80,0.9); }
.vid-badge { background: rgba(220,80,40,0.9); }

/* Media type badge for existing artworks (grid + list) */
.thumb-wrap { position: relative; flex-shrink: 0; width: 70px; height: 70px; }
.media-type-badge {
  position: absolute; top: 4px; left: 4px;
  background: rgba(220,80,40,0.9); color: #fff;
  font-size: 0.6rem; font-weight: bold;
  padding: 2px 5px; border-radius: 3px;
  letter-spacing: 0.05em;
  pointer-events: none;
  z-index: 2;
}
.media-type-badge.gif-badge { background: rgba(40,160,80,0.9); }
.art-grid-img-wrap { position: relative; }

/* Watermark controls panel */
.wm-controls { display: flex; flex-direction: column; gap: 0.4rem; }

.wm-status-row {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  flex-wrap: wrap;
}
.wm-status-label {
  font-size: 0.75rem;
  padding: 0.2rem 0.5rem;
  border-radius: 4px;
}
.wm-status-label.applied  { background: rgba(40,180,80,0.15); color: #66dd88; border: 1px solid rgba(40,180,80,0.3); }
.wm-status-label.rendering { background: rgba(100,100,180,0.15); color: #aaaaff; border: 1px solid rgba(100,100,180,0.3); }
.wm-status-label.error    { background: rgba(180,40,40,0.15); color: #ff8888; border: 1px solid rgba(180,40,40,0.3); }
.wm-status-label.pending  { background: rgba(120,100,30,0.15); color: #ccbb66; border: 1px solid rgba(120,100,30,0.3); }
.wm-status-label.warning  { background: rgba(220,140,30,0.15); color: #ffbb55; border: 1px solid rgba(220,140,30,0.35); cursor: help; }

.transcode-btn {
  background: rgba(220,140,30,0.2);
  color: #ffbb55;
  border: 1px solid rgba(220,140,30,0.5);
  border-radius: 4px;
  padding: 0.25rem 0.7rem;
  font-size: 0.78rem;
  cursor: pointer;
  font-weight: bold;
  transition: background 0.15s;
}
.transcode-btn:hover { background: rgba(220,140,30,0.35); }
.transcode-btn:disabled { opacity: 0.5; cursor: not-allowed; }

.transcode-progress {
  width: 100%;
  height: 4px;
  background: rgba(255,255,255,0.08);
  border-radius: 2px;
  overflow: hidden;
  margin-top: 0.3rem;
}
.transcode-progress-bar {
  height: 100%;
  background: linear-gradient(90deg, #6655cc, #aaaaff);
  transition: width 0.3s ease-out;
}

.wm-toggle-btn {
  align-self: flex-start;
  background: rgba(102,85,204,0.12);
  border: 1px solid rgba(102,85,204,0.35);
  color: #aa99ff;
  border-radius: 5px;
  font-size: 0.75rem;
  padding: 0.25rem 0.65rem;
  cursor: pointer;
  transition: background 0.15s;
}
.wm-toggle-btn:hover:not(:disabled) { background: rgba(102,85,204,0.22); }
.wm-toggle-btn.active { background: rgba(102,85,204,0.25); border-color: #6655cc; }
.wm-toggle-btn:disabled { opacity: 0.35; cursor: not-allowed; }

.wm-panel {
  background: rgba(0,0,0,0.25);
  border: 1px solid #333;
  border-radius: 6px;
  padding: 0.7rem 0.8rem;
  display: flex; flex-direction: column; gap: 0.45rem;
}
.wm-error { font-size: 0.75rem; color: #ff8888; }

.wm-row {
  display: flex; align-items: center; gap: 0.5rem;
}
.wm-row label {
  font-size: 0.72rem; color: #888;
  width: 56px; flex-shrink: 0;
}
.wm-row input[type="range"] {
  flex: 1; accent-color: #6655cc; cursor: pointer;
}
.wm-val {
  font-size: 0.72rem; color: #aaa;
  width: 36px; text-align: right; font-variant-numeric: tabular-nums;
}

.wm-actions { display: flex; gap: 0.5rem; margin-top: 0.2rem; }

.wm-preview-btn {
  flex: 1;
  background: #6655cc; color: #fff;
  border: none; border-radius: 5px;
  font-size: 0.75rem; font-weight: bold;
  padding: 0.35rem 0.6rem; cursor: pointer;
  transition: opacity 0.15s;
}
.wm-preview-btn:hover:not(:disabled) { opacity: 0.82; }
.wm-preview-btn:disabled { opacity: 0.35; cursor: not-allowed; }

.wm-reset-btn {
  background: transparent;
  border: 1px solid #444;
  color: #888;
  border-radius: 5px;
  font-size: 0.75rem;
  padding: 0.35rem 0.6rem;
  cursor: pointer;
}
.wm-reset-btn:hover { border-color: #888; color: #ccc; }

.staged-status {
  display: flex; flex-direction: column; align-items: flex-end;
  gap: 0.4rem; flex-shrink: 0;
}

.status-badge {
  font-size: 0.78rem; padding: 0.2rem 0.5rem;
  border-radius: 4px; white-space: nowrap;
}
.status-pending   { background: var(--bg-panel); color: var(--accent-light); }
.status-watermarking { background: #2a2a4a; color: var(--accent-light); }
.status-uploading { background: #2a3a2a; color: #88ff88; }
.status-done      { background: #1a3a1a; color: #44ff44; }
.status-error     { background: #3a1a1a; color: #ff8888; }

/* ─── Commissions Tab ───────────────────────────────── */
.commissions-toolbar {
  display: flex; justify-content: space-between; align-items: center;
  margin-bottom: 1rem; flex-wrap: wrap; gap: 1rem;
}
.commissions-toolbar h3 { margin: 0; color: rgba(255,255,255,0.9); }

.filter-bar {
  display: flex; align-items: center; gap: 0.6rem;
}
.filter-bar label { color: var(--accent-light); font-size: 0.9rem; }
.filter-bar select {
  background: var(--bg-lighter); border: 1px solid var(--bg-lighter); color: #fff;
  padding: 0.4rem 0.6rem; border-radius: 6px;
}

.refresh-btn {
  background: #2a2a4a; border: 1px solid #44448a; color: var(--accent-light);
  padding: 0.4rem 0.8rem; border-radius: 6px; cursor: pointer;
  font-size: 0.85rem; transition: background 0.2s;
}
.refresh-btn:hover { background: #3a3a7a; }
.refresh-btn:disabled { opacity: 0.5; cursor: not-allowed; }

.commissions-list { display: flex; flex-direction: column; gap: 0.6rem; }

.commission-card {
  background: var(--bg-panel); border: 1px solid var(--accent-base);
  border-radius: 8px; overflow: hidden;
}

.commission-header {
  display: flex; align-items: center; justify-content: space-between;
  padding: 0.8rem 1rem; cursor: pointer; transition: background 0.15s;
}
.commission-header:hover { background: var(--bg-lighter); }

.commission-summary {
  display: flex; align-items: center; gap: 0.8rem; flex-wrap: wrap;
  flex: 1; min-width: 0;
}

.commission-header-right {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  flex-shrink: 0;
}

.commission-badge {
  font-size: 0.75rem; font-weight: bold; padding: 0.2rem 0.6rem;
  border-radius: 4px; border: 1px solid; white-space: nowrap;
}

.commission-id {
  font-size: 0.75rem;
  font-weight: bold;
  color: #666;
  white-space: nowrap;
  flex-shrink: 0;
}

.commission-name { color: #ddd; font-weight: bold; font-size: 0.95rem; }
.commission-type-label { color: #888; font-size: 0.85rem; }
.commission-date { color: #666; font-size: 0.8rem; }

/* ─── Quick action buttons ───────────────────────────── */
.commission-quick-actions {
  display: flex;
  gap: 0.3rem;
  align-items: center;
}

.qa-btn {
  font-size: 0.75rem;
  font-weight: bold;
  padding: 0.25rem 0.55rem;
  border-radius: 12px;
  border: 1px solid;
  cursor: pointer;
  transition: background 0.15s, opacity 0.15s;
  white-space: nowrap;
}
.qa-btn:disabled { opacity: 0.4; cursor: not-allowed; }

.qa-btn.accept {
  background: rgba(40,160,40,0.18);
  color: #5ddd5d;
  border-color: rgba(40,160,40,0.4);
}
.qa-btn.accept:hover:not(:disabled) { background: rgba(40,160,40,0.3); }

/* Confirmation buttons */
.qa-confirm-label {
  font-size: 0.75rem;
  font-weight: bold;
  white-space: nowrap;
}
.qa-confirm-label.accept { color: #5ddd5d; }
.qa-confirm-label.deny   { color: #ff7777; }

.qa-btn.confirm-accept {
  background: rgba(40,160,40,0.25);
  color: #5ddd5d;
  border-color: rgba(40,160,40,0.6);
}
.qa-btn.confirm-accept:hover:not(:disabled) { background: rgba(40,160,40,0.4); }

.qa-btn.confirm-deny {
  background: rgba(200,40,40,0.25);
  color: #ff7777;
  border-color: rgba(200,40,40,0.6);
}
.qa-btn.confirm-deny:hover:not(:disabled) { background: rgba(200,40,40,0.4); }

.qa-btn.confirm-cancel {
  background: transparent;
  color: #888;
  border-color: #444;
}
.qa-btn.confirm-cancel:hover { color: #ccc; border-color: #666; }

.qa-divider {
  color: #444;
  margin: 0 0.15rem;
  user-select: none;
}

.qa-btn.decline {
  background: transparent;
  color: #888;
  border-color: #444;
}
.qa-btn.decline:hover:not(:disabled) { color: #ff7777; border-color: rgba(200,40,40,0.5); background: rgba(200,40,40,0.12); }


.qa-btn.undo {
  background: transparent;
  color: #aaa;
  border-color: #444;
  margin-left: 0.3rem;
  font-size: 0.7rem;
}
.qa-btn.undo:hover:not(:disabled) { color: #fff; border-color: #888; background: rgba(255,255,255,0.06); }

.qa-btn.progress {
  background: rgba(40,100,220,0.18);
  color: #6699ff;
  border-color: rgba(40,100,220,0.4);
}
.qa-btn.progress:hover:not(:disabled) { background: rgba(40,100,220,0.3); }

.qa-btn.complete {
  background: rgba(140,80,240,0.18);
  color: #cc88ff;
  border-color: rgba(140,80,240,0.4);
}
.qa-btn.complete:hover:not(:disabled) { background: rgba(140,80,240,0.3); }

.expand-arrow {
  color: #666; font-size: 1rem; transition: transform 0.2s;
}
.expand-arrow.expanded { transform: rotate(90deg); }

.commission-details {
  border-top: 1px solid var(--accent-base); padding: 1rem;
}

.detail-grid {
  display: flex; flex-direction: column; gap: 0.1rem; margin-bottom: 1.2rem;
}

.detail-row {
  display: flex; gap: 1rem; padding: 0.4rem 0;
  border-bottom: 1px solid var(--bg-lighter);
  align-items: center;
  flex-wrap: wrap;
}
.detail-row:last-child { border-bottom: none; }

.detail-label {
  color: #888; font-size: 0.82rem; min-width: 90px; flex-shrink: 0;
}
.detail-value {
  color: #ddd; font-size: 0.9rem; word-break: break-word; flex: 1;
}
.price-input {
  background: var(--bg-dark);
  border: 1px solid var(--bg-lighter);
  border-radius: 5px;
  color: #ddd;
  font-size: 0.9rem;
  padding: 0.25rem 0.5rem;
  width: 120px;
  font-family: inherit;
  outline: none;
}
.price-input:focus { border-color: var(--accent-light); }
.email-value { color: var(--accent-light); }
.desc-value { white-space: pre-wrap; }

/* ─── Email copy + reply ─────────────────────────────── */
.email-actions {
  display: flex;
  gap: 0.4rem;
  align-items: center;
  flex-shrink: 0;
}

.copy-btn {
  background: rgba(140,120,255,0.12);
  color: var(--accent-light);
  border: 1px solid var(--accent-base);
  padding: 0.2rem 0.55rem;
  border-radius: 10px;
  font-size: 0.75rem;
  cursor: pointer;
  transition: background 0.15s;
  white-space: nowrap;
}
.copy-btn:hover { background: rgba(140,120,255,0.22); }

.reply-btn {
  background: rgba(40,100,220,0.12);
  color: #6699ff;
  border: 1px solid rgba(40,100,220,0.35);
  padding: 0.2rem 0.55rem;
  border-radius: 10px;
  font-size: 0.75rem;
  cursor: pointer;
  text-decoration: none;
  transition: background 0.15s;
  white-space: nowrap;
}
.reply-btn:hover { background: rgba(40,100,220,0.22); }

.ref-link {
  display: block; color: #88aaff; font-size: 0.85rem;
  text-decoration: none; word-break: break-all;
}
.ref-link:hover { text-decoration: underline; }

.admin-controls {
  background: var(--bg-panel); border: 1px solid var(--accent-base); border-radius: 6px;
  padding: 1rem; display: flex; flex-direction: column; gap: 0.8rem;
}

.control-row {
  display: flex; flex-direction: column; gap: 0.3rem;
}
.control-row label { color: #bbb; font-weight: bold; font-size: 0.85rem; }
.control-row select,
.control-row textarea {
  background: var(--bg-lighter); border: 1px solid var(--bg-lighter); color: #fff;
  padding: 0.5rem; border-radius: 6px; font-family: inherit;
}

.commission-save { align-self: flex-start; }

.empty-msg { color: #888; padding: 1rem 0; }

/* ─── Reference Image Thumbnails ─────────────────────────── */
.ref-images {
  display: flex; flex-wrap: wrap; gap: 0.6rem;
  align-items: flex-end; margin-top: 0.3rem;
}

.ref-thumb {
  width: clamp(60px, 15vw, 80px);
  height: clamp(60px, 15vw, 80px);
  object-fit: cover;
  border-radius: 6px; border: 2px solid var(--bg-lighter);
  cursor: pointer; transition: border-color 0.15s, transform 0.15s;
  background: var(--bg-lighter);
}
.ref-thumb:hover { border-color: var(--accent-light); transform: scale(1.05); }

.download-all-btn {
  background: #2a2a4a; color: var(--accent-light);
  border: 1px solid #44448a; border-radius: 6px;
  padding: 0.4rem 0.8rem; font-size: 0.82rem;
  cursor: pointer; transition: background 0.2s; white-space: nowrap;
}
.download-all-btn:hover { background: #3a3a7a; }

/* ─── Email chips ────────────────────────────────────────── */
.sent-emails {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem;
}

.email-chip {
  background: rgba(100, 100, 200, 0.12);
  border: 1px solid rgba(100, 100, 200, 0.3);
  color: #aaaaff;
  border-radius: 20px;
  padding: 0.22rem 0.6rem;
  font-size: 0.78rem;
  cursor: pointer;
  transition: background 0.15s, border-color 0.15s, color 0.15s;
}

.email-chip:hover {
  background: rgba(100, 100, 200, 0.28);
  border-color: rgba(150, 150, 255, 0.6);
  color: #fff;
}

/* ─── Email preview modal ────────────────────────────────── */
.email-preview-overlay {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.78);
  z-index: 9999;
  display: flex;
  align-items: center;
  justify-content: center;
}

.email-preview-modal {
  background: #1e1e2e;
  border: 1px solid #3a3a5a;
  border-radius: 12px;
  width: min(640px, 95vw);
  max-height: 88vh;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  box-shadow: 0 8px 40px rgba(0, 0, 0, 0.6);
}

.email-preview-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0.85rem 1.2rem;
  border-bottom: 1px solid #2e2e4e;
  font-size: 0.88rem;
  font-weight: bold;
  color: #ddd;
}

.email-preview-close {
  background: none;
  border: none;
  color: #666;
  font-size: 1rem;
  cursor: pointer;
  padding: 0.2rem 0.4rem;
  border-radius: 4px;
  line-height: 1;
  transition: color 0.15s, background 0.15s;
}

.email-preview-close:hover {
  color: #fff;
  background: rgba(255, 255, 255, 0.08);
}

.email-preview-meta {
  display: flex;
  flex-direction: column;
  gap: 0.18rem;
  padding: 0.55rem 1.2rem;
  background: #161622;
  border-bottom: 1px solid #2a2a3a;
  font-size: 0.76rem;
  color: #666;
}

.email-preview-meta strong {
  color: #bbb;
}

.email-preview-frame {
  flex: 1;
  border: none;
  width: 100%;
  min-height: 420px;
  background: #1a1a1a;
}

/* ─── Lightbox ───────────────────────────────────────────── */
.lightbox-overlay {
  position: fixed; inset: 0; z-index: 9999;
  background: rgba(0,0,0,0.92);
  display: flex; align-items: center; justify-content: center;
  gap: 1rem;
}

.lightbox-img-wrap {
  display: flex; flex-direction: column; align-items: center; gap: 0.8rem;
  max-width: 85vw; max-height: 90vh;
}

.lightbox-img {
  max-width: 80vw; max-height: 80vh;
  object-fit: contain; border-radius: 6px;
  box-shadow: 0 0 40px rgba(0,0,0,0.8);
}

.lightbox-counter {
  color: var(--accent-light); font-size: 0.85rem;
}

.lightbox-close {
  position: fixed; top: 1.2rem; right: 1.5rem;
  background: var(--bg-lighter); color: #fff; border: none;
  border-radius: 50%; width: 40px; height: 40px;
  font-size: 1.2rem; cursor: pointer;
  display: flex; align-items: center; justify-content: center;
  transition: background 0.2s; z-index: 10000;
}
.lightbox-close:hover { background: var(--bg-lighter); }

.lightbox-nav {
  background: rgba(255,255,255,0.1); color: #fff; border: none;
  border-radius: 50%; width: 48px; height: 48px;
  font-size: 2rem; cursor: pointer; transition: background 0.2s;
  display: flex; align-items: center; justify-content: center;
  flex-shrink: 0;
}
.lightbox-nav:hover:not(:disabled) { background: rgba(255,255,255,0.2); }
.lightbox-nav:disabled { opacity: 0.2; cursor: default; }

.lightbox-download-btn {
  background: #2a2a4a; color: var(--accent-light);
  border: 1px solid #44448a; border-radius: 6px;
  padding: 0.5rem 1.2rem; font-size: 0.9rem;
  text-decoration: none; transition: background 0.2s;
}
.lightbox-download-btn:hover { background: #3a3a7a; }

/* ─── Blog Edit Form ─────────────────────────────────────── */
.blog-list-item { align-items: flex-start; flex-wrap: wrap; }
.blog-list-item.blog-pinned { border-color: var(--accent-light); background: rgba(140, 99, 197, 0.08); }

.pinned-tag { color: var(--accent-light); font-size: 0.75rem; margin-left: 0.4rem; }

.pin-btn {
  background: transparent;
  border: 1px solid var(--bg-lighter);
  border-radius: 6px;
  padding: 0.3rem 0.5rem;
  cursor: pointer;
  font-size: 1rem;
  opacity: 0.35;
  transition: opacity 0.15s, border-color 0.15s;
}
.pin-btn:hover { opacity: 0.7; }
.pin-btn.pin-active { opacity: 1; border-color: var(--accent-light); }

.blog-edit-form {
  width: 100%; display: flex; flex-direction: column; gap: 0.6rem;
  padding: 0.4rem 0;
}

.edit-textarea {
  background: var(--bg-panel); border: 1px solid #666; color: #fff;
  padding: 0.5rem 0.7rem; border-radius: 4px;
  font-size: 0.88rem; font-family: inherit;
  width: 100%; box-sizing: border-box; resize: vertical;
}

/* ─── Pipeline timeline ─────────────────────────────────── */
.pipeline-block {
  margin: 0.8rem 0 1rem;
  padding: 0.8rem 1rem;
  background: rgba(255,255,255,0.03);
  border: 1px solid var(--accent-base);
  border-radius: 8px;
}

.pipeline-label {
  font-size: 0.75rem;
  color: #888;
  margin-bottom: 0.8rem;
}

.pipeline-timeline {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0;
  row-gap: 0.6rem;
}

.pipeline-node {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.25rem;
  cursor: pointer;
  transition: opacity 0.15s;
  flex-shrink: 0;
}
.pipeline-node:hover { opacity: 0.8; }

.node-circle {
  width: 30px;
  height: 30px;
  border-radius: 50%;
  border: 2px solid #555;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 0.7rem;
  font-weight: bold;
  background: transparent;
  color: #888;
  transition: all 0.2s;
}

.pipeline-node.node-waiting .node-circle {
  width: 18px;
  height: 18px;
  font-size: 0.55rem;
  background: #3a3a3a;
  border-color: #666;
  color: #aaa;
}

.pipeline-node.node-done .node-circle {
  background: #2a5a2a;
  border-color: #44bb44;
  color: #44bb44;
}
.pipeline-node.node-done .node-circle::after { content: '✓'; font-size: 0.8rem; }
.pipeline-node.node-done.node-waiting .node-circle::after { content: ''; font-size: 0; }

.pipeline-node.node-active .node-circle {
  background: rgba(170,102,255,0.2);
  border-color: var(--accent-light);
  color: var(--accent-light);
  box-shadow: 0 0 8px rgba(170,102,255,0.4);
}
.pipeline-node.node-active.node-waiting .node-circle {
  background: rgba(170,102,255,0.2);
  border-color: var(--accent-light);
  color: var(--accent-light);
}

.node-label {
  font-size: 0.65rem;
  color: #666;
  white-space: nowrap;
  text-align: center;
  line-height: 1;
}
.pipeline-node.node-done .node-label { color: #44bb44; }
.pipeline-node.node-active .node-label { color: var(--accent-light); font-weight: bold; }

.pipeline-connector {
  flex: 1;
  min-width: 10px;
  height: 2px;
  background: #3a3a3a;
  margin-bottom: 20px;
  flex-shrink: 1;
}
.pipeline-connector.connector-done { background: #44bb44; }

.finished-date {
  color: #aa66ff !important;
}

/* ─── Commission controls footer ────────────────────────── */
.commission-controls-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.6rem;
  flex-wrap: wrap;
}

.delete-commission-btn {
  background: rgba(180, 30, 30, 0.18);
  color: #ff7777;
  border: 1px solid rgba(180, 30, 30, 0.45);
  padding: 0.35rem 0.9rem;
  border-radius: 5px;
  cursor: pointer;
  font-size: 0.85rem;
  font-weight: bold;
  transition: background 0.2s;
}
.delete-commission-btn:hover:not(:disabled) { background: rgba(200, 40, 40, 0.35); }
.delete-commission-btn:disabled { opacity: 0.4; cursor: not-allowed; }

/* ─── Trash tab ──────────────────────────────────────────── */
.trash-hint {
  color: #888;
  font-size: 0.85rem;
  margin: 0 0 1rem;
}

.trash-card { opacity: 0.85; }
.trash-card:hover { opacity: 1; }

.trash-deleted-at {
  color: #ff8888;
  font-size: 0.78rem;
  margin-left: 0.2rem;
}

.restore-btn {
  background: rgba(40, 160, 40, 0.15);
  color: #5ddd5d;
  border: 1px solid rgba(40, 160, 40, 0.4);
  padding: 0.3rem 0.8rem;
  border-radius: 12px;
  font-size: 0.8rem;
  font-weight: bold;
  cursor: pointer;
  white-space: nowrap;
  flex-shrink: 0;
  transition: background 0.15s;
}
.restore-btn:hover:not(:disabled) { background: rgba(40, 160, 40, 0.28); }
.restore-btn:disabled { opacity: 0.4; cursor: not-allowed; }

/* ─── Responsive ─────────────────────────────────────────── */
@media (max-width: 900px) {
  .admin-sidebar {
    width: 56px;
  }
  .sidebar-brand-text,
  .sidebar-passcode,
  .nav-label,
  .nav-badge {
    display: none;
  }
  .sidebar-brand {
    justify-content: center;
    padding: 1rem 0;
  }
  .nav-item {
    justify-content: center;
    padding: 0.7rem;
  }
  .nav-item.active::before { display: none; }
}

@media (max-width: 768px) {
  .admin-shell {
    flex-direction: column;
  }

  .admin-sidebar {
    display: none;
  }

  .admin-mobile-topbar {
    display: flex;
    position: sticky;
    top: 0;
  }

  .admin-mobile-bottomnav {
    display: flex;
  }

  .admin-topbar {
    display: none;
  }

  .pwa-status-mobile {
    display: inline-flex;
    flex-shrink: 0;
  }

  .admin-main {
    padding-bottom: calc(52px + env(safe-area-inset-bottom, 0));
  }

  .admin-content {
    padding: 0.65rem;
  }

  /* Compact mobile chrome */
  .mobile-topbar-row {
    padding: 0.4rem 0.75rem;
    min-height: 40px;
    gap: 0.35rem;
  }

  .mobile-brand-label {
    font-size: 0.72rem;
  }

  .mobile-section-title {
    font-size: 0.82rem;
  }

  .mobile-passcode-toggle {
    min-width: 40px;
    min-height: 40px;
    border-radius: 6px;
  }

  .mobile-passcode-row {
    padding: 0 0.75rem 0.45rem;
    gap: 0.35rem;
  }

  .mobile-passcode-input {
    font-size: 0.85rem;
    padding: 0.45rem 0.55rem;
  }

  .mobile-nav-btn {
    min-height: 48px;
    padding: 0.2rem 0.12rem;
    gap: 0.1rem;
  }

  .mobile-nav-icon {
    width: 18px;
    height: 18px;
  }

  .mobile-nav-label {
    font-size: 0.5rem;
  }

  .mobile-nav-badge {
    font-size: 0.52rem;
    padding: 0.02rem 0.28rem;
    top: 2px;
    right: calc(50% - 18px);
    min-width: 14px;
  }

  .mobile-more-sheet,
  .admin-mobile-more-sheet {
    border-radius: 12px 12px 0 0;
  }

  .mobile-more-handle {
    width: 36px;
    height: 4px;
    margin: 0.4rem auto 0.35rem;
  }

  .mobile-more-heading {
    margin: 0 0.75rem 0.35rem;
    font-size: 0.68rem;
  }

  .mobile-more-item {
    min-height: 44px;
    padding: 0.5rem 0.85rem;
    gap: 0.65rem;
    font-size: 0.88rem;
  }

  .mobile-more-icon {
    width: 18px;
    height: 18px;
  }

  .mobile-more-badge {
    font-size: 0.68rem;
    padding: 0.1rem 0.4rem;
  }

  /* Compact content */
  .list-section {
    padding-top: 1.25rem;
  }

  .list-section h3,
  .upload-section h3,
  .admin-form h3 {
    font-size: 0.9rem;
    margin-bottom: 0.65rem;
  }

  .list-item {
    flex-wrap: wrap;
    padding: 0.5rem 0.65rem;
    margin-bottom: 0.45rem;
    gap: 0.55rem;
    border-radius: 6px;
  }

  .list-item-title {
    font-size: 0.82rem;
  }

  .list-item-meta {
    font-size: 0.68rem;
  }

  .thumb,
  .thumb-wrap {
    width: 56px;
    height: 56px;
  }

  .delete-btn,
  .dl-btn,
  .replace-btn,
  .dl-all-btn {
    font-size: 0.75rem;
    padding: 0.3rem 0.55rem;
  }

  .admin-form {
    gap: 0.85rem;
    margin-bottom: 1.5rem;
  }

  .form-group {
    gap: 0.3rem;
  }

  .form-group label {
    font-size: 0.78rem;
  }

  .form-group input[type="text"],
  .form-group textarea {
    padding: 0.5rem 0.55rem;
    font-size: 0.85rem;
    border-radius: 5px;
  }

  .form-group input[type="file"] {
    padding: 0.55rem;
    font-size: 0.82rem;
  }

  .staging-area {
    margin-top: 0.65rem;
    border-radius: 6px;
  }

  .staging-header {
    padding: 0.5rem 0.65rem;
  }

  .staging-count {
    font-size: 0.78rem;
  }

  .staged-item {
    padding: 0.5rem 0.65rem;
    gap: 0.55rem;
  }

  .staged-thumb {
    width: 64px;
    height: 64px;
  }

  .staged-filename {
    font-size: 0.72rem;
  }

  .commissions-list {
    gap: 0.4rem;
  }

  .commission-card {
    border-radius: 6px;
  }

  .commission-header {
    padding: 0.5rem 0.65rem;
  }

  .commission-name {
    font-size: 0.82rem;
  }

  .commission-type-label {
    font-size: 0.72rem;
  }

  .commission-date {
    font-size: 0.68rem;
  }

  .commission-badge {
    font-size: 0.62rem;
    padding: 0.12rem 0.4rem;
  }

  .commission-id {
    font-size: 0.62rem;
  }

  .commission-details {
    padding: 0.65rem;
  }

  .detail-label {
    font-size: 0.72rem;
  }

  .detail-value {
    font-size: 0.8rem;
  }

  .price-input {
    font-size: 0.8rem;
    padding: 0.2rem 0.4rem;
    width: 100px;
  }

  .copy-btn,
  .reply-btn,
  .send-artwork-btn,
  .preview-email-btn {
    font-size: 0.68rem;
    padding: 0.18rem 0.45rem;
  }

  .save-btn {
    font-size: 0.82rem;
    padding: 0.45rem 0.85rem;
  }

  .reviews-list {
    padding: 0.65rem;
    gap: 0.55rem;
  }

  .review-admin-card {
    padding: 0.6rem 0.75rem;
    gap: 0.4rem;
    border-radius: 6px;
  }

  .review-admin-stars {
    font-size: 0.85rem;
  }

  .review-admin-nickname {
    font-size: 0.82rem;
  }

  .review-admin-commission,
  .review-admin-date,
  .review-admin-ratings {
    font-size: 0.68rem;
  }

  .review-status-badge {
    font-size: 0.62rem;
    padding: 0.12rem 0.4rem;
  }

  .approve-btn,
  .deny-btn {
    font-size: 0.72rem;
    padding: 0.22rem 0.5rem;
  }

  .review-admin-text {
    font-size: 0.8rem;
  }

  .review-admin-private {
    padding: 0.45rem 0.6rem;
  }

  .private-label {
    font-size: 0.68rem;
  }

  .review-admin-private p {
    font-size: 0.78rem;
  }

  .item-btns { flex-direction: row; width: 100%; justify-content: flex-end; }
  .staged-item { flex-wrap: wrap; }
  .staged-status { flex-direction: row; align-items: center; width: 100%; justify-content: space-between; }
  .staging-header { flex-direction: column; align-items: flex-start; gap: 0.6rem; }
  .submit-btn { align-self: stretch; text-align: center; }
  .commissions-toolbar { flex-direction: column; align-items: stretch; gap: 0.75rem; }
  .commissions-toolbar input[type="search"],
  .commissions-toolbar .search-input { width: 100%; max-width: none; }
  .art-grid-admin { grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); }
  .list-toolbar { flex-direction: column; align-items: stretch; }
  .view-toggle { align-self: flex-end; }

  /* Commission cards */
  .commission-header {
    flex-direction: column;
    align-items: stretch;
    gap: 0.5rem;
  }

  .commission-summary {
    flex-direction: column;
    align-items: flex-start;
    gap: 0.35rem;
  }

  .commission-header-right {
    width: 100%;
  }

  .commission-quick-actions {
    flex-wrap: nowrap;
    overflow-x: auto;
    -webkit-overflow-scrolling: touch;
    scroll-snap-type: x mandatory;
    gap: 0.4rem;
    padding-bottom: 0.25rem;
    width: 100%;
  }

  .commission-quick-actions .qa-btn,
  .commission-quick-actions .qa-confirm-label {
    scroll-snap-align: start;
    flex-shrink: 0;
  }

  .qa-btn {
    padding: 0.3rem 0.55rem;
    font-size: 0.68rem;
  }

  .qa-confirm-label {
    font-size: 0.68rem;
  }

  .expand-arrow {
    font-size: 0.85rem;
  }

  .detail-row {
    flex-direction: column;
    align-items: flex-start;
    gap: 0.25rem;
  }

  .detail-label {
    min-width: unset;
  }

  .email-actions {
    flex-wrap: wrap;
    width: 100%;
  }

  .email-actions .copy-btn,
  .email-actions .reply-btn,
  .email-actions .send-artwork-btn,
  .email-actions .preview-email-btn {
    flex: 1 1 auto;
    min-width: calc(50% - 0.25rem);
    text-align: center;
  }

  .pipeline-timeline {
    flex-wrap: nowrap;
    overflow-x: auto;
    -webkit-overflow-scrolling: touch;
    scroll-snap-type: x proximity;
    padding-bottom: 0.35rem;
  }

  .pipeline-node {
    scroll-snap-align: start;
  }

  .commission-controls-footer .save-btn {
    width: 100%;
  }

  /* Modals — bottom sheet */
  .email-preview-overlay {
    align-items: flex-end;
    padding: 0;
  }

  .email-preview-modal,
  .artwork-send-modal {
    width: 100%;
    max-width: 100%;
    max-height: 100dvh;
    border-radius: 12px 12px 0 0;
    margin: 0;
  }

  .email-preview-modal {
    height: 100dvh;
  }

  .email-preview-frame {
    min-height: 50dvh;
    flex: 1;
  }

  .artwork-send-modal {
    border-radius: 12px 12px 0 0;
  }
}

/* ─── Reviews tab ────────────────────────────────────────── */
.reviews-list {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  padding: 1rem 1.5rem;
}

.review-admin-card {
  background: var(--bg-panel);
  border: 1px solid var(--accent-base);
  border-radius: 8px;
  padding: 1rem 1.2rem;
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
}

.review-admin-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 1rem;
  flex-wrap: wrap;
}

.review-admin-meta {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  flex-wrap: wrap;
}

.review-admin-stars {
  color: #ffd700;
  font-size: 1rem;
  letter-spacing: 1px;
}

.review-admin-nickname {
  color: #fff;
  font-size: 0.95rem;
}

.review-admin-commission {
  color: #888;
  font-size: 0.8rem;
}

.review-admin-date {
  color: #666;
  font-size: 0.78rem;
}

.review-admin-actions {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  flex-shrink: 0;
}

.review-status-badge {
  font-size: 0.72rem;
  font-weight: bold;
  padding: 0.2rem 0.55rem;
  border-radius: 10px;
  text-transform: uppercase;
}
.review-status-badge.pending {
  background: rgba(255, 170, 0, 0.12);
  color: #ffaa00;
  border: 1px solid rgba(255, 170, 0, 0.3);
}
.review-status-badge.approved {
  background: rgba(68, 187, 68, 0.1);
  color: #44bb44;
  border: 1px solid rgba(68, 187, 68, 0.25);
}

.approve-btn {
  background: rgba(68, 187, 68, 0.12);
  color: #44bb44;
  border: 1px solid rgba(68, 187, 68, 0.3);
  border-radius: 6px;
  padding: 0.3rem 0.7rem;
  font-size: 0.8rem;
  cursor: pointer;
  transition: background 0.2s;
}
.approve-btn:hover { background: rgba(68, 187, 68, 0.22); }

.deny-btn {
  background: rgba(200, 50, 50, 0.12);
  color: #ff7777;
  border: 1px solid rgba(200, 50, 50, 0.3);
  border-radius: 6px;
  padding: 0.3rem 0.7rem;
  font-size: 0.8rem;
  cursor: pointer;
  transition: background 0.2s;
}
.deny-btn:hover { background: rgba(200, 50, 50, 0.25); }

.review-admin-ratings {
  display: flex;
  gap: 1rem;
  flex-wrap: wrap;
  color: #888;
  font-size: 0.78rem;
}

.review-admin-text {
  color: #ccc;
  font-size: 0.88rem;
  margin: 0;
  line-height: 1.5;
}

.review-admin-private {
  background: rgba(100, 100, 200, 0.07);
  border: 1px solid rgba(100, 100, 200, 0.2);
  border-radius: 6px;
  padding: 0.6rem 0.8rem;
}

.private-label {
  font-size: 0.75rem;
  color: #8888cc;
  font-weight: bold;
}

.review-admin-private p {
  color: #aaa;
  font-size: 0.85rem;
  margin: 0.3rem 0 0;
  white-space: pre-wrap;
}

/* ─── Preview tab ─────────────────────────────────────────── */
.preview-tab {
  display: flex;
  flex-direction: column;
  gap: 2.5rem;
}

.preview-controls {
  background: var(--bg-panel);
  border: 1px solid var(--accent-base);
  border-radius: 10px;
  padding: 1.2rem 1.4rem;
  display: flex;
  flex-direction: column;
  gap: 0.8rem;
}

.preview-controls-title {
  color: var(--accent-light);
  font-size: 0.9rem;
  margin: 0 0 0.2rem;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  font-size: 0.75rem;
  color: rgba(243,234,255,0.45);
}

.preview-controls-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
  gap: 0.6rem;
}

.preview-ctrl-label {
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
  font-size: 0.78rem;
  color: rgba(243,234,255,0.55);
}

.preview-ctrl-input {
  background: var(--bg-dark);
  border: 1px solid var(--accent-base);
  border-radius: 6px;
  color: #fff;
  padding: 0.4rem 0.6rem;
  font-size: 0.85rem;
  font-family: inherit;
  outline: none;
}
.preview-ctrl-input:focus {
  border-color: var(--accent-light);
}

.preview-section {
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
}

.preview-section-title {
  color: var(--accent-light);
  font-size: 1rem;
  margin: 0;
}

.preview-section-desc {
  color: rgba(243,234,255,0.45);
  font-size: 0.82rem;
  margin: 0;
}

.preview-email-wrap {
  border: 1px solid var(--accent-base);
  border-radius: 10px;
  overflow: hidden;
  background: #1a1a1a;
}

.preview-review-wrap {
  border: 1px solid var(--accent-base);
  border-radius: 10px;
  overflow: auto;
  max-height: 700px;
  background: var(--bg-dark);
}

/* ─── Settings tab ────────────────────────────────────────── */
.settings-tab {
  display: flex;
  flex-direction: column;
  gap: 2rem;
}

.settings-section {
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
}

.settings-section-title {
  color: rgba(243,234,255,0.4);
  font-size: 0.72rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  margin: 0;
}

.settings-group {
  background: var(--bg-panel);
  border: 1px solid var(--accent-base);
  border-radius: 10px;
  overflow: hidden;
}

.settings-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1.5rem;
  padding: 0.9rem 1.1rem;
  border-bottom: 1px solid rgba(255,255,255,0.05);
}
.settings-row:last-child {
  border-bottom: none;
}

.settings-row-info {
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
}

.settings-row-label {
  color: var(--accent-light);
  font-size: 0.88rem;
  font-weight: 600;
}

.settings-row-desc {
  color: rgba(243,234,255,0.4);
  font-size: 0.78rem;
  line-height: 1.4;
}

.settings-badge {
  flex-shrink: 0;
  font-size: 0.7rem;
  font-weight: 700;
  padding: 0.2rem 0.55rem;
  border-radius: 5px;
  text-transform: uppercase;
  letter-spacing: 0.05em;
}
.settings-badge.planned {
  background: rgba(100,100,180,0.15);
  color: rgba(180,180,255,0.6);
  border: 1px solid rgba(100,100,180,0.25);
}

.ping-btn {
  flex-shrink: 0;
  font-size: 0.78rem;
  font-weight: 700;
  padding: 0.3rem 0.85rem;
  border-radius: 6px;
  border: 1px solid rgba(124,58,237,0.4);
  background: rgba(124,58,237,0.15);
  color: var(--accent-light);
  cursor: pointer;
  transition: background 0.15s, color 0.15s, border-color 0.15s;
}
.ping-btn:hover:not(:disabled) {
  background: rgba(124,58,237,0.3);
  border-color: rgba(124,58,237,0.7);
}
.ping-btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}
.ping-btn.success {
  background: rgba(34,197,94,0.15);
  border-color: rgba(34,197,94,0.4);
  color: #86efac;
}
.ping-btn.error {
  background: rgba(239,68,68,0.15);
  border-color: rgba(239,68,68,0.4);
  color: #fca5a5;
}

/* ── Thumbnail Regeneration ─────────────────────────────────────────── */
.thumb-regen-body {
  padding: 0.5rem 0;
}
.thumb-quality-row {
  display: flex;
  align-items: center;
  gap: 1rem;
  margin-bottom: 1rem;
}
.thumb-quality-label {
  white-space: nowrap;
  font-size: 0.9rem;
  color: #ccc;
  min-width: 110px;
}
.thumb-slider {
  flex: 1;
  accent-color: var(--accent-light, #aaaaff);
  cursor: pointer;
}
.thumb-preview-row {
  display: flex;
  gap: 1.5rem;
  margin-bottom: 1.2rem;
  flex-wrap: wrap;
}
.thumb-preview-box {
  flex: 1;
  min-width: 200px;
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
}
.thumb-preview-label {
  font-size: 0.78rem;
  color: #888;
  text-transform: uppercase;
  letter-spacing: 0.05em;
}
.thumb-preview-img {
  width: 100%;
  max-width: 300px;
  height: auto;
  border-radius: 6px;
  border: 1px solid rgba(255,255,255,0.1);
  background: #111;
  display: block;
}
.thumb-preview-size {
  font-size: 0.82rem;
  color: #aaa;
  font-variant-numeric: tabular-nums;
}
.thumb-preview-size.size-good { color: #5ddd5d; }
.thumb-preview-size.size-warn { color: #ffbb44; }
.thumb-progress {
  margin-bottom: 0.8rem;
}
.thumb-progress-bar {
  height: 6px;
  background: rgba(255,255,255,0.08);
  border-radius: 999px;
  overflow: hidden;
  margin-bottom: 0.4rem;
}
.thumb-progress-fill {
  height: 100%;
  background: var(--accent-light, #aaaaff);
  border-radius: 999px;
  transition: width 0.3s ease;
}
.thumb-progress-text {
  font-size: 0.8rem;
  color: #888;
}
.thumb-done {
  font-size: 0.85rem;
  color: #5ddd5d;
  margin-bottom: 0.8rem;
}
.thumb-error {
  font-size: 0.82rem;
  color: #ff8888;
  margin-bottom: 0.8rem;
}
.thumb-regen-btn {
  background: var(--accent-base, #5e409c);
  color: #fff;
  border: none;
  border-radius: 7px;
  padding: 0.6rem 1.2rem;
  font-size: 0.88rem;
  font-weight: 600;
  cursor: pointer;
  transition: opacity 0.15s;
}
.thumb-regen-btn:hover:not(:disabled) { opacity: 0.85; }
.thumb-regen-btn:disabled { opacity: 0.45; cursor: not-allowed; }

/* Sidebar bottom slot */
.sidebar-bottom {
  padding: 0.6rem;
  border-top: 1px solid rgba(255,255,255,0.06);
}

/* ── Donations tab ──────────────────────────────────────────── */
.donations-tab {
  display: flex;
  flex-direction: column;
  gap: 2rem;
}

.donations-section {
  background: var(--bg-panel);
  border: 1px solid var(--accent-base);
  border-radius: 10px;
  padding: 1.25rem;
}

.donations-section-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 1rem;
}

.donations-section-title {
  color: #fff;
  font-size: 0.9rem;
  margin: 0 0 1rem;
  text-transform: uppercase;
  letter-spacing: 0.5px;
  opacity: 0.6;
}

.donations-section-header .donations-section-title {
  margin-bottom: 0;
}

.donations-form {
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
  max-width: 420px;
}

.donations-form--inline {
  flex-direction: row;
  flex-wrap: wrap;
  align-items: flex-end;
  max-width: none;
}

.don-input {
  background: var(--bg-dark);
  border: 1px solid var(--bg-lighter);
  border-radius: 6px;
  color: #fff;
  padding: 0.5rem 0.75rem;
  font-size: 0.88rem;
  flex: 1;
  min-width: 0;
}
.don-input:focus { outline: none; border-color: var(--accent-light); }

.don-goal-list {
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
}

.don-goal-card {
  background: var(--bg-dark);
  border: 1px solid var(--bg-lighter);
  border-radius: 8px;
  padding: 1rem;
}

.don-goal-card.don-goal-active {
  border-color: var(--accent-base);
  background: rgba(61,43,122,0.2);
}

.don-goal-header {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  margin-bottom: 0.4rem;
}

.don-goal-name {
  font-weight: 700;
  color: #fff;
  font-size: 0.95rem;
}

.don-badge {
  font-size: 0.65rem;
  border-radius: 4px;
  padding: 0.15rem 0.45rem;
  text-transform: uppercase;
  letter-spacing: 0.5px;
  flex-shrink: 0;
}
.don-badge.active   { background: var(--accent-base); color: var(--accent-light); }
.don-badge.inactive { background: var(--bg-lighter); color: #888; }
.don-badge.complete { background: #1a4a1a; color: #5ddd5d; }

.don-dev-badge {
  font-size: 0.65rem;
  background: #4a2a00;
  color: #ffaa44;
  border-radius: 4px;
  padding: 0.1rem 0.4rem;
  margin-left: 0.4rem;
  vertical-align: middle;
}

.don-goal-desc {
  font-size: 0.8rem;
  color: #888;
  margin: 0 0 0.5rem;
  line-height: 1.45;
}

.don-goal-amounts {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  font-size: 0.8rem;
  color: #aaa;
  margin-bottom: 0.75rem;
}

.don-goal-actions {
  display: flex;
  gap: 0.5rem;
}

.don-simulate {
  border-color: #4a3a00;
  background: rgba(74,58,0,0.15);
}

.don-simulate-note {
  font-size: 0.8rem;
  color: #888;
  margin: 0 0 0.85rem;
  line-height: 1.5;
}

.don-donor-list {
  list-style: none;
  padding: 0;
  margin: 0;
}

.don-donor-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0.75rem 0.25rem;
  border-bottom: 1px solid var(--bg-lighter);
}
.don-donor-item:last-child { border-bottom: none; }

.don-donor-name {
  font-size: 0.9rem;
  color: #ddd;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 55%;
}

.don-donor-meta {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  flex-shrink: 0;
}

.don-donor-amount {
  font-weight: 700;
  color: var(--accent-light);
  font-size: 0.88rem;
}

.don-donor-date {
  font-size: 0.7rem;
  color: #555;
}

.don-empty {
  color: #555;
  font-size: 0.88rem;
  text-align: center;
  padding: 1.5rem;
}

.del-btn {
  background: none;
  border: none;
  color: #555;
  cursor: pointer;
  font-size: 0.75rem;
  padding: 0.2rem 0.35rem;
  border-radius: 4px;
  transition: color 0.15s;
}
.del-btn:hover { color: #ff6666; }

/* ═══ Coupons Tab ════════════════════════════════════════════════════════════ */
.coupons-tab {
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
  padding-bottom: 2rem;
}

.coupons-section {
  background: var(--bg-panel);
  border: 1px solid var(--bg-lighter);
  border-radius: 10px;
  padding: 1.2rem 1.5rem;
}

.coupons-section-title {
  margin: 0 0 1rem;
  font-size: 0.95rem;
  color: var(--accent-light);
  text-transform: uppercase;
  letter-spacing: 0.05em;
}

.coupons-section-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 1rem;
}
.coupons-section-header .coupons-section-title { margin: 0; }

.coupon-form {
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
}

.coupon-form-row {
  display: flex;
  gap: 0.5rem;
  flex-wrap: wrap;
}

.coupon-input-field {
  background: var(--bg-lighter);
  border: 1px solid var(--bg-lighter);
  color: #fff;
  padding: 0.55rem 0.75rem;
  border-radius: 6px;
  font-size: 0.9rem;
  font-family: inherit;
  flex: 1;
  min-width: 120px;
  transition: border-color 0.2s;
}
.coupon-input-field:focus {
  outline: none;
  border-color: var(--accent-light);
}
.coupon-value-input { max-width: 130px; }

.coupon-select {
  background: var(--bg-lighter);
  border: 1px solid var(--bg-lighter);
  color: #fff;
  padding: 0.55rem 0.75rem;
  border-radius: 6px;
  font-size: 0.9rem;
  cursor: pointer;
  flex: 1;
  min-width: 150px;
}
.coupon-select:focus { outline: none; border-color: var(--accent-light); }

.coupons-error {
  color: #ff8888;
  font-size: 0.85rem;
  background: #3a1a1a;
  border: 1px solid #5a2a2a;
  border-radius: 6px;
  padding: 0.5rem 0.75rem;
}

.coupon-empty {
  color: #555;
  font-size: 0.88rem;
  text-align: center;
  padding: 1.5rem;
}

.coupon-list {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.coupon-card {
  background: var(--bg-dark);
  border: 1px solid var(--bg-lighter);
  border-radius: 8px;
  padding: 0.9rem 1.1rem;
  transition: opacity 0.2s;
}
.coupon-card.coupon-inactive { opacity: 0.55; }

.coupon-card-header {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  margin-bottom: 0.5rem;
}

.coupon-code-badge {
  font-family: monospace;
  font-size: 1rem;
  font-weight: bold;
  color: #fff;
  letter-spacing: 0.08em;
  background: var(--bg-lighter);
  padding: 0.2rem 0.6rem;
  border-radius: 4px;
}

.coupon-status-badge {
  font-size: 0.7rem;
  font-weight: bold;
  padding: 0.15rem 0.55rem;
  border-radius: 10px;
  text-transform: uppercase;
  letter-spacing: 0.05em;
}
.coupon-status-badge.active { background: rgba(93,221,93,0.15); color: #5ddd5d; border: 1px solid rgba(93,221,93,0.3); }
.coupon-status-badge.inactive { background: rgba(150,150,150,0.1); color: #888; border: 1px solid #444; }

.coupon-card-body { margin-bottom: 0.75rem; }

.coupon-meta {
  display: flex;
  gap: 1.2rem;
  flex-wrap: wrap;
  font-size: 0.83rem;
}

.coupon-discount { color: var(--accent-light); font-weight: bold; }
.coupon-uses { color: #888; }
.coupon-expiry { color: #888; }
.coupon-expiry.expired { color: #ff8888; }

.coupon-notes {
  margin: 0.4rem 0 0;
  font-size: 0.8rem;
  color: #666;
  font-style: italic;
}

.coupon-card-actions {
  display: flex;
  gap: 0.5rem;
  flex-wrap: wrap;
}

.coupon-locked-type {
  font-size: 0.78rem;
  color: #a98eff;
  background: rgba(169,142,255,0.1);
  border: 1px solid rgba(169,142,255,0.25);
  border-radius: 4px;
  padding: 1px 6px;
  text-transform: capitalize;
}

.coupon-edit-form {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

/* ═══ Artwork send modal ════════════════════════════════════ */
.artwork-send-modal {
  background: #2a2a2a;
  border: 1px solid #444;
  border-radius: 12px;
  width: 90%;
  max-width: 520px;
  padding: 1.5rem;
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.artwork-send-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-weight: 600;
  color: #ddd;
}

.artwork-send-meta {
  margin: 0;
  font-size: 0.85rem;
  color: #888;
}

.artwork-drop-zone {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  border: 2px dashed #555;
  border-radius: 10px;
  padding: 2rem 1rem;
  cursor: pointer;
  transition: border-color 0.15s, background 0.15s;
  min-height: 160px;
}

.artwork-drop-zone:hover {
  border-color: #7777ff;
  background: rgba(100, 100, 255, 0.05);
}

.artwork-drop-zone.has-file {
  border-color: #5ddd5d;
  border-style: solid;
  padding: 1rem;
}

.artwork-drop-icon { font-size: 2.5rem; }

.artwork-drop-label {
  font-size: 0.95rem;
  color: #ccc;
  text-align: center;
}

.artwork-drop-label.change-label { color: #5ddd5d; font-size: 0.85rem; }

.artwork-drop-sub {
  font-size: 0.78rem;
  color: #666;
}

.artwork-preview-img {
  max-width: 100%;
  max-height: 260px;
  border-radius: 8px;
  border: 1px solid #555;
  object-fit: contain;
}

.artwork-send-actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.75rem;
}

.qa-btn.artwork {
  background: rgba(80, 60, 180, 0.15);
  color: #aaaaff;
  border-color: rgba(120, 100, 220, 0.4);
}

.qa-btn.artwork:hover:not(:disabled) {
  background: rgba(80, 60, 180, 0.3);
  border-color: #8888ff;
}

.send-artwork-btn {
  background: rgba(200, 160, 0, 0.12);
  color: #ffcc44;
  border: 1px solid rgba(200, 160, 0, 0.35);
  padding: 0.2rem 0.6rem;
  border-radius: 10px;
  font-size: 0.75rem;
  cursor: pointer;
  transition: background 0.15s;
  white-space: nowrap;
}

.send-artwork-btn:hover:not(:disabled) {
  background: rgba(200, 160, 0, 0.25);
  border-color: #ffcc44;
}

.send-artwork-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.qa-btn.artwork.send-confirm {
  background: rgba(40, 140, 40, 0.15);
  color: #5ddd5d;
  border-color: rgba(40, 160, 40, 0.4);
  padding: 0.4rem 1.1rem;
}

.qa-btn.artwork.send-confirm:hover:not(:disabled) {
  background: rgba(40, 140, 40, 0.3);
}
</style>
