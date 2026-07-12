<script setup>
import { ref, watch, onMounted, onUnmounted, defineAsyncComponent } from 'vue';

import AppHeader from './AppHeader.vue';
import HomeTab from './HomeTab.vue';
import GalleryTab from './GalleryTab.vue';
import CommissionsTab from './CommissionsTab.vue';
import QueueTab from './QueueTab.vue';
import ContactTab from './ContactTab.vue';
import DonorsTab from './DonorsTab.vue';
import ArtModal from './ArtModal.vue';

const AdminDashboard = defineAsyncComponent(() => import('./AdminDashboard.vue'));

const VALID_TABS = ['home', 'gallery', 'commissions', 'queue', 'contact', 'donors', 'admin'];

function tabFromHash() {
  const hash = window.location.hash.replace('#', '');
  return VALID_TABS.includes(hash) ? hash : 'home';
}

const activeTab = ref(tabFromHash());

watch(activeTab, (tab) => {
  if (tab === 'home') {
    history.replaceState(null, '', window.location.pathname + window.location.search);
  } else {
    window.location.hash = tab;
  }
});

const onHashChange = () => { activeTab.value = tabFromHash(); };

onMounted(() => {
  window.addEventListener('hashchange', onHashChange);
});

onUnmounted(() => {
  window.removeEventListener('hashchange', onHashChange);
});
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
  <AdminDashboard
    v-else-if="activeTab === 'admin'"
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
  padding: clamp(1.5rem, 4vw, 3.5rem) clamp(1rem, 5vw, 4rem);
  display: flex;
  gap: clamp(1.5rem, 4vw, 3.5rem);
  max-width: 1400px;
  margin-left: auto;
  margin-right: auto;
  flex-wrap: wrap; /* Allows stacking on small screens */
}

.sidebar {
  flex: 1;
  max-width: 360px;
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
  border-bottom: 1px solid var(--border-subtle);
  padding-bottom: 0.8rem;
  text-align: left;
  color: var(--text-primary);
  font-size: clamp(1.25rem, 2vw, 1.65rem);
  letter-spacing: -.025em;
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
  column-gap: 1.25rem;
  width: 100%;
}

.art-card {
  background: linear-gradient(145deg, rgba(28, 26, 54, .84), rgba(15, 14, 31, .92));
  border: 1px solid var(--border-subtle);
  border-radius: 18px;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  break-inside: avoid; /* Prevents a card from splitting across columns */
  margin-bottom: 1.25rem; /* Creates the gap between stacked cards */
  animation: fadeIn 0.4s ease forwards;
  box-shadow: 0 18px 48px rgba(0,0,0,.2);
  transition: transform .24s ease, border-color .24s ease, box-shadow .24s ease;
}
.art-card:hover {
  transform: translateY(-3px);
  border-color: var(--border-strong);
  box-shadow: 0 24px 58px rgba(0,0,0,.3);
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
  transform: scale(1.025);
}

.art-caption-area {
  padding: .85rem 1rem 1rem;
  background: rgba(14,13,29,.76);
  border-top: 1px solid var(--border-subtle);
  text-align: left;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.art-caption {
  font-size: 0.95rem;
  margin: 0;
  color: var(--text-secondary);
  line-height: 1.5;
}

.art-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
}

.art-tag {
  font-size: 0.75rem;
  background: rgba(156, 112, 255, 0.1);
  border: 1px solid rgba(176, 145, 255, .14);
  color: #cbb8f5;
  padding: 0.2rem 0.5rem;
  border-radius: 999px;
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
