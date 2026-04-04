<script setup>
import { ref, onMounted } from 'vue';

const goal = ref(null);
const donors = ref([]);
const loading = ref(true);

function openDonate() {
  const w = 500, h = 700;
  const left = Math.round((screen.width - w) / 2);
  const top = Math.round((screen.height - h) / 2);
  window.open('https://ko-fi.com/slogoc', 'kofi_donate',
    `width=${w},height=${h},top=${top},left=${left},scrollbars=yes,resizable=yes`);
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

function fmtAmount(n) {
  return '$' + Number(n).toFixed(2);
}

function fmtDate(iso) {
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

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
        <button class="donate-btn" @click="openDonate">Donate</button>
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
  flex-shrink: 0;
}
.donate-btn:hover { background: #fff; transform: scale(1.02); }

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
