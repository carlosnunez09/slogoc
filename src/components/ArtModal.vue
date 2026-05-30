<script setup>
// ─── ArtModal ───────────────────────────────────────────────────────────────
// Full-screen lightbox shown when a gallery item is clicked.
// Handles three kinds of media:
//   - Static image — straight <img> tag, with a .webp → .png fallback.
//   - Video (.mp4) — native <video> with controls/autoplay/loop.
//   - GIF — custom canvas-based player (so we can offer speed controls).
//
// The GIF player is non-trivial because we need per-frame disposal handling
// and variable-speed playback. See playGifFrame() comments below.

import { ref, watch, onUnmounted } from 'vue';
import { parseGIF, decompressFrames } from 'gifuct-js';
/// SUGGESTION: gifuct-js is eagerly imported here, so every page that mounts
/// ArtModal pulls it into the bundle even if the user never opens a GIF.
/// Change to a dynamic import inside loadGif():
///   const { parseGIF, decompressFrames } = await import('gifuct-js');
/// This moves the lib out of the initial chunk and only loads it on demand.
import { useHaptics } from '../composables/useHaptics.js';

const props = defineProps({
  // The artwork to display. Shape: { url, thumbnail_url, media_type, caption,
  // display_caption, tags, ... } — see /api/art for the full shape.
  image: {
    type: Object,
    required: true
  }
});

// Emitted when the user clicks the backdrop, the × button, or hits Escape.
// Parent (MainLayout) listens and clears `selectedImage` to unmount the modal.
const emit = defineEmits(['close']);
const { haptic } = useHaptics();

function close() {
  haptic();
  emit('close');
}

// ─── GIF player ──────────────────────────────────────────────────────────────
// The displayed canvas the user actually sees.
const gifCanvas  = ref(null);
// User-selected playback speed (1× by default; see SPEED_OPTIONS).
const gifSpeed   = ref(1);
// True while we're fetching + decoding the GIF.
const gifLoading = ref(false);
// Set if the fetch or decode fails — surfaced as an inline error message.
const gifError   = ref('');

// Speed picker options shown below the GIF.
const SPEED_OPTIONS = [
  { label: '0.25×', value: 0.25 },
  { label: '0.5×',  value: 0.5  },
  { label: '1×',    value: 1    },
  { label: '2×',    value: 2    },
  { label: '4×',    value: 4    },
];

// Module-local (non-reactive) playback state — kept outside refs because Vue's
// reactivity proxy would just add overhead here; we mutate these every frame.
let gifFrames      = [];   // decoded GIF frames from gifuct-js
let gifFrameIndex  = 0;    // index of the frame we're about to draw
let gifTimer       = null; // setTimeout handle for the next frame
let offscreenCanvas = null; // hidden canvas we composite frames onto first
let offCtx         = null;  // its 2D context

// Cancel any pending frame draw. Safe to call even if no timer is queued.
function stopGif() {
  if (gifTimer !== null) {
    clearTimeout(gifTimer);
    gifTimer = null;
  }
}

// Draw the current frame to the visible canvas, then schedule the next one.
// Why offscreen canvas? GIFs are composited frame-on-frame — each frame is a
// "patch" applied at an x,y offset on top of the previous result. The
// offscreen canvas holds the accumulated state; the main canvas is just where
// we blit the final composite each tick.
function playGifFrame() {
  if (!gifFrames.length || !gifCanvas.value) return;

  const frame = gifFrames[gifFrameIndex];
  const mainCtx = gifCanvas.value.getContext('2d');

  // Handle disposal of previous frame
  // GIF disposal method 2 = "restore to background" — clear the previous
  // frame's region before drawing the next. Disposal 0/1 leave it in place.
  const prev = gifFrames[(gifFrameIndex + gifFrames.length - 1) % gifFrames.length];
  if (gifFrameIndex > 0 && prev.disposalType === 2) {
    offCtx.clearRect(prev.dims.left, prev.dims.top, prev.dims.width, prev.dims.height);
  }

  // Paint this frame's patch onto the offscreen canvas, then copy the whole
  // accumulated image to the visible canvas.
  const imageData = new ImageData(frame.patch, frame.dims.width, frame.dims.height);
  offCtx.putImageData(imageData, frame.dims.left, frame.dims.top);
  mainCtx.clearRect(0, 0, gifCanvas.value.width, gifCanvas.value.height);
  mainCtx.drawImage(offscreenCanvas, 0, 0);

  gifFrameIndex = (gifFrameIndex + 1) % gifFrames.length;
  // frame.delay is in centiseconds (1/100s)
  // Divide by user-selected speed to get effective delay. 20ms floor prevents
  // some GIFs with bogus 0ms delays from saturating the main thread.
  const delayMs = Math.max(20, (frame.delay * 10) / gifSpeed.value);
  gifTimer = setTimeout(playGifFrame, delayMs);
}

// Fetch the GIF, decode it into frame patches, set up canvases, start playback.
async function loadGif(url) {
  stopGif();
  gifFrames     = [];
  gifFrameIndex = 0;
  gifLoading.value = true;
  gifError.value   = '';

  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const buffer = await res.arrayBuffer();
    const parsed = parseGIF(buffer);
    // `true` = build each frame's patch RGBA buffer (decompressFrames flag).
    gifFrames = decompressFrames(parsed, true);

    if (!gifFrames.length) throw new Error('No frames found in GIF');

    const w = gifFrames[0].dims.width;
    const h = gifFrames[0].dims.height;

    // Set up canvases once the DOM ref is ready
    /// SUGGESTION: setTimeout(0) here is just waiting for the DOM ref to
    /// populate. Vue exposes `await nextTick()` for exactly this — it's
    /// clearer and slightly faster (no timer registration).
    await new Promise(r => setTimeout(r, 0));
    if (!gifCanvas.value) return;
    gifCanvas.value.width  = w;
    gifCanvas.value.height = h;

    // Offscreen canvas holds the accumulated frame state. Same dims as the
    // visible canvas; we never show this one — see playGifFrame for why.
    offscreenCanvas = document.createElement('canvas');
    offscreenCanvas.width  = w;
    offscreenCanvas.height = h;
    offCtx = offscreenCanvas.getContext('2d');

    gifLoading.value = false;
    playGifFrame();
  } catch (e) {
    gifLoading.value = false;
    gifError.value   = e.message;
  }
}

// Restart playback when speed changes mid-play
// stopGif clears the pending timeout; playGifFrame uses the new gifSpeed value
// next time it computes the delay.
watch(gifSpeed, () => {
  if (gifFrames.length) {
    stopGif();
    playGifFrame();
  }
});

// Load GIF when modal opens with a GIF
// `immediate: true` runs this on first mount too, so the initial image is
// handled the same way as a later change.
watch(() => props.image, (img) => {
  if (img?.media_type === 'gif') {
    loadGif(img.url);
  } else {
    stopGif();
  }
}, { immediate: true });

// Make sure the timer doesn't keep firing after the modal closes.
onUnmounted(stopGif);
</script>

<template>
  <div class="modal-backdrop" @click="close">
    <div class="modal-content" @click.stop>
      <button class="modal-close-btn" @click="close">&times;</button>

      <!-- ── Video ── -->
      <video
        v-if="image.media_type === 'video'"
        :src="image.url"
        class="modal-media"
        controls
        loop
        autoplay
        playsinline
      />

      <!-- ── GIF with speed controls ── -->
      <template v-else-if="image.media_type === 'gif'">
        <div class="gif-wrap">
          <div v-if="gifLoading" class="gif-loading">Loading GIF…</div>
          <div v-else-if="gifError" class="gif-error">Failed to load GIF: {{ gifError }}</div>
          <canvas v-show="!gifLoading && !gifError" ref="gifCanvas" class="modal-media gif-canvas" />
        </div>
        <div class="gif-speed-bar">
          <span class="gif-speed-label">Speed:</span>
          <button
            v-for="opt in SPEED_OPTIONS"
            :key="opt.value"
            class="speed-btn"
            :class="{ active: gifSpeed === opt.value }"
            @click="gifSpeed = opt.value"
          >{{ opt.label }}</button>
        </div>
      </template>

      <!-- ── Static image ── -->
      <!--
        @error handler: if .webp fails to load (e.g. legacy art uploaded
        before WebP migration), retry with the .png extension. Only swaps
        the extension once to avoid an infinite retry loop.
      -->
      <!--
        /// SUGGESTION: this inline arrow is duplicated in HomeTab.vue,
        /// GalleryTab.vue, and here. Extract to a shared util
        /// (e.g. utils/imageFallback.js) and reference by name. Bonus:
        /// the function is currently re-created on every render.
      -->
      <img
        v-else
        :src="image.url"
        :alt="image.caption"
        class="modal-media"
        @error="e => { if (e.target.src.endsWith('.webp')) e.target.src = e.target.src.replace(/\.webp$/, '.png') }"
      />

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
.modal-close-btn:hover { background: rgba(200,50,50,0.8); }

/* shared sizing for img / video / canvas */
.modal-media {
  max-width: 100%;
  max-height: calc(90vh - 120px);
  object-fit: contain;
  display: block;
}

/* video needs explicit dimensions */
video.modal-media {
  width: 100%;
  background: #000;
}

/* GIF canvas wrapper keeps canvas centred */
.gif-wrap {
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
}

.gif-canvas {
  max-width: 100%;
  max-height: calc(90vh - 120px);
  display: block;
  image-rendering: pixelated;
}

.gif-loading,
.gif-error {
  padding: 3rem 2rem;
  color: #aaa;
  font-size: 0.95rem;
}
.gif-error { color: #f88; }

/* Speed bar */
.gif-speed-bar {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  padding: 0.5rem 0.8rem;
  background: #1a1a1a;
  border-top: 1px solid var(--accent-base);
  flex-wrap: wrap;
}

.gif-speed-label {
  font-size: 0.8rem;
  color: #aaa;
  margin-right: 0.2rem;
}

.speed-btn {
  background: var(--bg-lighter);
  color: #ccc;
  border: 1px solid #444;
  border-radius: 4px;
  padding: 0.2rem 0.55rem;
  font-size: 0.78rem;
  cursor: pointer;
  transition: background 0.15s, color 0.15s, border-color 0.15s;
}
.speed-btn:hover {
  background: #3a3a3a;
  color: #fff;
}
.speed-btn.active {
  background: #3a3a6a;
  color: var(--accent-light);
  border-color: #6666cc;
  font-weight: bold;
}

/* Info area */
.modal-info {
  padding: 1rem;
  background: #202020;
  border-top: 1px solid var(--accent-base);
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
  background: rgba(100,100,255,0.2);
  color: var(--accent-light);
  padding: 0.2rem 0.5rem;
  border-radius: 4px;
}

@media (max-width: 480px) {
  .modal-backdrop { padding: 0.5rem; }
  .modal-close-btn { width: 44px; height: 44px; font-size: 1.6rem; top: 6px; right: 6px; }
  .modal-caption { font-size: 0.95rem; }
  .gif-speed-bar { padding: 0.4rem 0.5rem; gap: 0.3rem; }
  .speed-btn { padding: 0.18rem 0.45rem; font-size: 0.73rem; }
}
</style>
