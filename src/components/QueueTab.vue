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
      <p class="queue-subtitle">Check the status of your commission using your Order #ID</p>
      
      <div v-if="loading" style="color: #ccc;">Loading queue...</div>
      <div v-else-if="error" class="error-msg">{{ error }}</div>
      <div v-else-if="queue.length === 0" class="empty-msg">No active commissions in the queue.</div>
      
      <div v-else class="queue-grid">
        <div v-for="item in queue" :key="item.id" class="queue-card">
          <div class="queue-card-top">
            <span class="queue-id">#{{ item.id }}</span>
            <span class="queue-status" :style="{ background: statusColor(item.status) + '22', color: statusColor(item.status), borderColor: statusColor(item.status) }">
              {{ statusLabel(item.status) }}
            </span>
          </div>
          <div class="queue-det">
            <div class="queue-name">{{ item.name }}</div>
            <div class="queue-type">{{ typeLabel(item.commission_type) }}</div>
            <div class="queue-date">{{ new Date(item.created_at).toLocaleDateString() }}</div>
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
  color: #aaa;
  margin-top: -10px;
  margin-bottom: 2rem;
}

.queue-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
  gap: 1.5rem;
}

.queue-card {
  background: #2a2a2a;
  border: 1px solid #444;
  border-radius: 8px;
  padding: 1.5rem;
  display: flex;
  flex-direction: column;
  gap: 1rem;
  transition: transform 0.2s, border-color 0.2s;
}

.queue-card:hover {
  transform: translateY(-2px);
  border-color: #666;
}

.queue-card-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  border-bottom: 1px solid #444;
  padding-bottom: 1rem;
}

.queue-id {
  font-size: 1.5rem;
  font-weight: bold;
  color: #fff;
}

.queue-status {
  padding: 0.3rem 0.8rem;
  border-radius: 20px;
  font-size: 0.85rem;
  font-weight: bold;
  border: 1px solid;
}

.queue-det {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.queue-name {
  color: #ddd;
  font-size: 1.2rem;
  font-weight: bold;
}

.queue-type {
  color: #aaaaff;
  font-size: 0.95rem;
}

.queue-date {
  color: #888;
  font-size: 0.85rem;
}

.error-msg {
  color: #ff8888;
  padding: 1rem;
  background: #2a2a2a;
  border-radius: 8px;
  border: 1px solid #444;
}

.empty-msg {
  color: #aaa;
  font-style: italic;
  padding: 2rem;
  background: #2a2a2a;
  border-radius: 8px;
  text-align: center;
  border: 1px solid #444;
}
</style>
