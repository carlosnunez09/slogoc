<script setup>
import { ref, computed, onMounted } from 'vue';

const emit = defineEmits(['openModal']);

const recentArtData = ref([]);
const blogPosts = ref([]);
const loading = ref(true);

onMounted(async () => {
  try {
    const artRes = await fetch('/api/art');
    if (artRes.ok) {
      recentArtData.value = await artRes.json();
    }
    
    const blogRes = await fetch('/api/blog');
    if (blogRes.ok) {
      blogPosts.value = await blogRes.json();
    }
  } catch (e) {
    console.error('Failed to load data:', e);
  } finally {
    loading.value = false;
  }
});

// Sort by largest ID first (newest), exclude items tagged with "Sketches", and keep only the latest 10
const recentArt = computed(() => {
  return [...recentArtData.value]
    .filter(art => {
      // API JSON parse sometimes returns a string inside the array for simple tags, handle both
      const tags = art.tags || [];
      return !tags.some(t => typeof t === 'string' && t.toLowerCase() === 'sketches');
    })
    // In database they are ordered by created_at, so we just take first 10
    .slice(0, 10);
});
</script>

<template>
  <div class="main-content">
    <aside class="sidebar">
      <h2>Blog & Announcements</h2>
      
      <div v-if="loading">
        <div class="blog-placeholder">
          <div class="skeleton-line" style="width: 80%"></div>
          <div class="skeleton-line" style="width: 60%"></div>
          <div class="skeleton-line" style="width: 90%"></div>
          <div class="skeleton-author">Loading...</div>
        </div>
      </div>
      
      <div v-else-if="blogPosts.length === 0" class="blog-placeholder">
        <p style="color: #aaa; margin: 0;">No announcements right now.</p>
      </div>
      
      <div v-else v-for="post in blogPosts" :key="post.id" class="blog-post">
        <h3 class="blog-title">{{ post.title }}</h3>
        <p class="blog-body">{{ post.content }}</p>
        <div class="blog-author">{{ new Date(post.created_at).toLocaleDateString() }}</div>
      </div>
    </aside>

    <main class="content-area">
      <h2>Recent Art</h2>
      <div v-if="loading" style="color: #ccc;">Loading artwork...</div>
      <div v-else class="art-grid">
        <div v-for="art in recentArt" :key="art.id" class="art-card">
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
    </main>
  </div>
</template>

<style scoped>
.blog-post {
  background: #2a2a2a;
  border: 1px solid #444;
  border-radius: 8px;
  padding: 1.5rem;
  margin-bottom: 1.5rem;
  text-align: left;
}

.blog-title {
  margin-top: 0;
  margin-bottom: 1rem;
  color: #fff;
  border-bottom: 1px solid #444;
  padding-bottom: 0.5rem;
}

.blog-body {
  color: #ccc;
  line-height: 1.5;
  white-space: pre-wrap; /* Preserve simple formatting */
}

.blog-author {
  margin-top: 1.5rem;
  font-size: 0.85rem;
  color: #888;
  display: flex;
  align-items: center;
  gap: 0.5rem;
}
</style>
