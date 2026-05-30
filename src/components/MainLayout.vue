<script setup>
// ─── MainLayout ─────────────────────────────────────────────────────────────
// The landing-page shell ("/"). Renders the header, one of the six tab
// components, and the art lightbox modal when an artwork is clicked.
//
// Routing model: there's only one *real* route here ("/"). Tabs (Home,
// Gallery, Commissions, etc.) are switched in-page using URL hashes
// (#gallery, #commissions...) so the browser back/forward buttons still work
// without triggering a SPA route change. The home tab uses no hash so the
// URL stays clean.

import { ref, watch, onMounted, onUnmounted } from 'vue';

import AppHeader from './AppHeader.vue';
import HomeTab from './HomeTab.vue';
import GalleryTab from './GalleryTab.vue';
import CommissionsTab from './CommissionsTab.vue';
import QueueTab from './QueueTab.vue';
import ContactTab from './ContactTab.vue';
import DonorsTab from './DonorsTab.vue';
import ArtModal from './ArtModal.vue';

// Whitelist of tab names — anything else in the URL hash is treated as "home".
// Acts as both validation (preventing junk hashes from breaking the UI) and
// as the single source of truth for valid tab keys.
const VALID_TABS = ['home', 'gallery', 'commissions', 'queue', 'contact', 'donors'];

// `document.title` shown in the browser tab when each tab is active.
// Helps with SEO + makes browser history more readable.
const TAB_TITLES = {
  home:        'Slogoc — Commission',
  gallery:     'Gallery — Slogoc',
  commissions: 'Commissions & Prices — Slogoc',
  queue:       'Commission Queue — Slogoc',
  contact:     'Contact — Slogoc',
  donors:      'Donors — Slogoc',
};

// Read the current URL hash, strip the `#`, and validate it.
// Used both on initial mount and whenever the user uses back/forward.
function tabFromHash() {
  const hash = window.location.hash.replace('#', '');
  return VALID_TABS.includes(hash) ? hash : 'home';
}

// The currently-active tab. Seeded from the URL so deep-links like
// /#commissions land on the right tab.
const activeTab = ref(tabFromHash());

// Side-effects when the user clicks a tab button:
//   1. Update the document title.
//   2. Update the URL hash (or strip it on Home).
// Using replaceState (not pushState) for Home means we don't pile up history
// entries every time someone clicks Home → Gallery → Home → Gallery.
watch(activeTab, (tab) => {
  document.title = TAB_TITLES[tab] ?? TAB_TITLES.home;
  if (tab === 'home') {
    history.replaceState(null, '', window.location.pathname + window.location.search);
  } else {
    window.location.hash = tab;
  }
});

// When the user hits the browser back/forward buttons, the hash changes
// without us triggering the watch above. Sync activeTab from the URL.
const onHashChange = () => { activeTab.value = tabFromHash(); };

onMounted(() => {
  window.addEventListener('hashchange', onHashChange);
});

onUnmounted(() => {
  window.removeEventListener('hashchange', onHashChange);
});

// ─── Art lightbox state ─────────────────────────────────────────────────────
// All tabs emit 'openModal' with an artwork object; we store it here and
// render <ArtModal> at the bottom. Set to null to close.
const selectedImage = ref(null);

function openModal(art) {
  selectedImage.value = art;
}

function closeModal() {
  selectedImage.value = null;
}
</script>

<template>
  <AppHeader 
    v-model:activeTab="activeTab" 
  />

  <HomeTab 
    v-if="activeTab === 'home'" 
    @openModal="openModal" 
  />
  <GalleryTab 
    v-else-if="activeTab === 'gallery'" 
    @openModal="openModal" 
  />
  <CommissionsTab
    v-else-if="activeTab === 'commissions'"
    @openModal="openModal"
  />
  <QueueTab 
    v-else-if="activeTab === 'queue'" 
  />
  <ContactTab 
    v-else-if="activeTab === 'contact'" 
  />
  <DonorsTab
    v-else-if="activeTab === 'donors'"
  />
  <ArtModal 
    v-if="selectedImage" 
    :image="selectedImage" 
    @close="closeModal" 
  />

</template>

<style>
/* Global styles or shared component styles that might be needed */
.main-content {
  margin-top: 0;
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

h2 {
  font-family: inherit;
  margin-bottom: 1.5rem;
  border-bottom: 2px solid var(--bg-lighter);
  padding-bottom: 0.5rem;
  text-align: left;
}

.blog-placeholder {
  background: var(--bg-panel);
  border: 1px solid var(--accent-base);
  border-radius: 8px;
  padding: 1.5rem;
  margin-bottom: 1.5rem;
  text-align: left;
}

.skeleton-line {
  height: 12px;
  background: var(--accent-base);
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
  background: var(--bg-lighter);
}

.art-grid {
  /* Using multi-column layout for a "masonry" effect */
  column-count: 2; /* 2 columns ensures larger images */
  column-gap: 2rem;
  width: 100%;
}

.art-card {
  background: var(--bg-panel);
  border: 1px solid var(--accent-base);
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
  background: var(--bg-panel);
  border-top: 1px solid var(--accent-base);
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
  color: var(--accent-light);
  padding: 0.2rem 0.5rem;
  border-radius: 4px;
}

/* --- Mobile Responsiveness --- */
@media (max-width: 900px) {
  .main-content {
    margin-top: 0;
    padding: 1rem 2rem;
    flex-direction: column;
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

@media (max-width: 480px) {
  .main-content {
    margin-top: 0;
    padding: 1rem 0.75rem;
  }
}
</style>
