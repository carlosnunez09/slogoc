<script setup>
import { ref, computed, onMounted } from 'vue';

const queue = ref([]);
const loading = ref(true);
const error = ref('');

onMounted(async () => {
  try {
    const res = await fetch('/api/queue');
    if (!res.ok) throw new Error('Failed to load queue');
    queue.value = await res.json();
  } catch (e) {
    error.value = e.message;
  } finally {
    loading.value = false;
  }
});

const activeQueue = computed(() =>
  queue.value.filter(c => ['pending', 'accepted', 'in_progress'].includes(c.status))
);

const finishedQueue = computed(() =>
  queue.value.filter(c => c.status === 'completed')
    .sort((a, b) => new Date(b.updated_at) - new Date(a.updated_at))
);

function statusColor(status) {
  const colors = {
    pending: '#d4a017',
    accepted: '#44bb44',
    in_progress: '#4488ff',
    completed: '#aa66ff',
  };
  return colors[status] || '#888';
}

function statusLabel(status) {
  const labels = {
    pending: 'Pending',
    accepted: 'Accepted',
    in_progress: 'In Progress',
    completed: 'Completed',
  };
  return labels[status] || status;
}

function typeLabel(type) {
  const labels = {
    headshot: 'Headshot / Bust',
    halfbody: 'Half Body',
    fullbody: 'Full Body',
    reference_sheet: 'Reference Sheet',
    other: 'Other'
  };
  return labels[type] || type;
}
</script>

<template>
  <div class="main-content queue-page">
    <div class="content-area full-width">
      <h2>Open Commissions Queue</h2>
      <p class="queue-subtitle">Not sure where you are on the waitlist or the status of your commission? Check here!</p>

      <div v-if="loading" style="color: rgba(255,255,255,0.85);">Loading queue...</div>
      <div v-else-if="error" class="error-msg">{{ error }}</div>
      <div v-else-if="queue.length === 0" class="empty-msg">No commissions in the queue.</div>

      <div v-else class="queue-columns">

        <!-- ── Active ────────────────────────────────────────────── -->
        <div class="queue-column">
          <div class="column-header active-header">
            <span class="column-title">Active</span>
            <span class="column-count">{{ activeQueue.length }}</span>
          </div>
          <div v-if="activeQueue.length === 0" class="empty-msg column-empty">Nothing active right now.</div>
          <div v-else class="queue-list">
            <div v-for="item in activeQueue" :key="item.id" class="queue-list-item">
              <div class="queue-id-col">
                <span class="queue-id">#{{ item.id }}</span>
              </div>
              <div class="queue-info-col">
                <div class="queue-name">{{ item.name }}</div>
                <div class="queue-type">{{ typeLabel(item.commission_type) }}</div>
                <div class="queue-date">Submitted {{ new Date(item.created_at).toLocaleDateString() }}</div>
              </div>
              <div class="queue-status-col">
                <span class="queue-status" :style="{ background: statusColor(item.status) + '22', color: statusColor(item.status), borderColor: statusColor(item.status) }">
                  {{ statusLabel(item.status) }}
                </span>
              </div>
            </div>
          </div>
        </div>

        <!-- ── Finished ──────────────────────────────────────────── -->
        <div class="queue-column">
          <div class="column-header finished-header">
            <span class="column-title">Finished</span>
            <span class="column-count">{{ finishedQueue.length }}</span>
          </div>
          <div v-if="finishedQueue.length === 0" class="empty-msg column-empty">No finished commissions yet.</div>
          <div v-else class="queue-list">
            <div v-for="item in finishedQueue" :key="item.id" class="queue-list-item finished-item">
              <div class="queue-id-col">
                <span class="queue-id">#{{ item.id }}</span>
              </div>
              <div class="queue-info-col">
                <div class="queue-name">{{ item.name }}</div>
                <div class="queue-type">{{ typeLabel(item.commission_type) }}</div>
                <div class="queue-date">Submitted {{ new Date(item.created_at).toLocaleDateString() }}</div>
                <div class="queue-finished-date">Date Finished: {{ new Date(item.updated_at).toLocaleDateString() }}</div>
              </div>
              <div class="queue-status-col">
                <span class="queue-status" :style="{ background: statusColor(item.status) + '22', color: statusColor(item.status), borderColor: statusColor(item.status) }">
                  {{ statusLabel(item.status) }}
                </span>
              </div>
            </div>
          </div>
        </div>

      </div>
    </div>
  </div>
</template>

<style scoped>
.queue-page {
  display: flex !important;
  flex-direction: column;
}

.queue-subtitle {
  color: var(--accent-light);
  margin-top: -10px;
  margin-bottom: 2rem;
}

/* ─── Two-column layout ────────────────────────────────── */
.queue-columns {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 1.5rem;
  align-items: start;
}

.queue-column {
  display: flex;
  flex-direction: column;
  gap: 0.8rem;
}

.column-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0.6rem 1rem;
  border-radius: 8px;
  margin-bottom: 0.2rem;
}

.active-header {
  background: rgba(68, 187, 68, 0.08);
  border: 1px solid rgba(68, 187, 68, 0.25);
}

.finished-header {
  background: rgba(170, 102, 255, 0.08);
  border: 1px solid rgba(170, 102, 255, 0.25);
}

.column-title {
  font-size: 1rem;
  font-weight: bold;
  color: #ddd;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}

.column-count {
  font-size: 0.8rem;
  font-weight: bold;
  background: rgba(255, 255, 255, 0.08);
  color: #aaa;
  padding: 0.1rem 0.5rem;
  border-radius: 10px;
  min-width: 20px;
  text-align: center;
}

/* ─── Queue list ───────────────────────────────────────── */
.queue-list {
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
}

.queue-list-item {
  background: var(--bg-panel);
  border: 1px solid var(--accent-base);
  border-radius: 8px;
  padding: 1rem 1.2rem;
  display: flex;
  align-items: center;
  gap: 1rem;
  transition: transform 0.2s, border-color 0.2s;
}

.queue-list-item:hover {
  transform: translateX(3px);
  border-color: #666;
}

.finished-item {
  opacity: 0.82;
}
.finished-item:hover {
  opacity: 1;
}

.queue-id-col {
  min-width: 52px;
}

.queue-id {
  font-size: 1.25rem;
  font-weight: bold;
  color: #fff;
}

.queue-info-col {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
  min-width: 0;
}

.queue-name {
  color: #ddd;
  font-size: 1rem;
  font-weight: bold;
}

.queue-type {
  color: var(--accent-light);
  font-size: 0.85rem;
}

.queue-date {
  color: #666;
  font-size: 0.78rem;
}

.queue-finished-date {
  color: #aa66ff;
  font-size: 0.78rem;
  font-weight: bold;
  margin-top: 0.1rem;
}

.queue-status-col {
  flex-shrink: 0;
  text-align: right;
}

.queue-status {
  padding: 0.25rem 0.65rem;
  border-radius: 20px;
  font-size: 0.8rem;
  font-weight: bold;
  border: 1px solid;
  display: inline-block;
  white-space: nowrap;
}

/* ─── Empty / Error states ─────────────────────────────── */
.error-msg {
  color: #ff8888;
  padding: 1rem;
  background: var(--bg-panel);
  border-radius: 8px;
  border: 1px solid var(--accent-base);
}

.empty-msg {
  color: var(--accent-light);
  font-style: italic;
  padding: 2rem;
  background: var(--bg-panel);
  border-radius: 8px;
  text-align: center;
  border: 1px solid var(--accent-base);
}

.column-empty {
  padding: 1.2rem;
  font-size: 0.85rem;
}

/* ─── Responsive ───────────────────────────────────────── */
@media (max-width: 700px) {
  .queue-columns {
    grid-template-columns: 1fr;
    gap: 2rem;
  }
}

@media (max-width: 480px) {
  .queue-list-item {
    padding: 0.85rem 1rem;
    flex-wrap: wrap;
    align-items: flex-start;
    gap: 0.5rem;
  }

  .queue-id-col {
    width: 100%;
    padding-bottom: 0.4rem;
    border-bottom: 1px solid var(--accent-base);
    margin-bottom: 0.1rem;
  }

  .queue-status-col {
    width: 100%;
    text-align: left;
    margin-top: 0.2rem;
  }

  .queue-id {
    font-size: 1rem;
  }

  .queue-name {
    font-size: 0.95rem;
  }
}
</style>
