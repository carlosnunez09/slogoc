<script setup>
// ─── AppHeader ──────────────────────────────────────────────────────────────
// Top-of-page banner + sticky navigation bar.
// Owns: the banner image, the round profile pic that overlaps the banner edge,
// the tab buttons (Home / Gallery / Commissions / Queue / Contact / Donors),
// and the row of social icons on the right.
//
// State pattern: `activeTab` is fully controlled by the parent (MainLayout)
// via `v-model:activeTab`. AppHeader never owns the state; clicking a button
// just emits `update:activeTab` and the parent decides what to do.

import { useHaptics } from '../composables/useHaptics.js';

const props = defineProps({
  // Which tab is currently selected — used to highlight the active button.
  // Controlled by the parent via v-model:activeTab.
  activeTab: {
    type: String,
    required: true
  }
});

// Emits the new tab name up to the parent (MainLayout) when a button is clicked.
const emit = defineEmits(['update:activeTab']);

const { haptic } = useHaptics();

// Called on every nav button click. Fires a tiny vibration on Android (no-op
// on iOS — see useHaptics.js) and notifies the parent of the new tab.
function navClick(tab) {
  haptic();
  emit('update:activeTab', tab);
}

</script>

<template>
  <!-- Banner (background only, no icons) -->
  <div class="top-tab">
    <img src="../assets/profileImages/slogoc Background.webp" class="banner-img" alt="" fetchpriority="high" loading="eager" width="1200" height="100" />
  </div>

  <!-- Nav bar: profile pic + nav links + social icons -->
  <div class="nav-bar">
    <div class="profile-pic-wrapper">
      <img src="../assets/profileImages/SlogocPFP.webp" class="profile-pic" alt="Slogoc" fetchpriority="high" loading="eager" width="118" height="118" />
    </div>
    <div class="nav-actions">
      <div class="nav-scroll-wrap">
        <nav class="nav-links">
          <button class="nav-btn" :class="{ active: activeTab === 'home' }"        @click="navClick('home')">Home</button>
          <button class="nav-btn" :class="{ active: activeTab === 'gallery' }"     @click="navClick('gallery')">Gallery</button>
          <button class="nav-btn" :class="{ active: activeTab === 'commissions' }"  @click="navClick('commissions')">Commissions</button>
          <button class="nav-btn" :class="{ active: activeTab === 'queue' }"       @click="navClick('queue')">Queue</button>
          <button class="nav-btn" :class="{ active: activeTab === 'contact' }"     @click="navClick('contact')">Contact</button>
          <button class="nav-btn" :class="{ active: activeTab === 'donors' }"      @click="navClick('donors')">Donors</button>
        </nav>
      </div>
    </div>
    <div class="social-icons">
      <a href="https://instagram.com/slogoc" target="_blank" rel="me noopener" title="Instagram" @click="haptic()">
        <img src="../assets/icons/instagram.svg" alt="Instagram" width="16" height="16" />
      </a>
      <a href="https://toyhou.se/slogoc" target="_blank" rel="me noopener" title="Toyhouse" @click="haptic()">
        <img src="../assets/icons/toyhouse.svg" alt="Toyhouse" width="16" height="16" />
      </a>
      <a href="https://artfight.net/~Slogoc" target="_blank" rel="me noopener" title="Artfight" @click="haptic()">
        <img src="../assets/icons/artfight.webp" alt="Artfight" width="16" height="16" style="object-fit: contain;" />
      </a>
      <a href="mailto:slogoc@slogoc.com" rel="me" title="Email" @click="haptic()">
        <img src="../assets/icons/email.webp" alt="Email" width="16" height="16" />
      </a>
    </div>
  </div>
</template>

<style scoped>
/* ── Banner ─────────────────────────────────────────────────── */
.top-tab {
  position: relative;
  width: 100%;
  height: 100px;
  overflow: hidden;
  z-index: 1;
}

.banner-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: top center;
  display: block;
}

/* Social icons sit at the right end of the nav bar */
.social-icons {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
  padding-left: 0.75rem;
  padding-right: 0.5rem;
}

.social-icons a {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  background: var(--bg-panel);
  border: 1px solid var(--accent-base);
  border-radius: 50%;
  transition: all 0.2s;
}

.social-icons a:hover {
  background: var(--accent-base);
  border-color: var(--accent-light);
  transform: scale(1.1);
}

.social-icons img {
  width: 16px;
  height: 16px;
}

/* ── Nav bar ────────────────────────────────────────────────── */
.nav-bar {
  position: sticky;
  top: 0;
  width: 100%;
  height: 60px;
  display: flex;
  align-items: center;
  padding: 0 4rem;
  box-sizing: border-box;
  background: rgb(13 10 29 / 95%);
  border-bottom: 1px solid var(--accent-base);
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
  margin-top: -60px;
  border: 4px solid var(--bg-dark);
  background: var(--bg-dark);
}

.profile-pic {
  height: 120%;
  width: 120%;
  object-fit: cover;
  transform: scale(0.94) translate(6px, 2px);
}

.nav-actions {
  display: flex;
  align-items: center;
  flex-grow: 1;
  min-width: 0;
  margin-left: 2rem;
}

.nav-scroll-wrap {
  position: relative;
  width: 100%;
  min-width: 0;
  overflow-x: auto;
  overflow-y: hidden;
  scrollbar-width: none;
}
.nav-scroll-wrap::-webkit-scrollbar { display: none; }

.nav-links {
  display: flex;
  gap: 1rem;
}

.nav-btn {
  background: rgba(49, 33, 113, 0.7);
  color: #fff;
  border: 1px solid rgba(255, 255, 255, 0.1);
  padding: 0.5rem 1.2rem;
  border-radius: 20px;
  cursor: pointer;
  font-weight: bold;
  backdrop-filter: blur(4px);
}

.nav-btn:hover  { background: rgba(94, 64, 156, 0.8); }
.nav-btn.active { background: rgba(140, 99, 197, 0.8); }

/* ── 1050px — social icons drop below nav buttons ──────────── */
@media (max-width: 1050px) {
  .nav-bar {
    flex-wrap: wrap;
    height: auto;
    padding: 0.4rem 1.5rem 0.5rem;
  }

  .social-icons {
    width: 100%;
    justify-content: flex-start;
    padding-left: 0;
    padding-right: 0;
    margin-top: 0.25rem;
  }
}

/* ── 900px ──────────────────────────────────────────────────── */
@media (max-width: 900px) {
  .nav-bar {
    padding: 0.35rem 0.75rem 0.5rem;
    height: auto;
    min-height: 0;
    flex-wrap: wrap;
    justify-content: flex-start;
  }

  .profile-pic-wrapper {
    margin-left: 0.75rem;
    margin-top: -40px;
    height: 70px;
    width: 70px;
  }

  .nav-actions {
    margin-left: 0;
    margin-top: 0.35rem;
    width: 100%;
    min-width: 0;
    justify-content: center;
  }

  .nav-links {
    flex-wrap: nowrap;
    width: max-content;
    gap: 0.5rem;
  }

  .nav-scroll-wrap {
    -webkit-overflow-scrolling: touch;
  }

  .nav-btn {
    padding: 0.35rem 0.85rem;
    font-size: 0.82rem;
    white-space: nowrap;
    flex-shrink: 0;
  }

  .social-icons {
    gap: 4px;
    padding-right: 0.1rem;
    margin-top: 0.2rem;
  }

  .social-icons a {
    width: 26px;
    height: 26px;
  }

  .social-icons img {
    width: 13px;
    height: 13px;
  }
}

/* ── 480px ──────────────────────────────────────────────────── */
@media (max-width: 480px) {
  .top-tab {
    height: 55px;
  }

  .profile-pic-wrapper {
    height: 56px;
    width: 56px;
    margin-top: -28px;
    margin-left: 0.6rem;
    border-width: 3px;
  }

  .nav-btn {
    padding: 0.3rem 0.7rem;
    font-size: 0.78rem;
  }

  .social-icons a {
    width: 24px;
    height: 24px;
  }
}
</style>
