<script setup>
import { ref, computed } from 'vue';
import { recentArtData } from './data/art.js';

const activeTab = ref('home');
const sortOrder = ref('newest');
const selectedTag = ref('all');
const selectedImage = ref(null);
const showLinksModal = ref(false);

// Extract all unique tags
const allTags = computed(() => {
  const tags = new Set();
  recentArtData.forEach(art => {
    art.tags.forEach(tag => tags.add(tag));
  });
  return Array.from(tags).sort();
});

// The portfolio reads from your manual art.js file
// Sort by largest ID first (newest), exclude items tagged with "Sketches", and keep only the latest 10
const recentArt = computed(() => {
  return [...recentArtData]
    .filter(art => !art.tags.map(t => t.toLowerCase()).includes('sketches'))
    .sort((a, b) => b.id - a.id)
    .slice(0, 10);
});

// All art for the gallery tab (reacts to sortOrder and selectedTag, no limits)
const allArt = computed(() => {
  let filtered = [...recentArtData];
  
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

// Comics only for the Comics tab
const comicsArt = computed(() => {
  return [...recentArtData]
    .filter(art => art.tags.some(tag => tag.toLowerCase() === 'comics'))
    .sort((a, b) => b.id - a.id);
});

function openModal(art) {
  selectedImage.value = art;
}

function closeModal() {
  selectedImage.value = null;
}
</script>

<template>
  <div class="top-tab"></div>
  <div class="nav-bar">
    <div class="profile-pic-wrapper">
      <img src="./assets/profileImages/SlogocPFP.jpg" class="profile-pic" alt="Profile" />
    </div>
    <div class="nav-actions">
      <nav class="nav-links">
        <button 
          class="nav-btn" 
          :class="{ active: activeTab === 'home' }"
          @click="activeTab = 'home'">Home</button>
        <button 
          class="nav-btn" 
          :class="{ active: activeTab === 'gallery' }"
          @click="activeTab = 'gallery'">Gallery</button>
        <button 
          class="nav-btn" 
          :class="{ active: activeTab === 'comics' }"
          @click="activeTab = 'comics'">Comics</button>
        <button 
          class="nav-btn" 
          :class="{ active: activeTab === 'contact' }"
          @click="activeTab = 'contact'">Contact</button>
        <button class="nav-btn links-btn" @click="showLinksModal = true">Links</button>
      </nav>
    </div>
  </div>

  <div class="main-content" v-if="activeTab === 'home'">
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
          <div class="art-img-container" @click="openModal(art)">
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

  <div class="main-content gallery-content" v-else-if="activeTab === 'gallery'">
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
      <div class="art-grid gallery-grid">
        <div v-for="art in allArt" :key="art.id" class="art-card">
          <div class="art-img-container" @click="openModal(art)">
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

  <!-- Comics Tab -->
  <div class="main-content gallery-content" v-else-if="activeTab === 'comics'">
    <main class="content-area full-width">
      <div class="gallery-header">
        <h2>Comics</h2>
      </div>
      <div class="art-grid gallery-grid">
        <p v-if="comicsArt.length === 0" style="color: #aaa; grid-column: 1 / -1; text-align: center; margin-top: 2rem;">No comics available yet. Check back soon!</p>
        <div v-for="art in comicsArt" :key="art.id" class="art-card">
          <div class="art-img-container" @click="openModal(art)">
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

  <!-- Contact Tab -->
  <div class="main-content" v-else-if="activeTab === 'contact'">
    <main class="content-area full-width">
      <div class="contact-card">
        <h2>Contact Me</h2>
        <p style="color: #ccc; margin-bottom: 2rem;">Feel free to reach out for commissions, inquiries, or just to say hi!</p>
        <div class="contact-methods">
          <div class="contact-method">
            <strong>Email:</strong>
            <a href="mailto:your.email@example.com">your.email@example.com</a>
          </div>
          <div class="contact-method">
            <strong>Twitter / X:</strong>
            <a href="#" target="_blank">@YourHandle</a>
          </div>
          <div class="contact-method">
            <strong>Instagram:</strong>
            <a href="#" target="_blank">@YourHandle</a>
          </div>
        </div>
      </div>
    </main>
  </div>

  <div v-if="selectedImage" class="modal-backdrop" @click="closeModal">
    <div class="modal-content" @click.stop>
      <button class="modal-close-btn" @click="closeModal">&times;</button>
      <img :src="selectedImage.url" :alt="selectedImage.caption" class="modal-image" />
      <div v-if="selectedImage.caption || selectedImage.tags.length" class="modal-info">
        <p v-if="selectedImage.caption" class="modal-caption">{{ selectedImage.caption }}</p>
        <div class="art-tags">
          <span v-for="tag in selectedImage.tags" :key="tag" class="art-tag">#{{ tag }}</span>
        </div>
      </div>
    </div>
  </div>

  <!-- Links Modal -->
  <div v-if="showLinksModal" class="modal-backdrop" @click="showLinksModal = false">
    <div class="modal-content links-modal-content" @click.stop>
      <button class="modal-close-btn" @click="showLinksModal = false">&times;</button>
      <h2 style="border: none; text-align: center; margin-bottom: 0; padding-bottom: 0;">My Links</h2>
      <div class="links-list">
        <a href="#" class="link-item" target="_blank">Patreon</a>
        <a href="#" class="link-item" target="_blank">Ko-fi</a>
        <a href="#" class="link-item" target="_blank">Bluesky</a>
        <a href="#" class="link-item" target="_blank">ArtStation</a>
      </div>
    </div>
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
  justify-content: flex-start;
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

.links-btn {
  position: absolute;
  top: -100px;
  right: 0;
  width: 100px; /* Thinner than before (160px) */
  height: 160px; /* same height as top-tab (100) + nav-bar (60) */
  z-index: 20;
  background: #1e1e3f;
  border-radius: 0;
  border: none;
  font-size: 1.2rem;
  display: flex;
  align-items: center;
  justify-content: center;
}

.main-content {
  margin-top: 220px;
  padding: 1rem 4rem;
  display: flex;
  gap: 3rem;
  max-width: 1400px;
  margin-left: auto;
  margin-right: auto;
  flex-wrap: wrap; /* Allows stacking on small screens */
}

.sidebar {
  flex: 1;
  max-width: 350px;
}

.content-area {
  flex: 2;
}

.content-area.full-width {
  flex: 1;
  width: 100%;
}

.gallery-content {
  display: block; /* Overrides the flex display of main-content */
}

.gallery-grid {
  column-count: 3; /* More columns for the full gallery since there is no sidebar */
}

h2 {
  font-family: inherit;
  margin-bottom: 1.5rem;
  border-bottom: 2px solid #555;
  padding-bottom: 0.5rem;
  text-align: left;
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
  /* Using multi-column layout for a "masonry" effect */
  column-count: 2; /* 2 columns ensures larger images */
  column-gap: 2rem;
  width: 100%;
}

.art-card {
  background: #2a2a2a;
  border: 1px solid #444;
  border-radius: 8px;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  break-inside: avoid; /* Prevents a card from splitting across columns */
  margin-bottom: 2rem; /* Creates the gap between stacked cards */
  animation: fadeIn 0.4s ease forwards;
}

@keyframes fadeIn {
  from { opacity: 0; transform: translateY(10px); }
  to { opacity: 1; transform: translateY(0); }
}

.art-img-container {
  width: 100%;
  /* Removed fixed aspect ratio to let images dictate height */
  background: #222;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}

.art-image {
  width: 100%;
  height: auto; /* Let the image keep its natural aspect ratio */
  display: block;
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

/* --- Modal (Lightbox) --- */
.modal-backdrop {
  position: fixed;
  top: 0;
  left: 0;
  width: 100vw;
  height: 100vh;
  background: rgba(0, 0, 0, 0.85);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
  padding: 2rem;
  box-sizing: border-box;
}

.modal-content {
  position: relative;
  background: #252525;
  border-radius: 8px;
  max-width: 90vw;
  max-height: 90vh;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  box-shadow: 0 10px 30px rgba(0,0,0,0.8);
}

.modal-close-btn {
  position: absolute;
  top: 10px;
  right: 10px;
  background: rgba(0,0,0,0.5);
  color: #fff;
  border: none;
  border-radius: 50%;
  width: 36px;
  height: 36px;
  font-size: 1.5rem;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 10;
}

.modal-close-btn:hover {
  background: rgba(200, 50, 50, 0.8);
}

.modal-image {
  max-width: 100%;
  max-height: calc(90vh - 80px); /* Leave room for info area */
  object-fit: contain;
  display: block;
}

.modal-info {
  padding: 1rem;
  background: #202020;
  border-top: 1px solid #444;
}

.modal-caption {
  font-size: 1.1rem;
  margin: 0 0 0.5rem 0;
  color: #fff;
}

/* --- Mobile Responsiveness --- */
@media (max-width: 900px) {
  .nav-bar {
    padding: 0 1rem;
    height: auto;
    min-height: 60px;
    flex-wrap: wrap;
    justify-content: center;
    padding-bottom: 0.5rem;
  }

  .profile-pic-wrapper {
    margin-left: 0;
    margin-top: -50px;
    height: 90px;
    width: 90px;
  }

  .nav-actions {
    margin-left: 0;
    margin-top: 0.5rem;
    width: 100%;
    justify-content: center;
  }

  .nav-links {
    flex-wrap: wrap;
    justify-content: center;
  }

  .links-btn {
    position: static;
    width: auto;
    height: auto;
    border-radius: 20px;
    padding: 0.5rem 1.2rem;
    font-size: 1rem;
    display: inline-block;
  }

  .main-content {
    margin-top: 280px; /* Increased to prevent overlap with wrapped nav bar */
    padding: 1rem 2rem;
    flex-direction: column;
  }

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

  .sidebar {
    max-width: 100%;
  }

  .content-area {
    width: 100%;
  }

  .art-grid {
    column-count: 2; /* 2 columns on medium screens */
  }
}

@media (max-width: 600px) {
  .art-grid {
    column-count: 1; /* 1 column on small screens */
  }
}

/* Contact page styles */
.contact-card {
  background: #2a2a2a;
  border: 1px solid #444;
  border-radius: 8px;
  padding: 3rem 2rem;
  max-width: 600px;
  margin: 0 auto;
  text-align: center;
}

.contact-methods {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.contact-method {
  background: #333;
  padding: 1.2rem;
  border-radius: 8px;
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.contact-method a {
  color: #aaaaff;
  text-decoration: none;
  font-weight: bold;
}

.contact-method a:hover {
  text-decoration: underline;
}

/* Links Modal styles */
.links-modal-content {
  padding: 2rem;
  width: 100%;
  max-width: 400px;
  background: #252525;
  border-radius: 30px;
}

.links-list {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  margin-top: 1.5rem;
}

.link-item {
  background: #333;
  color: #fff;
  text-decoration: none;
  padding: 1rem;
  border-radius: 50px;
  font-weight: bold;
  border: 1px solid #555;
  transition: background 0.2s, transform 0.2s;
  text-align: center;
  font-size: 1.1rem;
}

.link-item:hover {
  background: #4a4a4a;
  transform: translateY(-2px);
}
</style>
