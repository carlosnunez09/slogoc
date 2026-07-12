<script setup>
import { useHaptics } from '../composables/useHaptics.js';

defineProps({
  image: {
    type: Object,
    required: true
  }
});

const emit = defineEmits(['close']);

const { haptic } = useHaptics();

function close() {
  haptic();
  emit('close');
}
</script>

<template>
  <div class="modal-backdrop" @click="close">
    <div class="modal-content" @click.stop>
      <button class="modal-close-btn" @click="close">&times;</button>
      <img :src="image.url" :alt="image.display_caption || 'Artwork by Slogoc'" class="modal-image" @error="e => { if (e.target.src.endsWith('.webp')) e.target.src = e.target.src.replace(/\.webp$/, '.png') }" />
      <div v-if="image.display_caption || image.tags?.length" class="modal-info">
        <p v-if="image.display_caption" class="modal-caption">{{ image.display_caption }}</p>
        <div class="art-tags">
          <span v-for="tag in image.tags" :key="tag" class="art-tag">#{{ tag }}</span>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.modal-backdrop {
  position: fixed;
  top: 0;
  left: 0;
  width: 100vw;
  height: 100vh;
  background: rgba(3, 3, 10, 0.9);
  backdrop-filter: blur(14px);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
  padding: 2rem;
  box-sizing: border-box;
}

.modal-content {
  position: relative;
  background: rgba(18, 16, 35, .94);
  border: 1px solid var(--border-subtle);
  border-radius: 18px;
  max-width: 90vw;
  max-height: 90vh;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  box-shadow: 0 30px 100px rgba(0,0,0,0.65);
}

.modal-close-btn {
  position: absolute;
  top: 10px;
  right: 10px;
  background: rgba(0,0,0,0.5);
  color: #fff;
  border: none;
  border-radius: 50%;
  width: 36px;
  height: 36px;
  font-size: 1.5rem;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 10;
}

.modal-close-btn:hover {
  background: rgba(200, 50, 50, 0.8);
}

.modal-image {
  max-width: 100%;
  max-height: calc(90vh - 80px); /* Leave room for info area */
  object-fit: contain;
  display: block;
}

.modal-info {
  padding: 1rem;
  background: rgba(18, 16, 35, .94);
  border-top: 1px solid var(--border-subtle);
}

.modal-caption {
  font-size: 1.1rem;
  margin: 0 0 0.5rem 0;
  color: #fff;
}

.art-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
}

.art-tag {
  font-size: 0.75rem;
  background: rgba(100, 100, 255, 0.2);
  color: var(--accent-light);
  padding: 0.2rem 0.5rem;
  border-radius: 4px;
}

@media (max-width: 480px) {
  .modal-backdrop {
    padding: 0.5rem;
  }

  .modal-close-btn {
    width: 44px;
    height: 44px;
    font-size: 1.6rem;
    top: 6px;
    right: 6px;
  }

  .modal-caption {
    font-size: 0.95rem;
  }
}
</style>
