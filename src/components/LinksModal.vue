<script setup>
const emit = defineEmits(['close']);
</script>

<template>
  <div class="modal-backdrop" @click="emit('close')">
    <div class="modal-content links-modal-content" @click.stop>
      <button class="modal-close-btn" @click="emit('close')">&times;</button>
      <h2 style="border: none; text-align: center; margin-bottom: 0; padding-bottom: 0;">My Links</h2>
      <div class="links-list">
        <a href="#" class="link-item" target="_blank">Patreon</a>
        <a href="#" class="link-item" target="_blank">Ko-fi</a>
        <a href="#" class="link-item" target="_blank">Bluesky</a>
        <a href="#" class="link-item" target="_blank">ArtStation</a>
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
  background: rgba(0, 0, 0, 0.85);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
  padding: 2rem;
  box-sizing: border-box;
}

.modal-content {
  position: relative;
  background: var(--bg-panel);
  border-radius: 8px;
  max-width: 90vw;
  max-height: 90vh;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  box-shadow: 0 10px 30px rgba(0,0,0,0.8);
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

/* Links Modal styles */
.links-modal-content {
  padding: 2rem;
  width: 100%;
  max-width: 400px;
  background: var(--bg-panel);
  border-radius: 30px;
}

.links-list {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  margin-top: 1.5rem;
}

.link-item {
  background: var(--bg-lighter);
  color: #fff;
  text-decoration: none;
  padding: 1rem;
  border-radius: 50px;
  font-weight: bold;
  border: 1px solid var(--bg-lighter);
  transition: background 0.2s, transform 0.2s;
  text-align: center;
  font-size: 1.1rem;
}

.link-item:hover {
  background: #4a4a4a;
  transform: translateY(-2px);
}
</style>
