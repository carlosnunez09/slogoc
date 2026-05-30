<script setup>
// ─── HomeTab ────────────────────────────────────────────────────────────────
// The landing tab. Shows:
//   - Donation goal widget (Ko-fi) on the left
//   - Blog & announcements feed below it
//   - "Recent Art" grid on the right — newest 10 finished pieces
//
// Data: hits three independent endpoints on mount (/api/art, /api/blog,
// /api/donations) — see the SUGGESTION blocks for known inefficiencies.

import { ref, computed, onMounted } from 'vue';
import { marked } from 'marked';
import DOMPurify from 'dompurify';

// Convert blog markdown → sanitized HTML. DOMPurify strips any unsafe tags
// that a malformed/malicious post might contain (script, iframe, on* attrs).
/// SUGGESTION: marked.parse() runs every time a blog post re-renders. For a
/// blog that rarely changes mid-session, wrap each post's HTML in a computed
/// (or pre-compute once when blogPosts arrives) so the parse happens once
/// per post instead of every render tick.
const renderMarkdown = (text) => DOMPurify.sanitize(marked.parse(text || ''));

// Single event up to the parent: clicking an artwork opens the lightbox.
// Parent (MainLayout) owns the modal state.
const emit = defineEmits(['openModal']);

const recentArtData = ref([]);   // raw response from /api/art (unfiltered)
const blogPosts = ref([]);       // raw response from /api/blog
const loading = ref(true);       // true until all three fetches resolve
const artError = ref('');        // shown if /api/art fails
const blogError = ref('');       // shown if /api/blog fails (donations failure is silent)

const donationGoal = ref(null);  // single active goal, or null if none configured

// Open Ko-fi in a new tab. `noopener` blocks the popup from accessing
// window.opener — minor security hygiene.
function openDonate() {
  window.open('https://ko-fi.com/slogoc', '_blank', 'noopener');
}

// Format a number as a USD amount with 2 decimals. Used for "raised" + "goal".
function fmtAmount(n) {
  return '$' + Number(n).toFixed(2);
}

// Compute the progress bar fill % (0-100). Clamps to 100 if the goal has been
// exceeded, and returns 0 for missing/invalid goals so we never NaN the bar.
function goalPct(g) {
  if (!g || g.target_amount <= 0) return 0;
  return Math.min(100, Math.round((g.raised / g.target_amount) * 100));
}

onMounted(async () => {
  /// SUGGESTION: these three fetches are independent but run sequentially —
  /// each waits for the previous to finish. Use Promise.allSettled so they
  /// run in parallel and the total wait is max(t1,t2,t3) instead of t1+t2+t3.
  /// Also see the bigger SUGGESTION: /api/art is fetched here, in GalleryTab,
  /// AND in CommissionsTab — one shared composable would dedupe all three.
  try {
    const artRes = await fetch('/api/art');
    if (artRes.ok) {
      recentArtData.value = await artRes.json();
    } else {
      artError.value = 'Failed to load recent art.';
    }
  } catch (e) {
    artError.value = 'Failed to load recent art.';
    console.error('Failed to load art:', e);
  }

  try {
    const blogRes = await fetch('/api/blog');
    if (blogRes.ok) {
      blogPosts.value = await blogRes.json();
    } else {
      blogError.value = 'Failed to load announcements.';
    }
  } catch (e) {
    blogError.value = 'Failed to load announcements.';
    console.error('Failed to load blog:', e);
  }

  try {
    const donRes = await fetch('/api/donations');
    if (donRes.ok) {
      const data = await donRes.json();
      donationGoal.value = data.goal;
    }
  } catch (e) {
    console.error('Failed to load donation goal:', e);
  }

  loading.value = false;
});

// Flatten tags — handles both clean arrays and legacy newline/comma-in-one-element entries
// Historically some artworks were saved with all tags squashed into a single
// string like ["finished, 2026, fullbody"] or even ["finished\n2026"]. This
// splits those apart so filtering by tag works for both old and new data.
function flattenTags(tags) {
  if (!Array.isArray(tags)) return [];
  const result = [];
  for (const t of tags) {
    if (typeof t === 'string') {
      // Split on newlines or commas, then strip leading '#' and lowercase.
      t.split(/[\n,]+/).forEach(seg => {
        const clean = seg.trim().replace(/^#+/, '').trim();
        if (clean) result.push(clean.toLowerCase());
      });
    }
  }
  return result;
}

// Extract year tag (e.g. "2026", "2025") from tags, defaulting to 0 if none
// Used to sort the gallery — newer years bubble to the top, falling back to
// 0 for legacy art with no year tag (which sorts to the bottom).
function getYearTag(art) {
  const year = flattenTags(art.tags).find(t => /^\d{4}$/.test(t));
  return year ? parseInt(year) : 0;
}

// Only show items tagged "#Finished", sorted by year tag desc then id desc, capped at 10
/// SUGGESTION: flattenTags(art.tags) gets called once per item for the
/// filter AND again inside getYearTag during the sort — for the same art.
/// Compute the flattened tags + year once per item in a .map() pass:
///   const tagged = recentArtData.value.map(a => ({ a, tags: flattenTags(a.tags), year: ... }));
/// then filter/sort over `tagged`. Bigger win on the gallery (which has the
/// same pattern over many more items).
const recentArt = computed(() => {
  return [...recentArtData.value]
    .filter(art => flattenTags(art.tags).includes('finished'))
    .sort((a, b) => {
      const yearDiff = getYearTag(b) - getYearTag(a);
      if (yearDiff !== 0) return yearDiff;
      // Tiebreak: higher id = more recently uploaded.
      // IMPORTANT: id order is intentional — don't switch to created_at, it
      // would change which artwork wins the tiebreak.
      return b.id - a.id;
    })
    .slice(0, 10);
});
</script>

<template>
  <div class="main-content">
    <aside class="sidebar">

      <!-- Donation goal widget -->
      <!--
        Two variants:
        1. donationGoal is set → full progress widget with title + bar + amounts
        2. no goal configured → minimal "Support the Art" card with just the Donate button

        /// SUGGESTION: the Donate button + Ko-fi badge markup is duplicated
        /// between both branches. Extract a <GoalWidgetFooter> (or just a
        /// shared <template> snippet) so the buttons live in one place.
      -->
      <div v-if="donationGoal" class="goal-widget">
        <div class="goal-widget-title">{{ donationGoal.title }}</div>
        <p v-if="donationGoal.description" class="goal-widget-desc">{{ donationGoal.description }}</p>
        <div class="progress-track">
          <div class="progress-fill" :style="{ width: goalPct(donationGoal) + '%' }"></div>
        </div>
        <div class="goal-amounts">
          <span><strong>{{ fmtAmount(donationGoal.raised) }}</strong> raised</span>
          <span>of {{ fmtAmount(donationGoal.target_amount) }}</span>
        </div>
        <button class="goal-donate-btn" @click="openDonate">Donate</button>
        <a class="kofi-badge" href="https://ko-fi.com/slogoc" target="_blank" rel="noopener">
          <img src="https://storage.ko-fi.com/cdn/cup-border.png" alt="Ko-fi" class="kofi-cup" />
          Powered by Ko-fi
        </a>
      </div>
      <div v-else class="goal-widget goal-widget--empty">
        <div class="goal-widget-title">Support the Art</div>
        <p class="goal-widget-desc">No active goal right now — but donations are always appreciated and go directly toward more art!</p>
        <button class="goal-donate-btn" @click="openDonate">Donate</button>
        <a class="kofi-badge" href="https://ko-fi.com/slogoc" target="_blank" rel="noopener">
          <img src="https://storage.ko-fi.com/cdn/cup-border.png" alt="Ko-fi" class="kofi-cup" />
          Powered by Ko-fi
        </a>
      </div>

      <h2>Blog & Announcements</h2>
      
      <div v-if="loading">
        <div class="blog-placeholder">
          <div class="skeleton-line" style="width: 80%"></div>
          <div class="skeleton-line" style="width: 60%"></div>
          <div class="skeleton-line" style="width: 90%"></div>
          <div class="skeleton-author">Loading...</div>
        </div>
      </div>

      <div v-else-if="blogError" class="blog-placeholder">
        <p style="color: #ff8888; margin: 0;">{{ blogError }}</p>
      </div>

      <div v-else-if="blogPosts.length === 0" class="blog-placeholder">
        <p style="color: var(--accent-light); margin: 0;">No announcements right now.</p>
      </div>
      
      <div v-else v-for="post in blogPosts" :key="post.id" class="blog-post">
        <div v-if="post.pinned" class="pin-corner" aria-hidden="true">📌</div>
        <h3 class="blog-title">{{ post.title }}</h3>
        <div class="blog-body" v-html="renderMarkdown(post.content)"></div>
        <div class="blog-author">{{ new Date(post.created_at).toLocaleDateString() }}</div>
      </div>
    </aside>

    <main class="content-area">
      <h2>Recent Art</h2>
      <div v-if="loading" style="color: rgba(255,255,255,0.85);">Loading artwork...</div>
      <div v-else-if="artError" style="color: #ff8888;">{{ artError }}</div>
      <div v-else class="art-grid">
        <!--
          Three branches per item depending on media_type:
          - video: native <video> with autoplay/loop/muted (silent loop preview)
          - gif:   plain <img> using the .gif URL (browser handles animation)
          - else:  static <img> using thumbnail when present, original URL as fallback

          loading="eager" for the first two cards (above the fold, LCP candidates)
          and "lazy" for the rest. fetchpriority="high" on the very first image
          tells the browser to prioritize its download — improves LCP.
        -->
        <div v-for="(art, index) in recentArt" :key="art.id" class="art-card">
          <div class="art-img-container" @click="emit('openModal', art)">
            <video
              v-if="art.media_type === 'video'"
              :src="art.url"
              :poster="art.thumbnail_url || undefined"
              class="art-image"
              autoplay loop muted playsinline
              :width="art.thumbnail_width || 600"
              :height="art.thumbnail_height || undefined"
            />
            <img
              v-else-if="art.media_type === 'gif'"
              :src="art.url"
              :alt="art.display_caption || art.caption"
              class="art-image"
              :loading="index < 2 ? 'eager' : 'lazy'"
              :width="art.thumbnail_width || 600"
              :height="art.thumbnail_height || undefined"
            />
            <img
              v-else
              :src="art.thumbnail_url || art.url"
              :alt="art.display_caption || art.caption"
              class="art-image"
              :loading="index < 2 ? 'eager' : 'lazy'"
              :fetchpriority="index === 0 ? 'high' : 'auto'"
              :width="art.thumbnail_width || 600"
              :height="art.thumbnail_height || undefined"
              @error="e => { if (e.target.src.endsWith('.webp')) e.target.src = e.target.src.replace(/\.webp$/, '.png') }"
            />
          </div>
          <!--
            /// SUGGESTION: the @error WebP-to-PNG fallback above is duplicated
            /// in GalleryTab.vue, CommissionsTab.vue, and ArtModal.vue. Extract
            /// to a shared util (utils/imageFallback.js) and reference by name —
            /// also avoids creating a new closure per render.
          -->
          <div class="art-caption-area">
            <p v-if="art.display_caption" class="art-caption">{{ art.display_caption }}</p>
            <div class="art-tags">
              <span v-for="tag in art.tags" :key="tag" class="art-tag">#{{ tag }}</span>
            </div>
          </div>
        </div>
      </div>
    </main>
  </div>
</template>

<style scoped>
/* ── Donation goal widget ── */
.goal-widget {
  background: var(--bg-panel);
  border: 1px solid var(--accent-base);
  border-radius: 10px;
  padding: 1.25rem;
  margin-bottom: 1.5rem;
  text-align: left;
}

.goal-widget--empty {
  text-align: center;
  padding: 1.5rem 1.25rem;
}

.goal-widget--empty .goal-widget-title {
  font-size: 1.05rem;
  margin-bottom: 0.5rem;
}

.goal-widget--empty .goal-widget-desc {
  color: #888;
  margin-bottom: 1.25rem;
}

.goal-widget--empty .goal-donate-btn {
  max-width: 200px;
  margin-left: auto;
  margin-right: auto;
}

.goal-widget-title {
  font-size: 1rem;
  font-weight: 700;
  color: #fff;
  margin-bottom: 0.3rem;
}

.goal-widget-desc {
  font-size: 0.8rem;
  color: var(--accent-light);
  margin: 0 0 0.85rem;
  line-height: 1.45;
}

.progress-track {
  background: var(--bg-dark);
  border-radius: 999px;
  height: 10px;
  width: 100%;
  overflow: hidden;
}

.progress-fill {
  height: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, var(--accent-base), var(--accent-light), var(--accent-base));
  background-size: 200% 100%;
  transition: width 0.8s ease-in-out;
  position: relative;
  overflow: hidden;
}

.progress-fill::after {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.25) 50%, transparent 100%);
  animation: shimmer 3s linear infinite;
  will-change: transform;
}

@keyframes shimmer {
  0%   { transform: translateX(-100%); }
  100% { transform: translateX(100%); }
}

.goal-amounts {
  display: flex;
  justify-content: space-between;
  font-size: 0.78rem;
  color: #aaa;
  margin-top: 0.45rem;
}

.goal-amounts strong { color: var(--accent-light); }

.goal-donate-btn {
  display: block;
  width: 100%;
  margin-top: 1rem;
  background: var(--accent-light);
  color: var(--bg-dark);
  font-weight: 700;
  font-size: 0.88rem;
  border: none;
  border-radius: 7px;
  padding: 0.65rem;
  cursor: pointer;
  transition: background 0.2s, transform 0.15s;
}
.goal-donate-btn:hover { background: #fff; transform: scale(1.02); }

.kofi-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.35rem;
  margin-top: 0.6rem;
  width: 100%;
  background: var(--accent-base);
  color: #fff;
  font-size: 0.72rem;
  font-weight: 600;
  border-radius: 5px;
  padding: 0.25rem 0.55rem;
  text-decoration: none;
  letter-spacing: 0.02em;
  transition: opacity 0.15s;
  white-space: nowrap;
  box-sizing: border-box;
}
.kofi-badge:hover { opacity: 0.85; }

.kofi-cup {
  width: 14px;
  height: 14px;
  object-fit: contain;
  filter: brightness(0) invert(1);
}

/* ── Blog posts ── */
.blog-post {
  position: relative;
  background: var(--bg-panel);
  border: 1px solid var(--accent-base);
  border-radius: 8px;
  padding: 1.5rem;
  margin-bottom: 1.5rem;
  text-align: left;
}

.pin-corner {
  position: absolute;
  top: 0.5rem;
  right: 0.5rem;
  font-size: 0.85rem;
  line-height: 1;
  pointer-events: none;
}

.blog-title {
  margin: 0 0 1rem;
  color: #fff;
  border-bottom: 1px solid var(--accent-base);
  padding-bottom: 0.5rem;
}

.blog-body {
  color: rgba(255,255,255,0.85);
  line-height: 1.6;
}

/* Style markdown-rendered elements */
.blog-body :deep(p) { margin: 0 0 0.75rem; }
.blog-body :deep(p:last-child) { margin-bottom: 0; }
.blog-body :deep(a) { color: var(--accent-light); text-decoration: underline; }
.blog-body :deep(ul), .blog-body :deep(ol) { padding-left: 1.5rem; margin: 0 0 0.75rem; }
.blog-body :deep(li) { margin-bottom: 0.25rem; }
.blog-body :deep(strong) { color: #fff; }
.blog-body :deep(em) { color: #ddd; }
.blog-body :deep(code) { background: var(--bg-lighter); padding: 0.1rem 0.3rem; border-radius: 3px; font-size: 0.85em; }
.blog-body :deep(hr) { border-color: var(--accent-base); margin: 0.75rem 0; }

.blog-author {
  margin-top: 1.5rem;
  font-size: 0.85rem;
  color: #888;
  display: flex;
  align-items: center;
  gap: 0.5rem;
}
</style>
