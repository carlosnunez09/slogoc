<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue';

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

// Commissions only for the Commissions tab
const commissionsArt = computed(() => {
  return [...allArtData.value]
    .filter(art => {
      if (art.tags && Array.isArray(art.tags)) {
        return art.tags.some(tag => tag.toLowerCase() === 'commissions');
      }
      return false;
    });
});

const displayedCount = ref(15);
const colCount = ref(3);

const updateColCount = () => {
  if (window.innerWidth <= 600) colCount.value = 1;
  else if (window.innerWidth <= 900) colCount.value = 2;
  else colCount.value = 3;
};

const displayedArt = computed(() => {
  return commissionsArt.value.slice(0, displayedCount.value);
});

const columnedArt = computed(() => {
  const cols = Array.from({length: colCount.value}, () => []);
  displayedArt.value.forEach((art, i) => {
    cols[i % colCount.value].push(art);
  });
  return cols;
});

const handleScroll = () => {
  if (window.innerHeight + window.scrollY >= document.body.offsetHeight - 800) {
    if (displayedCount.value < commissionsArt.value.length) {
      displayedCount.value += 15;
    }
  }
};

onMounted(() => {
  window.addEventListener('resize', updateColCount);
  updateColCount();
  window.addEventListener('scroll', handleScroll);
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
        <h2>Commissions</h2>
      </div>
      <div v-if="loading" style="color: #ccc; margin-top: 2rem; text-align: center;">Loading commissions...</div>
      <div v-else class="art-grid gallery-grid">
        <p v-if="commissionsArt.length === 0" style="color: #aaa; grid-column: 1 / -1; text-align: center; margin-top: 2rem;">No commissions available yet. Check back soon!</p>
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
</style>
