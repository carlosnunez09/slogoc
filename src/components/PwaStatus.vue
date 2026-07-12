<script setup>
import { usePwaStatus } from '../composables/usePwaStatus.js'

const { isOnline, updateAvailable, updating, applyUpdate } = usePwaStatus()
</script>

<template>
  <button
    v-if="updateAvailable"
    type="button"
    class="pwa-status pwa-status--update"
    :disabled="updating"
    aria-label="Reload to install the latest update"
    @click="applyUpdate"
  >
    <svg class="status-icon" viewBox="0 0 20 20" aria-hidden="true">
      <path d="M10 3v9m0 0 3-3m-3 3L7 9M4 15.5h12" />
    </svg>
    <span>{{ updating ? 'Updating…' : 'Update ready' }}</span>
    <span v-if="!updating" class="status-action">Refresh</span>
  </button>

  <div
    v-else
    class="pwa-status"
    :class="isOnline ? 'pwa-status--online' : 'pwa-status--offline'"
    role="status"
    aria-live="polite"
  >
    <span class="status-dot" aria-hidden="true" />
    <span>{{ isOnline ? 'Online' : 'Offline' }}</span>
    <span v-if="!isOnline" class="status-detail">Changes stay on this device</span>
  </div>
</template>

<style scoped>
.pwa-status {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  min-height: 30px;
  padding: 0.3rem 0.65rem;
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 999px;
  background: rgba(10, 4, 49, 0.58);
  color: rgba(255, 255, 255, 0.72);
  font-size: 0.72rem;
  font-weight: 650;
  line-height: 1;
  letter-spacing: 0.015em;
  white-space: nowrap;
  box-sizing: border-box;
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
}

.status-dot {
  width: 7px;
  height: 7px;
  flex: 0 0 7px;
  border-radius: 50%;
}

.pwa-status--online .status-dot {
  background: #62d6a7;
  box-shadow: 0 0 0 3px rgba(98, 214, 167, 0.11), 0 0 9px rgba(98, 214, 167, 0.38);
}

.pwa-status--offline {
  border-color: rgba(255, 179, 107, 0.28);
  background: rgba(96, 49, 34, 0.4);
  color: #ffd0a3;
}

.pwa-status--offline .status-dot {
  background: #ffad61;
  box-shadow: 0 0 0 3px rgba(255, 173, 97, 0.12);
}

.status-detail {
  padding-left: 0.45rem;
  border-left: 1px solid rgba(255, 208, 163, 0.2);
  color: rgba(255, 224, 195, 0.66);
  font-weight: 500;
}

.pwa-status--update {
  border-color: rgba(203, 181, 255, 0.4);
  background: linear-gradient(105deg, rgba(94, 64, 156, 0.72), rgba(66, 43, 126, 0.72));
  color: #fff;
  cursor: pointer;
  box-shadow: 0 6px 20px rgba(13, 5, 49, 0.22);
  transition: transform 150ms ease, border-color 150ms ease, background 150ms ease;
}

.pwa-status--update:hover:not(:disabled) {
  border-color: rgba(243, 234, 255, 0.75);
  background: linear-gradient(105deg, rgba(112, 76, 184, 0.9), rgba(79, 51, 148, 0.9));
  transform: translateY(-1px);
}

.pwa-status--update:focus-visible {
  outline: 2px solid #f3eaff;
  outline-offset: 2px;
}

.pwa-status--update:disabled {
  cursor: wait;
  opacity: 0.75;
}

.status-icon {
  width: 14px;
  height: 14px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.7;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.status-action {
  padding-left: 0.45rem;
  border-left: 1px solid rgba(255, 255, 255, 0.24);
  color: #eee5ff;
  font-weight: 750;
}

@media (max-width: 520px) {
  .pwa-status {
    min-height: 28px;
    padding: 0.28rem 0.55rem;
    font-size: 0.68rem;
  }

  .status-detail {
    display: none;
  }

  .status-action {
    display: none;
  }
}

@media (prefers-reduced-motion: reduce) {
  .pwa-status--update {
    transition: none;
  }
}
</style>
