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
  <div class="top-tab"></div>
  <div class="nav-bar">
    <div class="profile-pic-wrapper">
      <!-- To use assets dynamically or as static imports, it's safer to use Vite's standard approach -->
      <!-- But since we moved it to a component, the relative path to assets changes -->
      <img src="../assets/profileImages/SlogocPFP.jpg" class="profile-pic" alt="Profile" />
    </div>
    <div class="nav-actions">
      <nav class="nav-links">
        <button
          class="nav-btn"
          :class="{ active: activeTab === 'home' }"
          @click="navClick('home')">Home</button>
        <button
          class="nav-btn"
          :class="{ active: activeTab === 'gallery' }"
          @click="navClick('gallery')">Gallery</button>
        <button
          class="nav-btn"
          :class="{ active: activeTab === 'comics' }"
          @click="navClick('comics')">Commissions</button>
        <button
          class="nav-btn"
          :class="{ active: activeTab === 'queue' }"
          @click="navClick('queue')">Queue</button>
        <button
          class="nav-btn"
          :class="{ active: activeTab === 'contact' }"
          @click="navClick('contact')">Contact</button>
      </nav>
      <div class="social-icons">
        <a href="https://instagram.com/slogoc" target="_blank" title="Instagram" @click="haptic()">
          <img src="../assets/icons/instagram.svg" alt="Instagram" />
        </a>
        <a href="https://toyhou.se/slogoc" target="_blank" title="Toyhouse" @click="haptic()">
          <img src="../assets/icons/toyhouse.svg" alt="Toyhouse" />
        </a>
        <a href="https://artfight.net/~Slogoc" target="_blank" title="Artfight" @click="haptic()">
          <img src="../assets/icons/artfight.png" alt="Artfight" />
        </a>
        <a href="mailto:slogoc@slogoc.com" title="Email" @click="haptic()">
          <img src="../assets/icons/email.png" alt="Email" />
        </a>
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
  background-image: url('../assets/profileImages/Slogoc Background.jpeg');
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
  margin-top: -60px; /* Overlaps the banner */
  border: 4px solid var(--bg-dark); /* Match site background to create a cutout effect */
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
  justify-content: flex-start;
  flex-grow: 1;
  margin-left: 2rem;
}

.nav-links {
  display: flex;
  gap: 1rem;
}

.nav-btn {
  background: rgba(49, 33, 113, 0.7); /* var(--bg-lighter) */
  color: #fff;
  border: 1px solid rgba(255, 255, 255, 0.1);
  padding: 0.5rem 1.2rem;
  border-radius: 20px;
  cursor: pointer;
  font-weight: bold;
  backdrop-filter: blur(4px);
}

.nav-btn:hover {
  background: rgba(94, 64, 156, 0.8); /* var(--accent-base) */
}

.nav-btn.active {
  background: rgba(140, 99, 197, 0.8); /* var(--accent-light) */
}

.social-icons {
  position: absolute;
  top: -75px;
  right: 2rem;
  display: flex;
  flex-direction: row;
  gap: 8px;
  z-index: 20;
  flex-wrap: nowrap;
}

.social-icons a {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  background: var(--bg-panel);
  border: 2px solid var(--accent-base);
  border-radius: 50%;
  transition: all 0.2s;
  box-shadow: 0 4px 6px rgba(0,0,0,0.5);
}

.social-icons a:hover {
  background: var(--accent-base);
  border-color: var(--accent-light);
  transform: scale(1.1);
}

.social-icons img {
  width: 20px;
  height: 20px;
}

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

  .social-icons {
    position: static;
    flex-direction: row;
    margin-top: 1rem;
    justify-content: center;
    width: 100%;
    gap: 1rem;
  }
}

@media (max-width: 480px) {
  .top-tab {
    height: 70px;
  }

  .nav-bar {
    top: 70px;
  }

  .profile-pic-wrapper {
    height: 72px;
    width: 72px;
    margin-top: -36px;
  }

  .nav-btn {
    padding: 0.4rem 0.85rem;
    font-size: 0.85rem;
  }

  .social-icons a {
    width: 32px;
    height: 32px;
  }

  .social-icons img {
    width: 17px;
    height: 17px;
  }
}
</style>
