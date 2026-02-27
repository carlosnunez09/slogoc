<script setup>
import { ref, computed, onMounted, onUnmounted, watch } from 'vue';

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
const selectedTag = ref('all');

// Extract all unique tags
const allTags = computed(() => {
  const tags = new Set();
  allArtData.value.forEach(art => {
    if (art.tags && Array.isArray(art.tags)) {
      art.tags.forEach(tag => tags.add(tag));
    }
  });
  return Array.from(tags).sort();
});

// All art for the gallery tab (reacts to sortOrder and selectedTag, no limits)
const allArt = computed(() => {
  let filtered = [...allArtData.value];
  
  if (selectedTag.value !== 'all') {
    filtered = filtered.filter(art => art.tags.includes(selectedTag.value));
  }

  if (sortOrder.value === 'newest') {
    filtered.sort((a, b) => b.id - a.id);
  } else if (sortOrder.value === 'oldest') {
    filtered.sort((a, b) => a.id - b.id);
  }
  return filtered;
});

const displayedCount = ref(15);
const colCount = ref(3);

const updateColCount = () => {
  if (window.innerWidth <= 600) colCount.value = 1;
  else if (window.innerWidth <= 900) colCount.value = 2;
  else colCount.value = 3;
};

// Reset displayed count when filters change
watch([sortOrder, selectedTag], () => {
  displayedCount.value = 15;
});

const displayedArt = computed(() => {
  return allArt.value.slice(0, displayedCount.value);
});

const columnedArt = computed(() => {
  const cols = Array.from({length: colCount.value}, () => []);
  displayedArt.value.forEach((art, i) => {
    cols[i % colCount.value].push(art);
  });
  return cols;
});

const handleScroll = () => {
  // If we are within 800px of the bottom, load more
  if (window.innerHeight + window.scrollY >= document.body.offsetHeight - 800) {
    if (displayedCount.value < allArt.value.length) {
      displayedCount.value += 15;
    }
  }
};

onMounted(() => {
  window.addEventListener('resize', updateColCount);
  updateColCount();
  window.addEventListener('scroll', handleScroll);
  // Optional initial check in case screen is very large
  handleScroll();
});

onUnmounted(() => {
  window.removeEventListener('resize', updateColCount);
  window.removeEventListener('scroll', handleScroll);
});
</script>

<template>
  <div class="main-content gallery-content">
    <main class="content-area full-width">
      <div class="gallery-header">
        <h2>Full Gallery</h2>
        <div class="gallery-controls">
          <div class="control-group">
            <label for="filter-tag">Filter by tag:</label>
            <select id="filter-tag" v-model="selectedTag" class="control-select">
              <option value="all">All Tags</option>
              <option v-for="tag in allTags" :key="tag" :value="tag">{{ tag }}</option>
            </select>
          </div>
          <div class="control-group">
            <label for="sort">Sort by:</label>
            <select id="sort" v-model="sortOrder" class="control-select">
              <option value="newest">Newest First</option>
              <option value="oldest">Oldest First</option>
            </select>
          </div>
        </div>
      </div>
      <div v-if="loading" style="color: #ccc; margin-top: 2rem;">Loading gallery...</div>
      <div v-else class="art-grid gallery-grid">
        <div v-for="colIndex in colCount" :key="colIndex" class="art-column">
          <div v-for="art in columnedArt[colIndex - 1]" :key="art.id" class="art-card">
            <div class="art-img-container" @click="emit('openModal', art)">
              <img :src="art.url" :alt="art.caption" class="art-image" loading="lazy" />
            </div>
            <div class="art-caption-area">
              <p v-if="art.caption" class="art-caption">{{ art.caption }}</p>
              <div class="art-tags">
                <span v-for="tag in art.tags" :key="tag" class="art-tag">#{{ tag }}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </main>
  </div>
</template>

<style scoped>
.gallery-content {
  display: block;
}

.gallery-grid {
  display: flex !important; /* Override App.vue multi-column layout */
  flex-direction: row;
  align-items: flex-start;
  gap: 2rem;
  column-count: auto !important;
}

.art-column {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 2rem;
  min-width: 0;
}

/* Reset margin because of flex gap */
.art-card {
  margin-bottom: 0 !important;
}

.gallery-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  border-bottom: 2px solid #555;
  margin-bottom: 1.5rem;
  padding-bottom: 0.5rem;
}

.gallery-header h2 {
  border-bottom: none;
  margin-bottom: 0;
  padding-bottom: 0;
}

.gallery-controls {
  display: flex;
  align-items: center;
  gap: 1.5rem;
  flex-wrap: wrap;
}

.control-group {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  color: #ccc;
}

.control-select {
  background: #333;
  color: #fff;
  border: 1px solid #555;
  padding: 0.4rem 0.8rem;
  border-radius: 4px;
  cursor: pointer;
}

@media (max-width: 900px) {
  .gallery-header {
    flex-direction: column;
    align-items: flex-start;
    gap: 1rem;
  }

  .gallery-controls {
    width: 100%;
    flex-direction: column;
    align-items: flex-start;
    gap: 0.8rem;
  }

  .control-group {
    width: 100%;
    justify-content: space-between;
  }
}
</style>
