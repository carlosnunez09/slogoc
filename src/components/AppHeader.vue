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
  <header class="site-header">
    <div class="hero-banner">
      <div class="hero-orb hero-orb-one"></div>
      <div class="hero-orb hero-orb-two"></div>
      <div class="hero-copy">
        <span class="hero-eyebrow">Digital artist · commissions</span>
        <h1>SLOGOC<span class="hero-dot">.</span></h1>
        <p>Character art with a little chaos and a lot of color.</p>
      </div>
    </div>

    <div class="nav-bar">
      <button class="mini-brand" aria-label="Go home" @click="navClick('home')">S</button>
      <div class="nav-actions">
        <div class="nav-scroll-wrap">
          <nav class="nav-links" aria-label="Primary navigation">
            <button class="nav-btn" :class="{ active: activeTab === 'home' }" @click="navClick('home')">Home</button>
            <button class="nav-btn" :class="{ active: activeTab === 'gallery' }" @click="navClick('gallery')">Gallery</button>
            <button class="nav-btn" :class="{ active: activeTab === 'commissions' }" @click="navClick('commissions')">Commissions</button>
            <button class="nav-btn" :class="{ active: activeTab === 'queue' }" @click="navClick('queue')">Queue</button>
            <button class="nav-btn" :class="{ active: activeTab === 'contact' }" @click="navClick('contact')">Contact</button>
            <button class="nav-btn" :class="{ active: activeTab === 'donors' }" @click="navClick('donors')">Donors</button>
          </nav>
        </div>
      </div>
      <div class="social-icons">
        <a href="https://instagram.com/slogoc" target="_blank" rel="noopener" aria-label="Instagram" @click="haptic()">
          <img src="../assets/icons/instagram.svg" alt="" width="16" height="16" />
        </a>
        <a href="https://toyhou.se/slogoc" target="_blank" rel="noopener" aria-label="Toyhouse" @click="haptic()">
          <img src="../assets/icons/toyhouse.svg" alt="" width="16" height="16" />
        </a>
        <a href="https://artfight.net/~Slogoc" target="_blank" rel="noopener" aria-label="Artfight" @click="haptic()">
          <img src="../assets/icons/artfight.svg" alt="" width="16" height="16" />
        </a>
        <a href="mailto:slogoc@slogoc.com" aria-label="Email" class="email-icon" @click="haptic()">@</a>
      </div>
    </div>
  </header>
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
    -webkit-overflow-scrolling: touch;
  }

  .nav-links {
    flex-wrap: nowrap;
    width: max-content;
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

/* 2026 editorial header */
.site-header { position: relative; }
.hero-banner {
  height: clamp(180px, 25vw, 300px);
  position: relative;
  overflow: hidden;
  display: grid;
  place-items: center;
  isolation: isolate;
  background:
    linear-gradient(125deg, rgba(16, 11, 36, .92), rgba(33, 21, 65, .65)),
    repeating-linear-gradient(110deg, transparent 0 40px, rgba(255,255,255,.018) 40px 41px);
}
.hero-banner::after {
  content: '';
  position: absolute;
  inset: 0;
  z-index: -1;
  background: linear-gradient(to bottom, transparent 50%, var(--bg-dark));
}
.hero-orb { position: absolute; z-index: -2; border-radius: 999px; filter: blur(3px); }
.hero-orb-one {
  width: min(50vw, 560px);
  aspect-ratio: 1;
  left: -8%;
  top: -105%;
  background: radial-gradient(circle at 65% 65%, rgba(197, 155, 255, .7), rgba(102, 48, 201, .15) 55%, transparent 68%);
}
.hero-orb-two {
  width: min(42vw, 460px);
  aspect-ratio: 1;
  right: -5%;
  bottom: -120%;
  background: radial-gradient(circle at 35% 35%, rgba(77, 119, 255, .48), rgba(65, 33, 142, .12) 55%, transparent 70%);
}
.hero-copy { padding: 1.5rem; text-align: center; }
.hero-eyebrow {
  color: #c9b6f6;
  font-size: clamp(.65rem, 1.2vw, .78rem);
  font-weight: 750;
  letter-spacing: .2em;
  text-transform: uppercase;
}
.hero-copy h1 {
  margin: .2rem 0;
  font-size: clamp(3.2rem, 9vw, 7rem);
  line-height: .9;
  letter-spacing: -.065em;
  color: #fff;
  text-shadow: 0 10px 40px rgba(116, 76, 205, .38);
}
.hero-dot { color: var(--accent-vivid); }
.hero-copy p { margin: .65rem 0 0; color: var(--text-secondary); font-size: clamp(.8rem, 1.5vw, 1rem); }

.nav-bar {
  height: 68px;
  padding: 0 max(1rem, calc((100vw - 1400px) / 2));
  gap: 1.2rem;
  background: rgba(8, 8, 20, .76);
  border-color: var(--border-subtle);
  backdrop-filter: blur(20px) saturate(140%);
  box-shadow: 0 10px 30px rgba(0,0,0,.14);
}
.mini-brand {
  width: 38px;
  height: 38px;
  flex: 0 0 38px;
  display: grid;
  place-items: center;
  padding: 0;
  border-radius: 12px;
  background: var(--accent-gradient);
  color: #110b20;
  font-size: .95rem;
  font-weight: 850;
  box-shadow: 0 8px 22px rgba(139, 91, 240, .25);
}
.nav-actions { margin-left: 0; }
.nav-links { gap: .25rem; }
.nav-btn {
  position: relative;
  padding: .65rem .9rem;
  border: 0;
  border-radius: 9px;
  background: transparent;
  color: var(--text-muted);
  font-size: .82rem;
  font-weight: 650;
  backdrop-filter: none;
}
.nav-btn:hover { background: rgba(255,255,255,.045); color: #fff; }
.nav-btn.active { background: rgba(156, 112, 255, .13); color: #fff; }
.nav-btn.active::after {
  content: '';
  position: absolute;
  left: 25%;
  right: 25%;
  bottom: 3px;
  height: 2px;
  border-radius: 2px;
  background: var(--accent-vivid);
  box-shadow: 0 0 8px var(--accent-vivid);
}
.social-icons { padding: 0; gap: .35rem; }
.social-icons a {
  width: 34px;
  height: 34px;
  box-sizing: border-box;
  border-color: var(--border-subtle);
  background: rgba(255,255,255,.035);
}
.social-icons a:hover {
  background: rgba(169, 124, 255, .16);
  border-color: var(--border-strong);
  transform: translateY(-2px);
}
.email-icon { color: var(--accent-light); font-weight: 800; font-size: .85rem; }

@media (max-width: 1050px) {
  .nav-bar { height: 64px; padding: 0 1rem; flex-wrap: nowrap; }
  .social-icons { width: auto; margin: 0; }
}
@media (max-width: 760px) {
  .hero-banner { height: 190px; }
  .nav-bar { gap: .55rem; }
  .mini-brand { display: none; }
  .nav-links { flex-wrap: nowrap; width: max-content; }
  .nav-actions { width: auto; margin: 0; }
  .social-icons a:nth-child(2),
  .social-icons a:nth-child(3) { display: none; }
}
@media (max-width: 480px) {
  .hero-banner { height: 170px; }
  .nav-bar { min-height: 60px; height: 60px; padding: 0 .65rem; flex-wrap: nowrap; }
  .nav-actions { margin-top: 0; }
  .nav-btn { padding: .55rem .7rem; font-size: .78rem; }
  .social-icons { width: auto; }
  .social-icons a { width: 30px; height: 30px; }
}
</style>
