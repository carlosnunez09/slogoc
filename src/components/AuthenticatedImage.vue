<script setup>
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';

const props = defineProps({
  src: { type: String, required: true },
  passcode: { type: String, required: true },
  alt: { type: String, default: '' },
});

const element = ref(null);
const objectUrl = ref('');
const loading = ref(false);
let observer;
let requestVersion = 0;

function clearObjectUrl() {
  if (objectUrl.value.startsWith('blob:')) URL.revokeObjectURL(objectUrl.value);
  objectUrl.value = '';
}

async function load() {
  if (loading.value || objectUrl.value || !props.src || !props.passcode) return;
  const version = ++requestVersion;
  loading.value = true;
  try {
    const response = await fetch(props.src, {
      headers: { 'x-admin-passcode': props.passcode },
    });
    if (!response.ok) throw new Error(`Image request failed (${response.status})`);
    const url = URL.createObjectURL(await response.blob());
    if (version !== requestVersion) {
      URL.revokeObjectURL(url);
      return;
    }
    objectUrl.value = url;
  } catch {
    // Keep the neutral placeholder; the surrounding admin UI exposes API errors.
  } finally {
    if (version === requestVersion) loading.value = false;
  }
}

onMounted(() => {
  observer = new IntersectionObserver(entries => {
    if (entries.some(entry => entry.isIntersecting)) {
      observer.disconnect();
      load();
    }
  }, { rootMargin: '300px' });
  if (element.value) observer.observe(element.value);
});

watch(() => [props.src, props.passcode], () => {
  requestVersion++;
  clearObjectUrl();
  load();
});

onBeforeUnmount(() => {
  requestVersion++;
  observer?.disconnect();
  clearObjectUrl();
});
</script>

<template>
  <img
    ref="element"
    :src="objectUrl || 'data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs='"
    :alt="alt"
    :class="{ 'auth-image-loading': loading }"
  />
</template>

<style scoped>
.auth-image-loading {
  background: linear-gradient(110deg, rgba(255,255,255,.035) 30%, rgba(255,255,255,.08) 45%, rgba(255,255,255,.035) 60%);
  background-size: 240% 100%;
  animation: auth-image-shimmer 1.4s linear infinite;
}
@keyframes auth-image-shimmer { to { background-position-x: -240%; } }
</style>
