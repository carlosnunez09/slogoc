<script setup>
import { computed } from 'vue';
import { recentArtData } from './data/art.js';

// The portfolio reads from your manual art.js file
// Sort by largest ID first (newest) and exclude items tagged with "Sketches"
const recentArt = computed(() => {
  return [...recentArtData]
    .filter(art => !art.tags.map(t => t.toLowerCase()).includes('sketches'))
    .sort((a, b) => b.id - a.id);
});
</script>

<template>
  <div class="top-tab"></div>
  <div class="nav-bar">
    <div class="profile-pic-wrapper">
      <img src="./assets/profileImages/SlogocPFP.jpg" class="profile-pic" alt="Profile" />
    </div>
    <div class="nav-actions">
      <nav class="nav-links">
        <button class="nav-btn active">Home</button>
        <button class="nav-btn">Gallery</button>
        <button class="nav-btn">Comics</button>
        <button class="nav-btn">Contact</button>
      </nav>
      <div class="links-container">
        <button class="nav-btn links-btn">Links</button>
      </div>
    </div>
  </div>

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
          <div class="art-img-container">
            <img :src="art.url" :alt="art.caption" class="art-image" />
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
.top-tab {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 100px;
  background-image: url('./assets/profileImages/Slogoc Background.jpeg');
  background-size: cover;
  background-position: center;
  background-attachment: fixed;
  z-index: 1;
}

.nav-bar {
  position: absolute;
  top: 100px;
  left: 0;
  width: 100%;
  height: 60px;
  display: flex;
  align-items: center;
  padding: 0 4rem;
  box-sizing: border-box;
  background: rgba(30, 30, 30, 0.95);
  border-bottom: 1px solid #444;
  z-index: 10;
}

.profile-pic-wrapper {
  height: 110px;
  width: 110px;
  border-radius: 50%;
  overflow: hidden;
  box-shadow: 0 4px 8px rgba(0,0,0,0.5);
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  margin-left: 20px;
  margin-top: -60px; /* Overlaps the banner */
  border: 4px solid #242424; /* Match site background to create a cutout effect */
  background: #242424;
}

.profile-pic {
  height: 120%;
  width: 120%;
  object-fit: cover;
  transform: scale(1.2) translate(-6px, 14px); /* Shift up (-8px) and right internally */
}

.nav-actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-grow: 1;
  margin-left: 2rem;
}

.nav-links {
  display: flex;
  gap: 1rem;
}

.nav-btn {
  background: rgba(30, 30, 30, 0.7);
  color: #fff;
  border: 1px solid rgba(255, 255, 255, 0.1);
  padding: 0.5rem 1.2rem;
  border-radius: 20px;
  cursor: pointer;
  font-weight: bold;
  backdrop-filter: blur(4px);
}

.nav-btn:hover {
  background: rgba(60, 60, 60, 0.8);
}

.nav-btn.active {
  background: rgba(200, 100, 100, 0.8);
}

.links-container {
  margin-left: auto;
}

.links-btn {
  background: #1e1e3f;
  border-radius: 8px;
  padding: 0.5rem 1.5rem;
}

.main-content {
  margin-top: 220px;
  padding: 1rem 4rem;
  display: flex;
  gap: 3rem;
  max-width: 1400px;
  margin-left: auto;
  margin-right: auto;
}

.sidebar {
  flex: 1;
  max-width: 350px;
}

.content-area {
  flex: 2;
}

h2 {
  font-family: inherit;
  margin-bottom: 1.5rem;
  border-bottom: 2px solid #555;
  padding-bottom: 0.5rem;
  text-align: left;
}

.blog-placeholder {
  background: #2a2a2a;
  border: 1px solid #444;
  border-radius: 8px;
  padding: 1.5rem;
  margin-bottom: 1.5rem;
  text-align: left;
}

.skeleton-line {
  height: 12px;
  background: #444;
  border-radius: 6px;
  margin-bottom: 0.8rem;
}

.skeleton-author {
  margin-top: 1.5rem;
  font-size: 0.85rem;
  color: #888;
  display: flex;
  align-items: center;
  gap: 0.5rem;
}
.skeleton-author::before {
  content: '';
  display: inline-block;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  background: #555;
}

.art-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
  gap: 2rem;
}

.art-card {
  background: #2a2a2a;
  border: 1px solid #444;
  border-radius: 8px;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}

.art-img-container {
  width: 100%;
  aspect-ratio: 1 / 1;
  background: #222;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
}

.art-image {
  width: 100%;
  height: 100%;
  object-fit: cover;
  transition: transform 0.3s ease;
}

.art-card:hover .art-image {
  transform: scale(1.05);
}

.art-caption-area {
  padding: 1rem;
  background: #252525;
  border-top: 1px solid #444;
  text-align: left;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.art-caption {
  font-size: 0.95rem;
  margin: 0;
  color: #ddd;
}

.art-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
}

.art-tag {
  font-size: 0.75rem;
  background: rgba(100, 100, 255, 0.2);
  color: #aaaaff;
  padding: 0.2rem 0.5rem;
  border-radius: 4px;
}
</style>
