<script setup>
import { ref, computed, onMounted, onUnmounted, watch } from 'vue';

const emit = defineEmits(['openModal']);

// ─── Gallery State ──────────────────────────────────────────────────────────
const allArtData = ref([]);
const loading = ref(true);

onMounted(async () => {
  try {
    const res = await fetch('/api/art');
    if (res.ok) {
      allArtData.value = await res.json();
    }
  } catch (e) {
    console.error(e);
  } finally {
    loading.value = false;
  }
});

const commissionsArt = computed(() => {
  return [...allArtData.value]
    .filter(art => {
      if (art.tags && Array.isArray(art.tags)) {
        return art.tags.some(tag => tag.toLowerCase() === 'commissions');
      }
      return false;
    })
    .slice(0, 6); // Show max 6 examples in the summary panel
});

// ─── Commission Types & Pricing ─────────────────────────────────────────────
const commissionTypes = [
  { value: 'headshot', label: 'Headshot / Bust', price: '$25' },
  { value: 'halfbody', label: 'Half Body', price: '$40' },
  { value: 'fullbody', label: 'Full Body', price: '$60' },
  { value: 'reference_sheet', label: 'Reference Sheet', price: '$80' },
  { value: 'other', label: 'Other', price: 'Custom' }
];

// ─── Commission Form State ──────────────────────────────────────────────────
const formStep = ref(1); // 1 = fill, 2 = review, 3 = success
const submitting = ref(false);
const submitError = ref('');
const commissionId = ref(null);
const tosAgreed = ref(false);

const form = ref({
  name: '',
  email: '',
  discord: '',
  commission_type: 'headshot',
  description: '',
  website: ''  // honeypot
});

// ─── Reference Image Upload State ───────────────────────────────────────────
const referenceImages = ref([]); // { file, preview, name }
const imageError = ref('');
const MAX_IMAGES = 10;
const MAX_SIZE_MB = 50;
const isDragging = ref(false);

import watermarkSrc from '../assets/watermark.svg';

const applyWatermark = (file) => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0);

        // Load the external watermark SVG
        const wmImg = new Image();
        wmImg.onload = () => {
          // If SVG width/height reported is 0, provide fallback from viewBox
          let wmIntrinsicWidth = wmImg.width || 4961;
          let wmIntrinsicHeight = wmImg.height || 3508;

          // Calculate watermark size (e.g., 95% of the image width)
          const targetWmWidth = img.width * 0.95;
          const scale = targetWmWidth / wmIntrinsicWidth;
          const targetWmHeight = wmIntrinsicHeight * scale;

          // Center it
          const x = (img.width - targetWmWidth) / 2;
          const y = (img.height - targetWmHeight) / 2;

          // Optional: make watermark semi-transparent
          ctx.globalAlpha = 0.2;
          ctx.drawImage(wmImg, x, y, targetWmWidth, targetWmHeight);
          ctx.globalAlpha = 1.0;

          canvas.toBlob((blob) => {
            if (!blob) return reject(new Error('Canvas export failed'));
            resolve(new File([blob], file.name, { type: file.type }));
          }, file.type, 0.9); // 0.9 quality for JPEG/WebP (ignored for PNG)
        };
        wmImg.onerror = () => reject(new Error('Failed to load watermark.svg'));
        wmImg.src = watermarkSrc;
      };
      img.onerror = () => reject(new Error('Failed to parse uploaded image'));
      img.src = e.target.result;
    };
    reader.onerror = () => reject(new Error('Failed to read uploaded file'));
    reader.readAsDataURL(file);
  });
};

function handleImageSelect(e) {
  const files = Array.from(e.target.files || []);
  addImages(files);
  // Reset input so the same file can be re-selected
  e.target.value = '';
}

function handleDrop(e) {
  e.preventDefault();
  isDragging.value = false;
  const files = Array.from(e.dataTransfer.files).filter(f => f.type.startsWith('image/'));
  addImages(files);
}

function handleDragOver(e) {
  e.preventDefault();
  isDragging.value = true;
}

function handleDragLeave() {
  isDragging.value = false;
}

async function addImages(files) {
  imageError.value = '';
  for (const file of files) {
    if (referenceImages.value.length >= MAX_IMAGES) {
      imageError.value = `Maximum ${MAX_IMAGES} images allowed.`;
      break;
    }
    if (file.size > MAX_SIZE_MB * 1024 * 1024) {
      imageError.value = `"${file.name}" exceeds ${MAX_SIZE_MB}MB limit.`;
      continue;
    }
    if (!file.type.startsWith('image/')) {
      imageError.value = `"${file.name}" is not an image file.`;
      continue;
    }
    
    try {
      const watermarkedFile = await applyWatermark(file);
      const preview = URL.createObjectURL(watermarkedFile);
      referenceImages.value.push({ file: watermarkedFile, preview, name: file.name });
    } catch (e) {
      imageError.value = `Failed to process "${file.name}": ${e.message}`;
    }
  }
}

function removeImage(index) {
  URL.revokeObjectURL(referenceImages.value[index].preview);
  referenceImages.value.splice(index, 1);
  imageError.value = '';
}

// Cleanup object URLs on unmount
onUnmounted(() => {
  referenceImages.value.forEach(img => URL.revokeObjectURL(img.preview));
});

// ─── Validation ─────────────────────────────────────────────────────────────
const validationErrors = ref({});

function validateForm() {
  const errors = {};
  if (!form.value.name.trim()) errors.name = 'Name is required';
  if (!form.value.email.trim()) errors.email = 'Email is required';
  else if (!form.value.email.includes('@') || !form.value.email.includes('.')) errors.email = 'Please enter a valid email';
  if (!form.value.description.trim()) errors.description = 'Please describe what you want';
  if (!tosAgreed.value) errors.tos = 'You must agree to the Terms of Service';
  validationErrors.value = errors;
  return Object.keys(errors).length === 0;
}

function goToReview() {
  if (validateForm()) {
    formStep.value = 2;
    const el = document.querySelector('.commission-page');
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  }
}

function goBackToForm() {
  formStep.value = 1;
}

// ─── Submit ─────────────────────────────────────────────────────────────────
async function submitCommission() {
  submitting.value = true;
  submitError.value = '';

  try {
    const formData = new FormData();
    formData.append('name', form.value.name.trim());
    formData.append('email', form.value.email.trim());
    if (form.value.discord.trim()) formData.append('discord', form.value.discord.trim());
    formData.append('commission_type', form.value.commission_type);
    formData.append('description', form.value.description.trim());
    formData.append('website', form.value.website); // honeypot

    // Attach reference images
    referenceImages.value.forEach((img, i) => {
      formData.append(`ref_image_${i}`, img.file);
    });

    const res = await fetch('/api/commissions', {
      method: 'POST',
      body: formData
    });

    const data = await res.json();

    if (!res.ok) {
      throw new Error(data.error || 'Something went wrong. Please try again.');
    }

    commissionId.value = data.id;
    formStep.value = 3;
  } catch (e) {
    submitError.value = e.message;
  } finally {
    submitting.value = false;
  }
}

function resetForm() {
  referenceImages.value.forEach(img => URL.revokeObjectURL(img.preview));
  form.value = {
    name: '',
    email: '',
    discord: '',
    commission_type: 'headshot',
    description: '',
    website: ''
  };
  referenceImages.value = [];
  tosAgreed.value = false;
  validationErrors.value = {};
  submitError.value = '';
  commissionId.value = null;
  formStep.value = 1;
}

// ─── Computed Helpers ───────────────────────────────────────────────────────
const selectedType = computed(() => {
  return commissionTypes.find(ct => ct.value === form.value.commission_type) || commissionTypes[0];
});

const typeLabel = computed(() => selectedType.value.label);
const typePrice = computed(() => selectedType.value.price);
</script>

<template>
  <div class="main-content commission-page">

    <!-- ═══ LEFT PANEL — Summary & TOS ═══ -->
    <aside class="commission-left-panel" v-if="formStep !== 3">
      <!-- Pricing Summary Card -->
      <div class="pricing-card">
        <h2 class="panel-title">Commission Info</h2>
        <div class="pricing-table">
          <div
            v-for="ct in commissionTypes"
            :key="ct.value"
            class="pricing-row"
            :class="{ 'pricing-active': form.commission_type === ct.value }"
          >
            <span class="pricing-type">{{ ct.label }}</span>
            <span class="pricing-price">{{ ct.price }}</span>
          </div>
        </div>

        <!-- Current Selection Summary -->
        <div class="selection-summary" v-if="formStep === 1">
          <div class="summary-label">Selected</div>
          <div class="summary-value">{{ selectedType.label }}</div>
          <div class="summary-price">{{ selectedType.price }}</div>
        </div>
      </div>

      <!-- Commission Examples (condensed) -->
      <div class="examples-section" v-if="commissionsArt.length > 0">
        <h3 class="section-label">Examples</h3>
        <div class="examples-grid">
          <div
            v-for="art in commissionsArt"
            :key="art.id"
            class="example-thumb"
            @click="emit('openModal', art)"
          >
            <img :src="art.url" :alt="art.caption" loading="lazy" />
          </div>
        </div>
      </div>

      <!-- TOS Section -->
      <div class="tos-section">
        <h3 class="section-label">Terms of Service</h3>
        <div class="tos-content">
          <p>By commissioning artwork from me, you agree to the following terms:</p>
          <ol>
            <li><strong>Payment:</strong> Full payment is required upfront before work begins. Prices are listed above per commission type.</li>
            <li><strong>Revisions:</strong> Each commission includes up to 2 rounds of minor revisions. Major changes after approval of the sketch may incur additional fees.</li>
            <li><strong>Usage Rights:</strong> You may use the finished piece for personal use (profile pictures, prints for yourself, etc.). Commercial use requires a separate agreement.</li>
            <li><strong>Turnaround:</strong> Estimated completion time is 1–3 weeks depending on complexity and queue. Rush orders may have an additional fee.</li>
            <li><strong>Refunds:</strong> Refunds are available before the sketch stage. Once sketching begins, a partial refund may be issued at the artist's discretion.</li>
            <li><strong>Credit:</strong> Please credit me when posting the commissioned art publicly.</li>
            <li><strong>Right to Decline:</strong> I reserve the right to decline any commission request for any reason.</li>
            <li><strong>Portfolio Use:</strong> I reserve the right to display the completed commission in my portfolio and social media.</li>
          </ol>
        </div>
      </div>
    </aside>

    <!-- ═══ RIGHT PANEL — Form ═══ -->
    <main class="commission-right-panel" :class="{ 'full-width-success': formStep === 3 }">

      <!-- STEP 1: Fill Form -->
      <div v-if="formStep === 1" class="form-container">
        <div class="form-header">
          <h2 class="panel-title">Submit Request</h2>
          <p class="form-subtitle">Fill out the form below and I'll get back to you via email!</p>
        </div>

        <form class="commission-form" @submit.prevent="goToReview" id="commission-request-form">
          <!-- Honeypot — hidden from humans -->
          <div class="honeypot-field" aria-hidden="true">
            <label for="website">Website</label>
            <input type="text" id="website" v-model="form.website" tabindex="-1" autocomplete="off" />
          </div>

          <div class="form-field">
            <label for="comm-name">Name <span class="required">*</span></label>
            <input type="text" id="comm-name" v-model="form.name" placeholder="Your name" :class="{ 'input-error': validationErrors.name }" />
            <span v-if="validationErrors.name" class="field-error">{{ validationErrors.name }}</span>
          </div>

          <div class="form-field">
            <label for="comm-email">Email <span class="required">*</span></label>
            <input type="email" id="comm-email" v-model="form.email" placeholder="you@example.com" :class="{ 'input-error': validationErrors.email }" />
            <span v-if="validationErrors.email" class="field-error">{{ validationErrors.email }}</span>
          </div>

          <div class="form-field">
            <label for="comm-discord">Discord <span class="optional">(optional)</span></label>
            <input type="text" id="comm-discord" v-model="form.discord" placeholder="username#0000" />
          </div>

          <div class="form-field">
            <label for="comm-type">Commission Type <span class="required">*</span></label>
            <select id="comm-type" v-model="form.commission_type">
              <option v-for="ct in commissionTypes" :key="ct.value" :value="ct.value">{{ ct.label }} — {{ ct.price }}</option>
            </select>
          </div>

          <div class="form-field">
            <label for="comm-desc">Description <span class="required">*</span></label>
            <textarea id="comm-desc" v-model="form.description" rows="5" placeholder="Describe what you'd like commissioned — characters, pose, colors, mood, etc." :class="{ 'input-error': validationErrors.description }"></textarea>
            <span v-if="validationErrors.description" class="field-error">{{ validationErrors.description }}</span>
          </div>

          <!-- Reference Image Upload -->
          <div class="form-field">
            <label>Reference Images <span class="optional">(optional, up to {{ MAX_IMAGES }})</span></label>
            <div
              class="image-dropzone"
              :class="{ 'dropzone-active': isDragging, 'dropzone-has-images': referenceImages.length > 0 }"
              @drop="handleDrop"
              @dragover="handleDragOver"
              @dragleave="handleDragLeave"
              @click="$refs.fileInput.click()"
            >
              <input
                ref="fileInput"
                type="file"
                accept="image/*"
                multiple
                class="file-input-hidden"
                @change="handleImageSelect"
              />
              <div v-if="referenceImages.length === 0" class="dropzone-placeholder">
                <div class="dropzone-icon">🖼️</div>
                <p>Drag & drop images here, or <span class="dropzone-link">browse</span></p>
                <p class="dropzone-hint">Max {{ MAX_IMAGES }} images, {{ MAX_SIZE_MB }}MB each</p>
              </div>
              <div v-else class="image-previews" @click.stop>
                <div v-for="(img, i) in referenceImages" :key="i" class="image-preview-item">
                  <img :src="img.preview" :alt="img.name" />
                  <button class="remove-image-btn" @click.stop="removeImage(i)" type="button" title="Remove">✕</button>
                </div>
                <div
                  v-if="referenceImages.length < MAX_IMAGES"
                  class="add-more-btn"
                  @click.stop="$refs.fileInput.click()"
                >
                  <span>+</span>
                </div>
              </div>
            </div>
            <span v-if="imageError" class="field-error">{{ imageError }}</span>
          </div>

          <!-- TOS Agreement -->
          <div class="form-field tos-checkbox-field">
            <label class="tos-checkbox-label" :class="{ 'input-error-text': validationErrors.tos }">
              <input type="checkbox" v-model="tosAgreed" id="tos-agree" />
              <span>I agree to the <a href="#" @click.prevent="document.querySelector('.tos-section')?.scrollIntoView({ behavior: 'smooth' })">Terms of Service</a></span>
            </label>
            <span v-if="validationErrors.tos" class="field-error">{{ validationErrors.tos }}</span>
          </div>

          <button type="submit" class="form-btn primary-btn" id="commission-review-btn">Review Request →</button>
        </form>
      </div>

      <!-- STEP 2: Review & Confirm -->
      <div v-else-if="formStep === 2" class="commission-review">
        <h2 class="panel-title">Review Your Request</h2>
        <div class="review-card">
          <div class="review-row"><span class="review-label">Name</span><span class="review-value">{{ form.name }}</span></div>
          <div class="review-row"><span class="review-label">Email</span><span class="review-value">{{ form.email }}</span></div>
          <div class="review-row" v-if="form.discord"><span class="review-label">Discord</span><span class="review-value">{{ form.discord }}</span></div>
          <div class="review-row"><span class="review-label">Type</span><span class="review-value">{{ typeLabel }}</span></div>
          <div class="review-row"><span class="review-label">Price</span><span class="review-value review-price">{{ typePrice }}</span></div>
          <div class="review-row"><span class="review-label">Description</span><span class="review-value review-desc">{{ form.description }}</span></div>
        </div>

        <!-- Reference Image Previews in Review -->
        <div v-if="referenceImages.length > 0" class="review-images-section">
          <h4>Reference Images ({{ referenceImages.length }})</h4>
          <div class="review-images-grid">
            <div v-for="(img, i) in referenceImages" :key="i" class="review-image-thumb">
              <img :src="img.preview" :alt="img.name" />
            </div>
          </div>
        </div>

        <div v-if="submitError" class="submit-error">⚠ {{ submitError }}</div>

        <div class="review-actions">
          <button class="form-btn secondary-btn" @click="goBackToForm" :disabled="submitting" id="commission-back-btn">← Go Back</button>
          <button class="form-btn primary-btn" @click="submitCommission" :disabled="submitting" id="commission-submit-btn">
            {{ submitting ? 'Submitting...' : 'Submit Request' }}
          </button>
        </div>
      </div>

      <!-- STEP 3: Success -->
      <div v-else-if="formStep === 3" class="commission-success" id="commission-success">
        <div class="success-icon">✅</div>
        <h3>Request Received!</h3>
        <p class="success-message">
          Your commission request has been received!<br />
          <strong>A confirmation receipt has been sent to your email.</strong>
        </p>
        <p class="success-ref" v-if="commissionId">Reference #{{ commissionId }}</p>
        <div class="success-details">
          <div class="success-detail-row">
            <span>Type:</span>
            <span>{{ typeLabel }} — {{ typePrice }}</span>
          </div>
        </div>
        <button class="form-btn secondary-btn" @click="resetForm" id="commission-new-btn">Submit Another Request</button>
      </div>

    </main>
  </div>
</template>

<style scoped>
/* ═══ Two-Panel Layout ═══════════════════════════════════════════════════════ */
.commission-page {
  display: flex !important;
  gap: 2.5rem;
  align-items: flex-start;
}

.commission-left-panel {
  flex: 1;
  max-width: 380px;
  min-width: 280px;
  position: sticky;
  top: 180px;
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
}

.commission-right-panel {
  flex: 1.5;
  min-width: 0;
}

.commission-right-panel.full-width-success {
  flex: 1;
  width: 100%;
  max-width: 100%;
}

.panel-title {
  margin: 0 0 1rem;
  color: #fff;
  font-size: 1.3rem;
  border-bottom: 2px solid var(--bg-lighter);
  padding-bottom: 0.5rem;
}

/* ═══ Pricing Card ═══════════════════════════════════════════════════════════ */
.pricing-card {
  background: var(--bg-panel);
  border: 1px solid var(--accent-base);
  border-radius: 10px;
  padding: 1.3rem;
}

.pricing-table {
  display: flex;
  flex-direction: column;
  gap: 0;
}

.pricing-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0.6rem 0.8rem;
  border-radius: 6px;
  transition: all 0.25s ease;
  border-left: 3px solid transparent;
}

.pricing-row:not(:last-child) {
  border-bottom: 1px solid var(--bg-lighter);
}

.pricing-active {
  background: rgba(170, 170, 255, 0.08);
  border-left-color: var(--accent-light);
}

.pricing-type {
  color: rgba(255,255,255,0.85);
  font-size: 0.9rem;
}

.pricing-active .pricing-type {
  color: #fff;
  font-weight: bold;
}

.pricing-price {
  color: var(--accent-light);
  font-weight: bold;
  font-size: 0.95rem;
}

.selection-summary {
  margin-top: 1rem;
  padding-top: 1rem;
  border-top: 1px solid var(--accent-base);
  text-align: center;
}

.summary-label {
  color: #888;
  font-size: 0.75rem;
  text-transform: uppercase;
  letter-spacing: 1px;
  margin-bottom: 0.3rem;
}

.summary-value {
  color: #fff;
  font-size: 1.05rem;
  font-weight: bold;
}

.summary-price {
  color: var(--accent-light);
  font-size: 1.4rem;
  font-weight: bold;
  margin-top: 0.2rem;
}

/* ═══ Examples Grid ══════════════════════════════════════════════════════════ */
.section-label {
  color: var(--accent-light);
  font-size: 0.85rem;
  text-transform: uppercase;
  letter-spacing: 1px;
  margin: 0 0 0.8rem;
}

.examples-section {
  background: var(--bg-panel);
  border: 1px solid var(--accent-base);
  border-radius: 10px;
  padding: 1.3rem;
}

.examples-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 0.5rem;
}

.example-thumb {
  aspect-ratio: 1;
  border-radius: 6px;
  overflow: hidden;
  cursor: pointer;
  border: 1px solid var(--accent-base);
  transition: transform 0.2s, border-color 0.2s;
}

.example-thumb:hover {
  transform: scale(1.05);
  border-color: var(--accent-light);
}

.example-thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

/* ═══ TOS Section ════════════════════════════════════════════════════════════ */
.tos-section {
  background: var(--bg-panel);
  border: 1px solid var(--accent-base);
  border-radius: 10px;
  padding: 1.3rem;
}

.tos-content {
  color: var(--accent-light);
  font-size: 0.82rem;
  line-height: 1.65;
  max-height: 300px;
  overflow-y: auto;
  padding-right: 0.5rem;
}

.tos-content::-webkit-scrollbar {
  width: 4px;
}

.tos-content::-webkit-scrollbar-track {
  background: transparent;
}

.tos-content::-webkit-scrollbar-thumb {
  background: var(--bg-lighter);
  border-radius: 2px;
}

.tos-content p {
  margin: 0 0 0.5rem;
}

.tos-content ol {
  padding-left: 1.2rem;
  margin: 0;
}

.tos-content li {
  margin-bottom: 0.5rem;
}

.tos-content strong {
  color: rgba(255,255,255,0.85);
}

/* ═══ Form ═══════════════════════════════════════════════════════════════════ */
.form-container {
  /* no extra wrapper needed */
}

.form-header {
  margin-bottom: 1.5rem;
}

.form-subtitle {
  color: var(--accent-light);
  margin: 0;
  font-size: 0.95rem;
}

/* Honeypot — invisible */
.honeypot-field {
  position: absolute;
  left: -9999px;
  opacity: 0;
  height: 0;
  width: 0;
  overflow: hidden;
}

.commission-form {
  display: flex;
  flex-direction: column;
  gap: 1.2rem;
}

.form-field {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}

.form-field label {
  color: rgba(255,255,255,0.85);
  font-weight: bold;
  font-size: 0.9rem;
}

.required { color: #ff8888; }
.optional { color: #888; font-weight: normal; font-size: 0.85rem; }

.form-field input,
.form-field textarea,
.form-field select {
  background: var(--bg-lighter);
  border: 1px solid var(--bg-lighter);
  color: #fff;
  padding: 0.7rem;
  border-radius: 6px;
  font-family: inherit;
  font-size: 0.95rem;
  transition: border-color 0.2s;
}

.form-field input:focus,
.form-field textarea:focus,
.form-field select:focus {
  outline: none;
  border-color: var(--accent-light);
}

.form-field select {
  cursor: pointer;
}

.input-error {
  border-color: #ff6666 !important;
}

.input-error-text {
  color: #ff8888 !important;
}

.field-error {
  color: #ff8888;
  font-size: 0.82rem;
}

/* ═══ Image Upload Dropzone ══════════════════════════════════════════════════ */
.file-input-hidden {
  display: none;
}

.image-dropzone {
  border: 2px dashed var(--bg-lighter);
  border-radius: 8px;
  padding: 1.5rem;
  text-align: center;
  cursor: pointer;
  transition: all 0.25s ease;
  background: var(--bg-panel);
  min-height: 100px;
}

.image-dropzone:hover,
.dropzone-active {
  border-color: var(--accent-light);
  background: rgba(170, 170, 255, 0.05);
}

.dropzone-has-images {
  cursor: default;
  padding: 0.8rem;
}

.dropzone-icon {
  font-size: 2rem;
  margin-bottom: 0.5rem;
}

.dropzone-placeholder p {
  color: var(--accent-light);
  margin: 0.3rem 0;
  font-size: 0.9rem;
}

.dropzone-link {
  color: var(--accent-light);
  text-decoration: underline;
  cursor: pointer;
}

.dropzone-hint {
  color: #666 !important;
  font-size: 0.8rem !important;
}

.image-previews {
  display: flex;
  gap: 0.6rem;
  flex-wrap: wrap;
}

.image-preview-item {
  position: relative;
  width: 90px;
  height: 90px;
  border-radius: 6px;
  overflow: hidden;
  border: 1px solid var(--bg-lighter);
}

.image-preview-item img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.remove-image-btn {
  position: absolute;
  top: 2px;
  right: 2px;
  width: 20px;
  height: 20px;
  background: rgba(0,0,0,0.7);
  color: #fff;
  border: none;
  border-radius: 50%;
  font-size: 0.65rem;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: background 0.2s;
}

.remove-image-btn:hover {
  background: rgba(255, 80, 80, 0.8);
}

.add-more-btn {
  width: 90px;
  height: 90px;
  border-radius: 6px;
  border: 2px dashed var(--bg-lighter);
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: border-color 0.2s;
  color: #888;
  font-size: 1.5rem;
}

.add-more-btn:hover {
  border-color: var(--accent-light);
  color: var(--accent-light);
}

/* ═══ TOS Checkbox ═══════════════════════════════════════════════════════════ */
.tos-checkbox-field {
  flex-direction: row;
  align-items: flex-start;
  gap: 0.5rem;
}

.tos-checkbox-label {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  cursor: pointer;
  font-weight: normal !important;
  color: rgba(255,255,255,0.85) !important;
  font-size: 0.9rem !important;
}

.tos-checkbox-label input[type="checkbox"] {
  width: 16px;
  height: 16px;
  accent-color: var(--accent-light);
  cursor: pointer;
  flex-shrink: 0;
}

.tos-checkbox-label a {
  color: var(--accent-light);
  text-decoration: underline;
}

/* ═══ Buttons ════════════════════════════════════════════════════════════════ */
.form-btn {
  padding: 0.8rem 1.5rem;
  border: none;
  border-radius: 6px;
  font-size: 1rem;
  font-weight: bold;
  cursor: pointer;
  transition: background 0.2s, transform 0.1s;
}

.form-btn:active {
  transform: scale(0.98);
}

.primary-btn {
  background: var(--accent-light);
  color: #111;
  align-self: flex-start;
}
.primary-btn:hover { background: #8888ff; }
.primary-btn:disabled { background: var(--bg-lighter); color: #888; cursor: not-allowed; }

.secondary-btn {
  background: #3a3a3a;
  color: rgba(255,255,255,0.85);
  border: 1px solid var(--bg-lighter);
}
.secondary-btn:hover { background: #4a4a4a; }

/* ═══ Review Step ════════════════════════════════════════════════════════════ */
.commission-review {
  /* full width of the right panel */
}

.commission-review h3,
.commission-review h4 {
  color: #fff;
  margin: 0 0 0.8rem;
}

.review-card {
  background: var(--bg-panel);
  border: 1px solid var(--accent-base);
  border-radius: 8px;
  padding: 1.2rem;
  margin-bottom: 1.5rem;
}

.review-row {
  display: flex;
  gap: 1rem;
  padding: 0.5rem 0;
  border-bottom: 1px solid var(--bg-lighter);
}
.review-row:last-child { border-bottom: none; }

.review-label {
  color: #888;
  font-size: 0.85rem;
  min-width: 100px;
  flex-shrink: 0;
}

.review-value {
  color: #ddd;
  font-size: 0.95rem;
  word-break: break-word;
}

.review-price {
  color: var(--accent-light);
  font-weight: bold;
}

.review-desc {
  white-space: pre-wrap;
}

.review-images-section {
  margin-bottom: 1.5rem;
}

.review-images-section h4 {
  font-size: 0.95rem;
  margin-bottom: 0.8rem;
}

.review-images-grid {
  display: flex;
  gap: 0.6rem;
  flex-wrap: wrap;
}

.review-image-thumb {
  width: 100px;
  height: 100px;
  border-radius: 6px;
  overflow: hidden;
  border: 1px solid var(--accent-base);
}

.review-image-thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.review-actions {
  display: flex;
  gap: 1rem;
}

.submit-error {
  color: #ff8888;
  background: #3a1a1a;
  border: 1px solid #5a2a2a;
  border-radius: 6px;
  padding: 0.7rem 1rem;
  margin-bottom: 1rem;
  font-size: 0.9rem;
}

/* ═══ Success Step ═══════════════════════════════════════════════════════════ */
.commission-success {
  text-align: center;
  max-width: 500px;
  margin: 0 auto;
  padding: 3rem 0;
}

.success-icon {
  font-size: 3rem;
  margin-bottom: 0.5rem;
}

.commission-success h3 {
  color: #aaffaa;
  font-size: 1.5rem;
  margin: 0 0 1rem;
}

.success-message {
  color: rgba(255,255,255,0.85);
  font-size: 1.05rem;
  line-height: 1.6;
  margin-bottom: 1rem;
}

.success-message strong {
  color: var(--accent-light);
}

.success-ref {
  color: #888;
  font-size: 0.85rem;
  margin-bottom: 1rem;
}

.success-details {
  background: var(--bg-panel);
  border: 1px solid var(--accent-base);
  border-radius: 8px;
  padding: 1rem;
  margin-bottom: 1.5rem;
  display: inline-block;
}

.success-detail-row {
  display: flex;
  gap: 1rem;
  justify-content: center;
}

.success-detail-row span:first-child {
  color: #888;
}

.success-detail-row span:last-child {
  color: var(--accent-light);
  font-weight: bold;
}

/* ═══ Responsive ═════════════════════════════════════════════════════════════ */
@media (max-width: 900px) {
  .commission-page {
    flex-direction: column !important;
  }

  .commission-left-panel {
    max-width: 100%;
    position: static;
    order: 2;
  }

  .commission-right-panel {
    order: 1;
    width: 100%;
  }
}
</style>
