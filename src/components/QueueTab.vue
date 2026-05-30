<script setup>
// ─── QueueTab ───────────────────────────────────────────────────────────────
// Public-facing queue page. Two columns side-by-side:
//   - Active:   commissions currently in progress (any non-terminal status)
//   - Finished: commissions marked finished/completed, newest first
//
// Each active item shows a pipeline timeline so the client can see exactly
// which stage their commission is at (sketching → lining → ... → finished).
// Finished items, when an approved review exists, also show the review inline.
//
// Note: this view is intentionally read-only and shows everyone's queue
// position. Client identity is just the display name they submitted, not
// their email.

import { ref, computed, onMounted } from 'vue';
import { getPipeline, getStageIndex, ACTIVE_STAGES, FINISHED_STAGES } from '../utils/pipelines.js';

// SQLite timestamps are UTC but lack a 'Z' suffix — append it so the JS parser
// treats them as UTC and toLocaleDateString() converts to the viewer's timezone.
// Used everywhere we display a date pulled from D1.
function parseUTC(ts) {
  if (!ts) return new Date(NaN);
  return new Date(ts.replace(' ', 'T') + (ts.includes('Z') || ts.includes('+') ? '' : 'Z'));
}

const queue = ref([]);          // all visible commissions (active + finished)
const reviews = ref([]);        // approved reviews — joined client-side to finished items
const loading = ref(true);
const error = ref('');

onMounted(async () => {
  try {
    // Both endpoints are independent — fetch them in parallel.
    // (Good pattern; HomeTab does this sequentially and should be updated.)
    const [queueRes, reviewsRes] = await Promise.all([
      fetch('/api/queue'),
      fetch('/api/reviews'),
    ]);
    if (!queueRes.ok) throw new Error('Failed to load queue');
    queue.value = await queueRes.json();
    if (reviewsRes.ok) reviews.value = await reviewsRes.json();
  } catch (e) {
    error.value = e.message;
  } finally {
    loading.value = false;
  }
});

// Index reviews by commission_id for O(1) lookup in the template.
// Without this we'd .find() through `reviews` for every finished item.
const reviewsByCommission = computed(() => {
  const map = {};
  reviews.value.forEach(r => { map[r.commission_id] = r; });
  return map;
});

// Items still in progress — anything matching the ACTIVE_STAGES set.
// Sort order: whatever the API returned (server sorts by created_at).
const activeQueue = computed(() =>
  queue.value.filter(c => ACTIVE_STAGES.has(c.status))
);

// Completed items, newest-finished first. Falls back to updated_at if
// finished_at isn't populated (legacy data from before that column existed).
const finishedQueue = computed(() =>
  queue.value.filter(c => c.status === 'completed' || c.status === 'finished')
    .sort((a, b) => parseUTC(b.finished_at || b.updated_at) - parseUTC(a.finished_at || a.updated_at))
);

// Map status → hex color for the status pill.
// Waiting stages (w_*) are intentionally gray so they look subdued — the
// client is the bottleneck there, not the artist.
/// SUGGESTION: this is duplicated in AdminDashboard.vue. Consolidate into
/// utils/commission-status.js so the visual language stays in sync between
/// the public queue and the admin view.
function statusColor(status) {
  const colors = {
    pending:     '#d4a017',
    accepted:    '#44bb44',
    in_progress: '#4488ff',
    sketching:   '#4488ff',
    w_sketch:    '#666',
    lining:      '#4488ff',
    w_lining:    '#666',
    coloring:    '#ff8844',
    w_coloring:  '#666',
    rendering:   '#ff44aa',
    w_rendering: '#666',
    completed:   '#aa66ff',
    finished:    '#aa66ff',
  };
  return colors[status] || '#888';
}

// Human-readable label for the status pill. Both `completed` (legacy) and
// `finished` (current) collapse to "Completed" for the client view.
function statusLabel(status) {
  const labels = {
    pending:     'Pending',
    accepted:    'Accepted',
    in_progress: 'In Progress',
    sketching:   'Sketching',
    w_sketch:    'Waiting',
    lining:      'Lining',
    w_lining:    'Waiting',
    coloring:    'Clean Up',
    w_coloring:  'Waiting',
    rendering:   'Rendering',
    w_rendering: 'Waiting',
    completed:   'Completed',
    finished:    'Completed',
  };
  return labels[status] || status;
}

// Lookup helpers for the timeline. Both fall back to "no pipeline" for legacy
// commissions submitted before commission_style was added to the schema.
function commissionPipeline(item) {
  return item.commission_style ? getPipeline(item.commission_style) : null;
}

function pipelineStageIndex(item) {
  if (!item.commission_style) return -1;
  return getStageIndex(item.commission_style, item.status);
}

// Map the raw commission_type column → human label.
/// SUGGESTION: this same map is repeated in AdminDashboard, ReviewPage,
/// and commissions.js. Move to utils/commission-status.js.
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

// Build "★★★☆☆" for an N-out-of-5 rating. Used in the inline review block.
function stars(n) {
  return '★'.repeat(n) + '☆'.repeat(5 - n);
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
                <div class="queue-date">Submitted {{ parseUTC(item.created_at).toLocaleDateString() }}</div>
                <!-- Pipeline timeline for styled commissions -->
                <div v-if="commissionPipeline(item)" class="queue-pipeline">
                  <template v-for="(stage, idx) in commissionPipeline(item)" :key="stage.id">
                    <div v-if="stage.waiting"
                      class="pipe-wait"
                      :class="{ 'pipe-done': idx < pipelineStageIndex(item), 'pipe-active': idx === pipelineStageIndex(item) }"
                    ></div>
                    <div v-else
                      class="pipe-node"
                      :class="{ 'pipe-done': idx < pipelineStageIndex(item), 'pipe-active': idx === pipelineStageIndex(item) }"
                      :title="stage.label"
                    >{{ stage.label }}</div>
                    <div v-if="idx < commissionPipeline(item).length - 1" class="pipe-connector"
                      :class="{ 'pipe-connector-done': idx < pipelineStageIndex(item) }"
                    ></div>
                  </template>
                </div>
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
                <div class="queue-date">Submitted {{ parseUTC(item.created_at).toLocaleDateString() }}</div>
                <div class="queue-finished-date">Date Finished: {{ parseUTC(item.finished_at || item.updated_at).toLocaleDateString() }}</div>
                <!-- Approved review -->
                <div v-if="reviewsByCommission[item.id]" class="queue-review">
                  <div class="review-stars-row">
                    <span class="review-stars">{{ stars(reviewsByCommission[item.id].overall_rating) }}</span>
                    <span class="review-nickname">{{ reviewsByCommission[item.id].nickname }}</span>
                  </div>
                  <p class="review-text">{{ reviewsByCommission[item.id].review_text }}</p>
                  <div class="review-sub-ratings">
                    <span>Communication {{ stars(reviewsByCommission[item.id].communication_rating) }}</span>
                    <span>Time to Complete {{ stars(reviewsByCommission[item.id].turnaround_rating) }}</span>
                    <span>Value for Price {{ stars(reviewsByCommission[item.id].cost_rating) }}</span>
                  </div>
                </div>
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

.queue-review {
  margin-top: 0.7rem;
  padding-top: 0.6rem;
  border-top: 1px solid rgba(255,255,255,0.08);
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 0.3rem;
}

.review-stars-row {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  flex-wrap: wrap;
}

.review-stars {
  color: #ffd700;
  font-size: 0.9rem;
  letter-spacing: 1px;
}

.review-nickname {
  color: #ddd;
  font-size: 0.82rem;
  font-weight: bold;
}

.review-text {
  color: #bbb;
  font-size: 0.8rem;
  margin: 0;
  line-height: 1.4;
}

.review-sub-ratings {
  display: flex;
  justify-content: center;
  gap: 0.8rem;
  flex-wrap: wrap;
  color: #888;
  font-size: 0.72rem;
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

/* ─── Pipeline timeline (queue) ───────────────────────── */
.queue-pipeline {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0;
  margin-top: 0.5rem;
}

.pipe-node {
  font-size: 0.65rem;
  padding: 0.15rem 0.4rem;
  border-radius: 10px;
  border: 1px solid #444;
  color: #666;
  background: rgba(255,255,255,0.04);
  white-space: nowrap;
  transition: background 0.2s, color 0.2s, border-color 0.2s;
}

.pipe-node.pipe-done {
  border-color: #44bb44;
  color: #44bb44;
  background: rgba(68,187,68,0.08);
}

.pipe-node.pipe-active {
  border-color: #4488ff;
  color: #fff;
  background: rgba(68,136,255,0.22);
  font-weight: bold;
}

.pipe-wait {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #333;
  border: 1px solid #444;
  flex-shrink: 0;
}

.pipe-wait.pipe-done {
  background: #44bb44;
  border-color: #44bb44;
}

.pipe-wait.pipe-active {
  background: #4488ff;
  border-color: #4488ff;
}

.pipe-connector {
  height: 1px;
  width: 8px;
  background: #333;
  flex-shrink: 0;
}

.pipe-connector-done {
  background: #44bb44;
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
