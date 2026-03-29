<script setup>
import { useHaptics } from '../composables/useHaptics.js';

const props = defineProps({
  activeTab: {
    type: String,
    required: true
  }
});

const emit = defineEmits(['update:activeTab']);

const { haptic } = useHaptics();

function navClick(tab) {
  haptic();
  emit('update:activeTab', tab);
}
</script>

<template>
  <!-- Banner (background only, no icons) -->
  <div class="top-tab">
    <img src="../assets/profileImages/slogoc Background.png" class="banner-img" alt="" fetchpriority="high" loading="eager" width="1200" height="100" />
  </div>

  <!-- Nav bar: profile pic + nav links + social icons -->
  <div class="nav-bar">
    <div class="profile-pic-wrapper">
      <img src="../assets/profileImages/SlogocPFP.jpg" class="profile-pic" alt="Profile" fetchpriority="high" loading="eager" width="110" height="110" />
    </div>
    <div class="nav-actions">
      <div class="nav-scroll-wrap">
        <nav class="nav-links">
          <button class="nav-btn" :class="{ active: activeTab === 'home' }"        @click="navClick('home')">Home</button>
          <button class="nav-btn" :class="{ active: activeTab === 'gallery' }"     @click="navClick('gallery')">Gallery</button>
          <button class="nav-btn" :class="{ active: activeTab === 'commissions' }"  @click="navClick('commissions')">Commissions</button>
          <button class="nav-btn" :class="{ active: activeTab === 'queue' }"       @click="navClick('queue')">Queue</button>
          <button class="nav-btn" :class="{ active: activeTab === 'contact' }"     @click="navClick('contact')">Contact</button>
        </nav>
      </div>
    </div>
    <div class="social-icons">
      <a href="https://instagram.com/slogoc" target="_blank" title="Instagram" @click="haptic()">
        <img src="../assets/icons/instagram.svg" alt="Instagram" width="16" height="16" />
      </a>
      <a href="https://toyhou.se/slogoc" target="_blank" title="Toyhouse" @click="haptic()">
        <img src="../assets/icons/toyhouse.svg" alt="Toyhouse" width="16" height="16" />
      </a>
      <a href="https://artfight.net/~Slogoc" target="_blank" title="Artfight" @click="haptic()">
        <img src="../assets/icons/artfight.png" alt="Artfight" width="16" height="16" style="object-fit: contain;" />
      </a>
      <a href="mailto:slogoc@slogoc.com" title="Email" @click="haptic()">
        <img src="../assets/icons/email.png" alt="Email" width="16" height="16" />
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
  margin-left: auto;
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
  overflow: hidden;
}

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

/* ── 900px ──────────────────────────────────────────────────── */
@media (max-width: 900px) {
  .nav-bar {
    padding: 0.5rem 1rem 0.75rem;
    height: auto;
    min-height: 60px;
    flex-wrap: wrap;
    justify-content: flex-start;
  }

  .profile-pic-wrapper {
    margin-left: 1rem;
    margin-top: -50px;
    height: 90px;
    width: 90px;
  }

  .nav-actions {
    margin-left: 0;
    margin-top: 0.5rem;
    width: 100%;
    min-width: 0;
    justify-content: center;
  }

  .nav-links {
    flex-wrap: wrap;
    justify-content: center;
  }

  .social-icons {
    gap: 5px;
    padding-right: 0.25rem;
  }
}

/* ── 480px ──────────────────────────────────────────────────── */
@media (max-width: 480px) {
  .top-tab {
    height: 70px;
  }

  .profile-pic-wrapper {
    height: 72px;
    width: 72px;
    margin-top: -36px;
    margin-left: 0.75rem;
  }

  .nav-btn {
    padding: 0.4rem 0.85rem;
    font-size: 0.85rem;
    white-space: nowrap;
    flex-shrink: 0;
  }

  /* Scroll is on the wrapper so the page itself never overflows */
  .nav-scroll-wrap {
    overflow-x: auto;
    overflow-y: hidden;
    -webkit-overflow-scrolling: touch;
    scrollbar-width: none;
  }
  .nav-scroll-wrap::-webkit-scrollbar { display: none; }

  .nav-links {
    flex-wrap: nowrap;
    width: max-content;
  }

  /* Right-edge fade hinting there's more to scroll */
  .nav-scroll-wrap::after {
    content: '';
    position: absolute;
    top: 0;
    right: 0;
    width: 48px;
    height: 100%;
    background: linear-gradient(to right, transparent, rgb(13 10 29 / 95%));
    pointer-events: none;
  }

  /* Swipe hint label */
  .nav-scroll-wrap::before {
    content: 'swipe ›';
    position: absolute;
    bottom: -16px;
    right: 0;
    font-size: 0.65rem;
    color: rgba(255,255,255,0.3);
    pointer-events: none;
    letter-spacing: 0.05em;
  }

  .social-icons {
    gap: 4px;
    padding-right: 0;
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
</style>
