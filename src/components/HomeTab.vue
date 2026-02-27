<script setup>
import { computed } from 'vue';
import { recentArtData } from '../data/art.js';

const emit = defineEmits(['openModal']);

// Sort by largest ID first (newest), exclude items tagged with "Sketches", and keep only the latest 10
const recentArt = computed(() => {
  return [...recentArtData]
    .filter(art => !art.tags.map(t => t.toLowerCase()).includes('sketches'))
    .sort((a, b) => b.id - a.id)
    .slice(0, 10);
});
</script>

<template>
  <div class="main-content">
    <aside class="sidebar">
      <h2>Blog & Announcements</h2>
      <div class="blog-placeholder">
        <div class="skeleton-line" style="width: 80%"></div>
        <div class="skeleton-line" style="width: 60%"></div>
        <div class="skeleton-line" style="width: 90%"></div>
        <div class="skeleton-author">@User • 2h ago</div>
      </div>
      <div class="blog-placeholder">
        <div class="skeleton-line" style="width: 70%"></div>
        <div class="skeleton-line" style="width: 85%"></div>
        <div class="skeleton-author">@User • 5h ago</div>
      </div>
    </aside>

    <main class="content-area">
      <h2>Recent Art</h2>
      <div class="art-grid">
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
/* Scoped styles will be inherited from App.vue or we can move specific ones here. 
   To maintain consistency, it's often best to put shared layout CSS in style.css or App.vue, 
   but since this is a refactor we can keep general layout classes in App.vue 
   and move component-specific ones here. */
</style>
