<script setup>
// ─── DonorsTab ──────────────────────────────────────────────────────────────
// Public "Donors" tab — lists everyone who's donated via Ko-fi, plus a
// progress bar for the currently active fundraising goal.
//
// Single GET to /api/donations returns { goal, donors } in one round trip.
// Donor records are stored when the Ko-fi webhook fires (see kofi-webhook.js).
//
// /// SUGGESTION: HomeTab also fetches /api/donations on mount and renders a
// /// smaller version of this widget. Combining into a useDonations() composable
// /// would let both tabs share the result instead of re-fetching when the user
// /// switches between them.

import { ref, onMounted } from 'vue';

// Current active goal, or null if there's no active goal in D1.
const goal = ref(null);
// Array of donor records, newest first (server-side sorted).
const donors = ref([]);
const loading = ref(true);

// Open Ko-fi in a new tab with noopener for security hygiene.
function openDonate() {
  window.open('https://ko-fi.com/slogoc', '_blank', 'noopener');
}

onMounted(async () => {
  try {
    const res = await fetch('/api/donations');
    if (res.ok) {
      const data = await res.json();
      goal.value = data.goal;
      donors.value = data.donors;
    }
  } catch (e) {
    console.error('Failed to load donations:', e);
  }
  loading.value = false;
});

// Format USD with 2 decimals — same helper exists in HomeTab.
function fmtAmount(n) {
  return '$' + Number(n).toFixed(2);
}

// "Mar 29, 2026" style — unambiguous, locale-aware.
function fmtDate(iso) {
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

// Progress bar fill % (0-100). Clamps overage so we never visually exceed 100.
function pct(goal) {
  if (!goal || goal.target_amount <= 0) return 0;
  return Math.min(100, Math.round((goal.raised / goal.target_amount) * 100));
}
</script>

<template>
  <div class="main-content">
    <div class="content-area full-width donors-page">

      <div class="donors-header">
        <div>
          <h1 class="donors-title">Donors</h1>
          <p class="donors-subtitle">Everyone who's supported the art — thank you so much.</p>
        </div>
        <div class="donate-actions">
          <button class="donate-btn" @click="openDonate">Donate</button>
          <a class="kofi-badge" href="https://ko-fi.com/slogoc" target="_blank" rel="noopener">
            <img src="https://storage.ko-fi.com/cdn/cup-border.png" alt="Ko-fi" class="kofi-cup" />
            Powered by Ko-fi
          </a>
        </div>
      </div>

      <!-- Active goal -->
      <div v-if="goal" class="goal-card">
        <div class="goal-title-row">
          <span class="goal-name">{{ goal.title }}</span>
          <span class="goal-tag">Active Goal</span>
        </div>
        <p v-if="goal.description" class="goal-desc">{{ goal.description }}</p>
        <div class="progress-track">
          <div class="progress-fill" :style="{ width: pct(goal) + '%' }"></div>
        </div>
        <div class="goal-amounts">
          <span><strong>{{ fmtAmount(goal.raised) }}</strong> raised</span>
          <span>{{ pct(goal) }}% of {{ fmtAmount(goal.target_amount) }}</span>
        </div>
      </div>

      <!-- Donor list -->
      <div v-if="loading" class="donors-empty">Loading...</div>
      <div v-else-if="donors.length === 0" class="donors-empty">No donors yet — be the first!</div>
      <ul v-else class="donor-list">
        <li v-for="(d, i) in donors" :key="i" class="donor-item">
          <span class="donor-name">{{ d.donor_name }}</span>
          <div class="donor-meta">
            <span class="donor-date">{{ fmtDate(d.created_at) }}</span>
            <span class="donor-amount">{{ fmtAmount(d.amount) }}</span>
          </div>
        </li>
      </ul>

    </div>

  </div>
</template>

<style scoped>
.donors-page {
  padding: 0;
  max-width: 720px;
}

.donors-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 1rem;
  padding-bottom: 1.25rem;
  border-bottom: 2px solid var(--accent-base);
  margin-bottom: 1.75rem;
}

.donors-title {
  color: #fff;
  font-size: 1.5rem;
  margin: 0 0 0.2rem;
  border: none;
  padding: 0;
}

.donors-subtitle {
  color: var(--accent-light);
  font-size: 0.85rem;
  margin: 0;
}

.donate-actions {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 0.5rem;
  flex-shrink: 0;
}

.donate-btn {
  display: inline-block;
  background: var(--accent-light);
  color: var(--bg-dark);
  font-weight: 700;
  font-size: 0.88rem;
  border: none;
  border-radius: 7px;
  padding: 0.6rem 1.4rem;
  cursor: pointer;
  transition: background 0.2s, transform 0.15s;
}
.donate-btn:hover { background: #fff; transform: scale(1.02); }

.kofi-badge {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  background: var(--accent-base);
  color: #fff;
  font-size: 0.72rem;
  font-weight: 600;
  border-radius: 5px;
  padding: 0.25rem 0.55rem;
  text-decoration: none;
  letter-spacing: 0.02em;
  transition: opacity 0.15s;
  white-space: nowrap;
}
.kofi-badge:hover { opacity: 0.85; }

.kofi-cup {
  width: 14px;
  height: 14px;
  object-fit: contain;
  filter: brightness(0) invert(1);
}

/* Goal card */
.goal-card {
  background: var(--bg-panel);
  border: 1px solid var(--accent-base);
  border-radius: 10px;
  padding: 1.25rem;
  margin-bottom: 2rem;
}

.goal-title-row {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  margin-bottom: 0.5rem;
}

.goal-name {
  font-size: 1rem;
  font-weight: 700;
  color: #fff;
}

.goal-tag {
  font-size: 0.68rem;
  background: var(--accent-base);
  color: var(--accent-light);
  border-radius: 4px;
  padding: 0.15rem 0.45rem;
  text-transform: uppercase;
  letter-spacing: 0.5px;
}

.goal-desc {
  font-size: 0.82rem;
  color: #aaa;
  margin: 0 0 0.85rem;
  line-height: 1.5;
}

.progress-track {
  background: var(--bg-dark);
  border-radius: 999px;
  height: 10px;
  width: 100%;
  overflow: hidden;
}

.progress-fill {
  height: 100%;
  border-radius: 999px;
  background-image: linear-gradient(-45deg, var(--accent-base), var(--accent-light), var(--accent-base));
  background-size: 200% 100%;
  animation: shimmer 3s linear infinite;
  transition: width 0.8s ease-in-out;
}

@keyframes shimmer {
  0%   { background-position: 200% 0; }
  100% { background-position: -200% 0; }
}

.goal-amounts {
  display: flex;
  justify-content: space-between;
  font-size: 0.78rem;
  color: #aaa;
  margin-top: 0.45rem;
}

.goal-amounts strong { color: var(--accent-light); }

/* Donor list */
.donor-list {
  list-style: none;
  padding: 0;
  margin: 0;
}

.donor-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0.85rem 0.25rem;
  border-bottom: 1px solid var(--bg-lighter);
}
.donor-item:last-child { border-bottom: none; }

.donor-name {
  font-size: 0.95rem;
  color: #e0e0e0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 60%;
}

.donor-meta {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  flex-shrink: 0;
}

.donor-amount {
  font-size: 0.9rem;
  font-weight: 700;
  color: var(--accent-light);
}

.donor-date {
  font-size: 0.72rem;
  color: #555;
}

.donors-empty {
  text-align: center;
  padding: 3rem 1rem;
  color: #555;
  font-size: 0.9rem;
}
</style>
