<script setup>
import { ref, computed, onMounted, onUnmounted, watch } from 'vue';
import { useHaptics } from '../composables/useHaptics.js';

const { haptic } = useHaptics();

const emit = defineEmits(['openModal']);

const allArtData = ref([]);
const loading = ref(true);

onMounted(async () => {
  try {
    const res = await fetch('/api/art');
    if (res.ok) {
      allArtData.value = await res.json();
    }
  } catch (e) {
    console.error(e);
  } finally {
    loading.value = false;
  }
});

const sortOrder = ref('newest');
const selectedTags = ref([]);
const searchQuery = ref('');

// Extract all unique tags sorted alphabetically
const allTags = computed(() => {
  const tags = new Set();
  allArtData.value.forEach(art => {
    if (art.tags && Array.isArray(art.tags)) {
      art.tags.forEach(tag => tags.add(tag));
    }
  });
  return Array.from(tags).sort();
});

// Filtered + sorted art
const allArt = computed(() => {
  let filtered = [...allArtData.value];

  // Tag filter (requires ALL selected tags to be present)
  if (selectedTags.value.length > 0) {
    filtered = filtered.filter(art =>
      art.tags && selectedTags.value.every(tag => art.tags.includes(tag))
    );
  }

  // Search filter (caption or tags)
  const q = searchQuery.value.trim().toLowerCase();
  if (q) {
    filtered = filtered.filter(art => {
      const inCaption = art.display_caption?.toLowerCase().includes(q);
      const inTags = art.tags?.some(t => t.toLowerCase().includes(q));
      return inCaption || inTags;
    });
  }

  // Sort — year tag takes priority, then id within same year
  function getYearTag(art) {
    const year = art.tags?.find(t => /^\d{4}$/.test(t));
    return year ? parseInt(year) : 0;
  }
  if (sortOrder.value === 'newest') {
    filtered.sort((a, b) => {
      const yearDiff = getYearTag(b) - getYearTag(a);
      if (yearDiff !== 0) return yearDiff;
      return b.id - a.id;
    });
  } else if (sortOrder.value === 'oldest') {
    filtered.sort((a, b) => {
      const yearDiff = getYearTag(a) - getYearTag(b);
      if (yearDiff !== 0) return yearDiff;
      return a.id - b.id;
    });
  }
  return filtered;
});

// Calculate which tags are available to filter by, based on the current selection.
const availableTags = computed(() => {
  const available = new Set();
  
  // 1. All tags present in currently filtered results are active
  allArt.value.forEach(art => {
    if (art.tags && Array.isArray(art.tags)) {
      art.tags.forEach(t => available.add(t));
    }
  });

  // 2. Year tags act as mutually exclusive swaps.
  // Evaluate what years would be available if we removed the current year filter,
  // but kept ALL OTHER filters (including search).
  const hasYearSelected = selectedTags.value.some(t => /^\d{4}$/.test(t));
  if (hasYearSelected && selectedTags.value.length > 0) {
    const nonYearTags = selectedTags.value.filter(t => !/^\d{4}$/.test(t));
    const q = searchQuery.value.trim().toLowerCase();
    
    // Reproduce filters minus the year tag
    const artWithoutYearFilter = allArtData.value.filter(art => {
      // Must match all non-year tags
      const hasTags = nonYearTags.every(nt => art.tags && art.tags.includes(nt));
      if (!hasTags) return false;
      
      // Must match search
      if (q) {
        const inCaption = art.display_caption?.toLowerCase().includes(q);
        const inTags = art.tags?.some(t => t.toLowerCase().includes(q));
        if (!inCaption && !inTags) return false;
      }
      return true;
    });

    // Add back the year tags that exist in this relaxed filter
    artWithoutYearFilter.forEach(art => {
      if (art.tags && Array.isArray(art.tags)) {
        art.tags.forEach(t => {
          if (/^\d{4}$/.test(t)) {
            available.add(t);
          }
        });
      }
    });
  }

  // 3. User's currently selected tags are always available (to unselect)
  selectedTags.value.forEach(t => available.add(t));

  return Array.from(available);
});

const displayedCount = ref(15);
const colCount = ref(3);

const updateColCount = () => {
  if (window.innerWidth <= 600) colCount.value = 1;
  else if (window.innerWidth <= 900) colCount.value = 2;
  else colCount.value = 3;
};

// Reset displayed count when filters change
watch([sortOrder, selectedTags, searchQuery], () => {
  displayedCount.value = 15;
});

const displayedArt = computed(() => allArt.value.slice(0, displayedCount.value));

const columnedArt = computed(() => {
  const cols = Array.from({ length: colCount.value }, () => []);
  displayedArt.value.forEach((art, i) => cols[i % colCount.value].push(art));
  return cols;
});

const handleScroll = () => {
  if (window.innerHeight + window.scrollY >= document.body.offsetHeight - 800) {
    if (displayedCount.value < allArt.value.length) {
      displayedCount.value += 15;
    }
  }
};

onMounted(() => {
  window.addEventListener('scroll', handleScroll);
  window.addEventListener('resize', updateColCount);
  updateColCount();
  handleScroll();
});

onUnmounted(() => {
  window.removeEventListener('scroll', handleScroll);
  window.removeEventListener('resize', updateColCount);
});

function selectTag(tag) {
  if (selectedTags.value.includes(tag)) {
    // Deselect if already selected
    selectedTags.value = selectedTags.value.filter(t => t !== tag);
  } else {
    // If selecting a year (4 digits), remove any other year tag first
    const isYearTag = /^\d{4}$/.test(tag);
    if (isYearTag) {
      selectedTags.value = selectedTags.value.filter(t => !/^\d{4}$/.test(t));
    }
    selectedTags.value.push(tag);
  }
}

function clearTags() {
  selectedTags.value = [];
}
</script>

<template>
  <div class="main-content gallery-content">
    <main class="content-area full-width">
      <div class="gallery-header">
        <h2>Full Gallery</h2>
        <div class="control-group sort-group">
          <label for="sort">Sort:</label>
          <select id="sort" v-model="sortOrder" class="control-select">
            <option value="newest">Newest First</option>
            <option value="oldest">Oldest First</option>
          </select>
        </div>
      </div>

      <!-- Search bar -->
      <div class="search-bar-wrap">
        <div class="search-bar">
          <span class="search-icon">🔍</span>
          <input
            v-model="searchQuery"
            type="text"
            placeholder="Search by caption or tag…"
            class="search-input"
            id="gallery-search"
          />
          <button v-if="searchQuery" class="search-clear" @click="searchQuery = ''" title="Clear">✕</button>
        </div>
      </div>

      <!-- Tag chip row -->
      <div class="tag-row" v-if="allTags.length > 0">
        <button
          class="tag-chip"
          :class="{ active: selectedTags.length === 0 }"
          @click="haptic(); clearTags()"
        >All</button>
        <button
          v-for="tag in allTags"
          :key="tag"
          class="tag-chip"
          :class="{ active: selectedTags.includes(tag) }"
          :disabled="!availableTags.includes(tag)"
          @click="haptic(); selectTag(tag)"
        >#{{ tag }}</button>
      </div>

      <!-- Result count -->
      <div class="result-meta" v-if="!loading">
        <span v-if="allArt.length === allArtData.length">{{ allArtData.length }} artworks</span>
        <span v-else>{{ allArt.length }} of {{ allArtData.length }} artworks</span>
      </div>

      <div v-if="loading" style="color: rgba(255,255,255,0.85); margin-top: 2rem;">Loading gallery...</div>
      <div v-else-if="allArt.length === 0" class="no-results">
        No artworks match "{{ searchQuery || (selectedTags.length > 0 ? selectedTags.join(', ') : '') }}"
      </div>
      <div v-else class="art-grid gallery-grid">
        <div v-for="(col, ci) in columnedArt" :key="ci" class="art-column">
          <div v-for="art in col" :key="art.id" class="art-card">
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
                loading="lazy"
                :width="art.thumbnail_width || 600"
                :height="art.thumbnail_height || undefined"
              />
              <img
                v-else
                :src="art.thumbnail_url || art.url"
                :alt="art.display_caption || art.caption"
                class="art-image"
                loading="lazy"
                :width="art.thumbnail_width || 600"
                :height="art.thumbnail_height || undefined"
                @error="e => { if (e.target.src.endsWith('.webp')) e.target.src = e.target.src.replace(/\.webp$/, '.png') }"
              />
            </div>
            <div class="art-caption-area">
              <p v-if="art.display_caption" class="art-caption">{{ art.display_caption }}</p>
              <div class="art-tags">
                <span
                  v-for="tag in art.tags"
                  :key="tag"
                  class="art-tag clickable-tag"
                  :class="{ 'tag-active': selectedTags.includes(tag) }"
                  @click="haptic(); selectTag(tag)"
                >#{{ tag }}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- End of gallery message (#38) -->
      <div v-if="!loading && allArt.length > 0 && displayedCount >= allArt.length" class="gallery-end-msg">
        Aw man... I ran out of art :(
      </div>
    </main>
  </div>
</template>

<style scoped>
.gallery-content {
  display: block;
}

/* ─── Header ──────────────────────────────────────────────── */
.gallery-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  border-bottom: 2px solid var(--bg-lighter);
  margin-bottom: 1.2rem;
  padding-bottom: 0.5rem;
}

.gallery-header h2 {
  border-bottom: none;
  margin-bottom: 0;
  padding-bottom: 0;
}

.sort-group {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  color: rgba(255,255,255,0.85);
  font-size: 0.9rem;
}

.control-select {
  background: var(--bg-lighter);
  color: #fff;
  border: 1px solid var(--bg-lighter);
  padding: 0.4rem 0.8rem;
  border-radius: 6px;
  cursor: pointer;
  font-size: 0.88rem;
}

/* ─── Search Bar ──────────────────────────────────────────── */
.search-bar-wrap {
  margin-bottom: 0.9rem;
}

.search-bar {
  display: flex;
  align-items: center;
  background: var(--bg-panel);
  border: 1px solid var(--bg-lighter);
  border-radius: 10px;
  padding: 0.5rem 1rem;
  gap: 0.6rem;
  transition: border-color 0.2s;
}
.search-bar:focus-within {
  border-color: var(--accent-light);
  box-shadow: 0 0 0 3px rgba(170,170,255,0.12);
}

.search-icon {
  font-size: 1rem;
  opacity: 0.6;
  flex-shrink: 0;
}

.search-input {
  flex: 1;
  background: none;
  border: none;
  outline: none;
  color: #fff;
  font-size: 0.95rem;
  font-family: inherit;
}
.search-input::placeholder { color: #666; }

.search-clear {
  background: none;
  border: none;
  color: #888;
  cursor: pointer;
  font-size: 0.9rem;
  padding: 0 0.2rem;
  transition: color 0.15s;
  flex-shrink: 0;
}
.search-clear:hover { color: #fff; }

/* ─── Tag Chips ───────────────────────────────────────────── */
.tag-row {
  display: flex;
  flex-wrap: wrap;
  gap: 0.45rem;
  margin-bottom: 1rem;
}

.tag-chip {
  background: var(--bg-panel);
  color: var(--accent-light);
  border: 1px solid var(--accent-base);
  border-radius: 20px;
  padding: 0.28rem 0.75rem;
  font-size: 0.82rem;
  cursor: pointer;
  transition: background 0.15s, color 0.15s, border-color 0.15s;
  white-space: nowrap;
}
.tag-chip:hover {
  background: var(--bg-lighter);
  color: #fff;
  border-color: #666;
}
.tag-chip.active {
  background: #3a3a6a;
  color: var(--accent-light);
  border-color: #6666cc;
  font-weight: bold;
}
.tag-chip:disabled {
  opacity: 0.3;
  cursor: not-allowed;
  transform: none; /* prevent hover scale if we had one */
}

/* ─── Result Meta ─────────────────────────────────────────── */
.result-meta {
  font-size: 0.82rem;
  color: #666;
  margin-bottom: 1rem;
}

/* ─── No Results ──────────────────────────────────────────── */
.no-results {
  color: #888;
  text-align: center;
  padding: 3rem 0;
  font-size: 1rem;
}

/* ─── Gallery Grid ────────────────────────────────────────── */
.gallery-grid {
  display: flex;
  gap: 2rem;
  align-items: flex-start;
}

.art-column {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2rem;
}

/* ─── End of gallery ──────────────────────────────────────── */
.gallery-end-msg {
  text-align: center;
  color: var(--accent-light);
  font-style: italic;
  padding: 2.5rem 0 1rem;
  font-size: 1rem;
  opacity: 0.7;
}

/* Clickable tags on cards */
.clickable-tag {
  cursor: pointer;
  transition: color 0.15s;
}
.clickable-tag:hover { color: var(--accent-light); }
.clickable-tag.tag-active {
  color: var(--accent-light);
  font-weight: bold;
}

/* ─── Responsive ──────────────────────────────────────────── */
@media (max-width: 900px) {
  .gallery-header {
    flex-direction: column;
    align-items: flex-start;
    gap: 0.8rem;
  }

  /* Hide disabled tags entirely on mobile */
  .tag-chip:disabled {
    display: none;
  }
}

@media (max-width: 480px) {
  .tag-chip {
    padding: 0.25rem 0.6rem;
    font-size: 0.78rem;
  }

  .search-bar {
    padding: 0.4rem 0.7rem;
  }
}
</style>
