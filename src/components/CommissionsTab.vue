<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue';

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
    });
});

const displayedCount = ref(15);
const colCount = ref(3);

const updateColCount = () => {
  if (window.innerWidth <= 600) colCount.value = 1;
  else if (window.innerWidth <= 900) colCount.value = 2;
  else colCount.value = 3;
};

const displayedArt = computed(() => {
  return commissionsArt.value.slice(0, displayedCount.value);
});

const columnedArt = computed(() => {
  const cols = Array.from({length: colCount.value}, () => []);
  displayedArt.value.forEach((art, i) => {
    cols[i % colCount.value].push(art);
  });
  return cols;
});

const handleScroll = () => {
  if (window.innerHeight + window.scrollY >= document.body.offsetHeight - 800) {
    if (displayedCount.value < commissionsArt.value.length) {
      displayedCount.value += 15;
    }
  }
};

onMounted(() => {
  window.addEventListener('resize', updateColCount);
  updateColCount();
  window.addEventListener('scroll', handleScroll);
  handleScroll();
});

onUnmounted(() => {
  window.removeEventListener('resize', updateColCount);
  window.removeEventListener('scroll', handleScroll);
});

// ─── Commission Form State ──────────────────────────────────────────────────
const formStep = ref(1); // 1 = fill, 2 = review, 3 = success
const submitting = ref(false);
const submitError = ref('');
const commissionId = ref(null);

const form = ref({
  name: '',
  email: '',
  discord: '',
  commission_type: 'headshot',
  description: '',
  reference_urls: '',
  budget: '',
  website: ''  // honeypot
});

const commissionTypes = [
  { value: 'headshot', label: 'Headshot / Bust' },
  { value: 'halfbody', label: 'Half Body' },
  { value: 'fullbody', label: 'Full Body' },
  { value: 'reference_sheet', label: 'Reference Sheet' },
  { value: 'other', label: 'Other' }
];

const validationErrors = ref({});

function validateForm() {
  const errors = {};
  if (!form.value.name.trim()) errors.name = 'Name is required';
  if (!form.value.email.trim()) errors.email = 'Email is required';
  else if (!form.value.email.includes('@') || !form.value.email.includes('.')) errors.email = 'Please enter a valid email';
  if (!form.value.description.trim()) errors.description = 'Please describe what you want';
  validationErrors.value = errors;
  return Object.keys(errors).length === 0;
}

function goToReview() {
  if (validateForm()) {
    formStep.value = 2;
    // Scroll to top of form
    const el = document.querySelector('.commission-form-section');
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  }
}

function goBackToForm() {
  formStep.value = 1;
}

async function submitCommission() {
  submitting.value = true;
  submitError.value = '';

  try {
    // Parse reference URLs into array
    const refUrls = form.value.reference_urls
      .split('\n')
      .map(u => u.trim())
      .filter(u => u.length > 0);

    const res = await fetch('/api/commissions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: form.value.name.trim(),
        email: form.value.email.trim(),
        discord: form.value.discord.trim() || undefined,
        commission_type: form.value.commission_type,
        description: form.value.description.trim(),
        reference_urls: refUrls.length > 0 ? refUrls : undefined,
        budget: form.value.budget.trim() || undefined,
        website: form.value.website // honeypot
      })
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
  form.value = {
    name: '',
    email: '',
    discord: '',
    commission_type: 'headshot',
    description: '',
    reference_urls: '',
    budget: '',
    website: ''
  };
  validationErrors.value = {};
  submitError.value = '';
  commissionId.value = null;
  formStep.value = 1;
}

const typeLabel = computed(() => {
  const t = commissionTypes.find(ct => ct.value === form.value.commission_type);
  return t ? t.label : form.value.commission_type;
});
</script>

<template>
  <div class="main-content gallery-content">
    <main class="content-area full-width">

      <!-- ═══ COMMISSION EXAMPLES GALLERY ═══ -->
      <div class="gallery-header">
        <h2>Commissions</h2>
      </div>
      <div v-if="loading" style="color: #ccc; margin-top: 2rem; text-align: center;">Loading commissions...</div>
      <div v-else class="art-grid gallery-grid">
        <p v-if="commissionsArt.length === 0" style="color: #aaa; grid-column: 1 / -1; text-align: center; margin-top: 2rem;">No commissions available yet. Check back soon!</p>
        <div v-for="colIndex in colCount" :key="colIndex" class="art-column">
          <div v-for="art in columnedArt[colIndex - 1]" :key="art.id" class="art-card">
            <div class="art-img-container" @click="emit('openModal', art)">
              <img :src="art.url" :alt="art.caption" class="art-image" loading="lazy" />
            </div>
            <div class="art-caption-area">
              <p v-if="art.caption" class="art-caption">{{ art.caption }}</p>
              <div class="art-tags">
                <span v-for="tag in art.tags" :key="tag" class="art-tag">#{{ tag }}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- ═══ COMMISSION REQUEST FORM ═══ -->
      <div class="commission-form-section">
        <div class="form-divider">
          <h2>Request a Commission</h2>
          <p class="form-subtitle">Fill out the form below and I'll get back to you via email!</p>
        </div>

        <!-- STEP 1: Fill Form -->
        <form v-if="formStep === 1" class="commission-form" @submit.prevent="goToReview" id="commission-request-form">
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
              <option v-for="ct in commissionTypes" :key="ct.value" :value="ct.value">{{ ct.label }}</option>
            </select>
          </div>

          <div class="form-field">
            <label for="comm-desc">Description <span class="required">*</span></label>
            <textarea id="comm-desc" v-model="form.description" rows="5" placeholder="Describe what you'd like commissioned — characters, pose, colors, mood, etc." :class="{ 'input-error': validationErrors.description }"></textarea>
            <span v-if="validationErrors.description" class="field-error">{{ validationErrors.description }}</span>
          </div>

          <div class="form-field">
            <label for="comm-refs">Reference URLs <span class="optional">(optional, one per line)</span></label>
            <textarea id="comm-refs" v-model="form.reference_urls" rows="3" placeholder="https://example.com/ref1.png&#10;https://example.com/ref2.png"></textarea>
          </div>

          <div class="form-field">
            <label for="comm-budget">Budget Range <span class="optional">(optional)</span></label>
            <input type="text" id="comm-budget" v-model="form.budget" placeholder="e.g. $50-100" />
          </div>

          <button type="submit" class="form-btn primary-btn" id="commission-review-btn">Review Request →</button>
        </form>

        <!-- STEP 2: Review & Confirm -->
        <div v-else-if="formStep === 2" class="commission-review">
          <h3>Review Your Request</h3>
          <div class="review-card">
            <div class="review-row"><span class="review-label">Name</span><span class="review-value">{{ form.name }}</span></div>
            <div class="review-row"><span class="review-label">Email</span><span class="review-value">{{ form.email }}</span></div>
            <div class="review-row" v-if="form.discord"><span class="review-label">Discord</span><span class="review-value">{{ form.discord }}</span></div>
            <div class="review-row"><span class="review-label">Type</span><span class="review-value">{{ typeLabel }}</span></div>
            <div class="review-row"><span class="review-label">Description</span><span class="review-value review-desc">{{ form.description }}</span></div>
            <div class="review-row" v-if="form.reference_urls"><span class="review-label">References</span><span class="review-value review-desc">{{ form.reference_urls }}</span></div>
            <div class="review-row" v-if="form.budget"><span class="review-label">Budget</span><span class="review-value">{{ form.budget }}</span></div>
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
            <strong>You'll be mailed back at the email you provided.</strong>
          </p>
          <p class="success-ref" v-if="commissionId">Reference #{{ commissionId }}</p>
          <button class="form-btn secondary-btn" @click="resetForm" id="commission-new-btn">Submit Another Request</button>
        </div>
      </div>

    </main>
  </div>
</template>

<style scoped>
.gallery-content {
  display: block;
}

.gallery-grid {
  display: flex !important;
  flex-direction: row;
  align-items: flex-start;
  gap: 2rem;
  column-count: auto !important;
}

.art-column {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 2rem;
  min-width: 0;
}

.art-card {
  margin-bottom: 0 !important;
}

.gallery-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  border-bottom: 2px solid #555;
  margin-bottom: 1.5rem;
  padding-bottom: 0.5rem;
}

.gallery-header h2 {
  border-bottom: none;
  margin-bottom: 0;
  padding-bottom: 0;
}

/* ═══ Commission Form Section ═══════════════════════════════════════════════ */
.commission-form-section {
  margin-top: 4rem;
  border-top: 2px solid #555;
  padding-top: 2rem;
}

.form-divider h2 {
  margin: 0 0 0.3rem;
  color: #fff;
}

.form-subtitle {
  color: #aaa;
  margin: 0 0 2rem;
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
  max-width: 600px;
}

.form-field {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}

.form-field label {
  color: #ccc;
  font-weight: bold;
  font-size: 0.9rem;
}

.required { color: #ff8888; }
.optional { color: #888; font-weight: normal; font-size: 0.85rem; }

.form-field input,
.form-field textarea,
.form-field select {
  background: #333;
  border: 1px solid #555;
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
  border-color: #aaaaff;
}

.form-field select {
  cursor: pointer;
}

.input-error {
  border-color: #ff6666 !important;
}

.field-error {
  color: #ff8888;
  font-size: 0.82rem;
}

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
  background: #aaaaff;
  color: #111;
  align-self: flex-start;
}
.primary-btn:hover { background: #8888ff; }
.primary-btn:disabled { background: #555; color: #888; cursor: not-allowed; }

.secondary-btn {
  background: #3a3a3a;
  color: #ccc;
  border: 1px solid #555;
}
.secondary-btn:hover { background: #4a4a4a; }

/* ═══ Review Step ═══════════════════════════════════════════════════════════ */
.commission-review {
  max-width: 600px;
}

.commission-review h3 {
  margin: 0 0 1rem;
  color: #fff;
}

.review-card {
  background: #2a2a2a;
  border: 1px solid #444;
  border-radius: 8px;
  padding: 1.2rem;
  margin-bottom: 1.5rem;
}

.review-row {
  display: flex;
  gap: 1rem;
  padding: 0.5rem 0;
  border-bottom: 1px solid #333;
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

.review-desc {
  white-space: pre-wrap;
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

/* ═══ Success Step ═════════════════════════════════════════════════════════ */
.commission-success {
  text-align: center;
  max-width: 500px;
  margin: 0 auto;
  padding: 2rem 0;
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
  color: #ccc;
  font-size: 1.05rem;
  line-height: 1.6;
  margin-bottom: 1rem;
}

.success-message strong {
  color: #aaaaff;
}

.success-ref {
  color: #888;
  font-size: 0.85rem;
  margin-bottom: 1.5rem;
}
</style>
