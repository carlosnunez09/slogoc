<script setup>
import { ref, onMounted } from 'vue';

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

function statusColor(status) {
  const colors = {
    pending: '#d4a017',
    accepted: '#44bb44',
    in_progress: '#4488ff',
  };
  return colors[status] || '#888';
}

function statusLabel(status) {
  const labels = {
    pending: 'Pending',
    accepted: 'Accepted',
    in_progress: 'In Progress',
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
      <div v-else-if="queue.length === 0" class="empty-msg">No active commissions in the queue.</div>
      
      <div v-else class="queue-list">
        <div v-for="item in queue" :key="item.id" class="queue-list-item">
          <div class="queue-id-col">
            <span class="queue-id">#{{ item.id }}</span>
          </div>
          <div class="queue-info-col">
            <div class="queue-name">{{ item.name }}</div>
            <div class="queue-type">{{ typeLabel(item.commission_type) }}</div>
          </div>
          <div class="queue-date-col">
            <div class="queue-date">{{ new Date(item.created_at).toLocaleDateString() }}</div>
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

.queue-list {
  display: flex;
  flex-direction: column;
  gap: 0.8rem;
}

.queue-list-item {
  background: var(--bg-panel);
  border: 1px solid var(--accent-base);
  border-radius: 8px;
  padding: 1.2rem 1.5rem;
  display: flex;
  align-items: center;
  gap: 1.5rem;
  transition: transform 0.2s, border-color 0.2s;
}

.queue-list-item:hover {
  transform: translateX(4px);
  border-color: #666;
}

.queue-id-col {
  min-width: 80px;
}

.queue-id {
  font-size: 1.4rem;
  font-weight: bold;
  color: #fff;
}

.queue-info-col {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
}

.queue-name {
  color: #ddd;
  font-size: 1.15rem;
  font-weight: bold;
}

.queue-type {
  color: var(--accent-light);
  font-size: 0.9rem;
}

.queue-date-col {
  min-width: 100px;
  text-align: right;
}

.queue-date {
  color: #888;
  font-size: 0.85rem;
}

.queue-status-col {
  min-width: 130px;
  text-align: right;
}

.queue-status {
  padding: 0.3rem 0.8rem;
  border-radius: 20px;
  font-size: 0.85rem;
  font-weight: bold;
  border: 1px solid;
  display: inline-block;
  text-align: center;
}

@media (max-width: 600px) {
  .queue-list-item {
    flex-wrap: wrap;
    align-items: flex-start;
    gap: 0.5rem;
  }

  .queue-id-col {
    width: 100%;
    margin-bottom: 0.25rem;
    border-bottom: 1px solid var(--accent-base);
    padding-bottom: 0.5rem;
  }

  .queue-status-col {
    width: 100%;
    min-width: 0;
    text-align: left;
    margin-top: 0.25rem;
  }

  .queue-date-col {
    text-align: left;
    min-width: 0;
  }
}

@media (max-width: 480px) {
  .queue-list-item {
    padding: 0.9rem 1rem;
  }

  .queue-id {
    font-size: 1.1rem;
  }

  .queue-name {
    font-size: 1rem;
  }
}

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
</style>
