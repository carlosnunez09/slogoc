<script setup>
// ─── ReviewPage ─────────────────────────────────────────────────────────────
// One-time review form that the client lands on via the link in their
// "commission complete" email. The URL contains a single-use UUID token
// (?token=xxxx) — see functions/api/commissions.js for how it's minted and
// functions/api/reviews/submit.js for how it's validated.
//
// Flow:
//   1. Page loads with ?token=<uuid> → form is shown
//   2. Client fills out star ratings + optional text → submit
//   3. Server validates token, creates Review row as 'pending', nulls the
//      token so the link can't be re-used.
//   4. Admin approves the review (admin dashboard) before it appears publicly.
//
// `preview` prop / ?preview=1 lets the admin view the form without a token —
// used in the admin Preview tab. In preview mode, submit is disabled.

import { ref, computed, onMounted } from 'vue';
import { useRoute } from 'vue-router';

const props = defineProps({ preview: { type: Boolean, default: false } });
const route = useRoute();
// The single-use token from the email link. Required unless we're in preview mode.
const token = computed(() => route.query.token || '');
// True if rendered inside the admin preview, where the form is shown but submit is disabled.
const isPreview = computed(() => props.preview || route.query.preview === '1');

// State machine for the page:
//   form       = showing the input form
//   submitting = POST in flight
//   success    = thank-you message
//   invalid    = token missing / already used / unknown
const state = ref('form');
const error = ref('');

// All ratings start at 0 (= "no answer"). The overall_rating is required;
// the three sub-ratings (communication/turnaround/cost) are optional.
const form = ref({
  nickname: '',
  overall_rating: 0,
  communication_rating: 0,
  turnaround_rating: 0,
  cost_rating: 0,
  review_text: '',
  private_feedback: '',
});

onMounted(() => {
  // No token + not in preview mode = bad link. Show "invalid" immediately
  // rather than letting the user fill out a form that'll never submit.
  if (!token.value && !isPreview.value) {
    state.value = 'invalid';
  }
});

// Star button click handler. Sets the rating for `field` to `val`.
// Same handler used for the overall stars + all three scale rows.
function setRating(field, val) {
  form.value[field] = val;
}

const ratingScales = [
  {
    field: 'communication_rating',
    label: 'Communication Satisfaction',
    sublabel: 'How satisfied were you with communication?',
    low: 'Not at all Satisfied',
    high: 'Very Satisfied',
  },
  {
    field: 'turnaround_rating',
    label: 'Turnaround Satisfaction',
    sublabel: 'Was your commission completed within a clear and reasonable timeframe?',
    low: 'Not at all Satisfied with Timeframe',
    high: 'Very Satisfied with Timeframe',
  },
  {
    field: 'cost_rating',
    label: 'Cost Satisfaction',
    sublabel: "Did you feel the commission's quality matched the price well?",
    low: 'Not Satisfied, too expensive',
    high: 'Very Satisfied, fit well',
  },
];

// Submit the review. Sends `null` (not empty strings/zero) for optional
// fields so the server can store SQL NULL rather than empty values —
// makes queries like "did the client leave any private feedback?" simpler.
//
// 404 from the server = token invalid or already used → switch to the
// "Link unavailable" state. Any other non-2xx is a soft error: surface
// the message inline and let the user retry.
async function submit() {
  if (isPreview.value) { error.value = 'Preview mode — submissions are disabled.'; return; }
  error.value = '';

  if (!form.value.nickname.trim()) { error.value = 'Nickname is required.'; return; }
  if (!form.value.overall_rating) { error.value = 'Overall rating is required.'; return; }

  state.value = 'submitting';

  try {
    const res = await fetch(`/api/reviews/submit?token=${encodeURIComponent(token.value)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        nickname: form.value.nickname.trim(),
        overall_rating: form.value.overall_rating,
        // `|| null` converts 0 (= unrated) and empty strings to null so the
        // server stores SQL NULL rather than 0/"". The 0 rating is treated
        // as "no answer" since the UI never sets it back to 0 after a click.
        communication_rating: form.value.communication_rating || null,
        turnaround_rating: form.value.turnaround_rating || null,
        cost_rating: form.value.cost_rating || null,
        review_text: form.value.review_text.trim() || null,
        private_feedback: form.value.private_feedback.trim() || null,
      }),
    });

    if (res.status === 404) {
      state.value = 'invalid';
      return;
    }

    if (!res.ok) {
      const data = await res.json();
      error.value = data.error || 'Something went wrong. Please try again.';
      state.value = 'form';
      return;
    }

    state.value = 'success';
  } catch {
    error.value = 'Network error. Please try again.';
    state.value = 'form';
  }
}
</script>

<template>
  <div class="review-page">
    <div class="review-card">

      <!-- Invalid / used token -->
      <div v-if="state === 'invalid'" class="state-msg">
        <div class="state-icon">🔒</div>
        <h2>Link unavailable</h2>
        <p>This review link has already been used or is no longer valid.</p>
      </div>

      <!-- Success -->
      <div v-else-if="state === 'success'" class="state-msg">
        <div class="state-icon">⭐</div>
        <h2>Thanks for your review!</h2>
        <p>It'll appear on the site once approved.</p>
      </div>

      <!-- Form -->
      <div v-else>
        <div class="review-header">
          <h1>Slogoc Commission Review</h1>
          <p class="review-subtitle">Got a commission from Slogoc recently? We'd like to hear your experience!</p>
        </div>

        <form @submit.prevent="submit" class="review-form">

          <!-- Nickname -->
          <div class="field-group">
            <label class="field-label">Username / Nickname <span class="required">*</span></label>
            <input
              v-model="form.nickname"
              type="text"
              maxlength="100"
              placeholder="Your name or handle"
              class="text-input"
            />
          </div>

          <!-- Overall Rating (stars) -->
          <div class="field-group">
            <label class="field-label">Overall Rating <span class="required">*</span></label>
            <div class="star-row">
              <button
                v-for="n in 5"
                :key="n"
                type="button"
                class="star-btn"
                :class="{ active: n <= form.overall_rating }"
                @click="setRating('overall_rating', n)"
                :aria-label="`${n} star${n > 1 ? 's' : ''}`"
              >★</button>
            </div>
          </div>

          <!-- 3 labeled scales -->
          <div v-for="scale in ratingScales" :key="scale.field" class="field-group">
            <label class="field-label">{{ scale.label }} <span class="optional">(optional)</span></label>
            <p class="field-sublabel">{{ scale.sublabel }}</p>
            <div class="scale-row">
              <span class="scale-label scale-label-low">{{ scale.low }}</span>
              <div class="scale-buttons">
                <button
                  v-for="n in 5"
                  :key="n"
                  type="button"
                  class="scale-btn"
                  :class="{ active: n <= form[scale.field] }"
                  @click="setRating(scale.field, n)"
                  :aria-label="`${n}`"
                >{{ n }}</button>
              </div>
              <span class="scale-label scale-label-high">{{ scale.high }}</span>
            </div>
          </div>

          <!-- Public review -->
          <div class="field-group">
            <label class="field-label">What do you want others to know about your experience and commission? <span class="optional">(optional)</span></label>
            <p class="field-note">This will not be edited — everything you say will go up on my page for others, both good and bad.</p>
            <textarea
              v-model="form.review_text"
              maxlength="1000"
              rows="5"
              class="textarea-input"
              placeholder="Share your experience..."
            ></textarea>
            <span class="char-count">{{ form.review_text.length }} / 1000</span>
          </div>

          <!-- Private feedback -->
          <div class="field-group">
            <label class="field-label">How do you think I can improve this process / my commission quality?</label>
            <p class="field-note private-note">This will not be shown on the website — goes only to Slogoc.</p>
            <textarea
              v-model="form.private_feedback"
              maxlength="1000"
              rows="4"
              class="textarea-input"
              placeholder="Optional — your honest feedback helps me improve."
            ></textarea>
            <span class="char-count">{{ form.private_feedback.length }} / 1000</span>
          </div>

          <p v-if="error" class="form-error">{{ error }}</p>

          <button type="submit" class="submit-btn" :disabled="state === 'submitting'">
            {{ state === 'submitting' ? 'Submitting…' : 'Submit Review' }}
          </button>
        </form>
      </div>

    </div>
  </div>
</template>

<style scoped>
/* ── Page shell ─────────────────────────────────────────────── */
.review-page {
  min-height: 100vh;
  background: var(--bg-dark);
  display: flex;
  align-items: flex-start;
  justify-content: center;
  padding: 3rem 1rem 5rem;
}

.review-card {
  background: var(--bg-panel);
  border: 1px solid var(--accent-base);
  border-radius: 14px;
  width: 100%;
  max-width: 640px;
  padding: 2.5rem 2.2rem;
  color: var(--accent-light);
  /* reset the global text-align: center on #app */
  text-align: left;
}

/* ── Header ─────────────────────────────────────────────────── */
.review-header {
  margin-bottom: 2rem;
  padding-bottom: 1.5rem;
  border-bottom: 1px solid var(--accent-base);
}

.review-header h1 {
  color: #fff;
  font-size: 1.6rem;
  margin: 0 0 0.4rem;
  line-height: 1.2;
}

.review-subtitle {
  color: rgba(243, 234, 255, 0.6);
  margin: 0;
  font-size: 0.92rem;
}

/* ── Form layout ─────────────────────────────────────────────── */
.review-form {
  display: flex;
  flex-direction: column;
  gap: 1.8rem;
}

.field-group {
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
}

.field-label {
  color: var(--accent-light);
  font-size: 0.93rem;
  font-weight: 600;
}

.field-sublabel {
  color: rgba(243, 234, 255, 0.5);
  font-size: 0.82rem;
  margin: 0;
}

.field-note {
  color: rgba(243, 234, 255, 0.45);
  font-size: 0.8rem;
  margin: 0;
  font-style: italic;
}

.private-note {
  color: rgba(180, 160, 255, 0.6);
}

.required {
  color: #ff7eb3;
}

.optional {
  color: rgba(243, 234, 255, 0.35);
  font-size: 0.8rem;
  font-weight: 400;
}

/* ── Text input ─────────────────────────────────────────────── */
.text-input {
  background: var(--bg-dark);
  border: 1px solid var(--accent-base);
  border-radius: 7px;
  color: #fff;
  padding: 0.65rem 0.9rem;
  font-size: 0.95rem;
  font-family: inherit;
  outline: none;
  transition: border-color 0.2s, box-shadow 0.2s;
  width: 100%;
  box-sizing: border-box;
}
.text-input:focus {
  border-color: var(--accent-light);
  box-shadow: 0 0 0 3px rgba(94, 64, 156, 0.35);
}

/* ── Stars ──────────────────────────────────────────────────── */
.star-row {
  display: flex;
  gap: 0.2rem;
}

.star-btn {
  background: transparent !important;
  border: none !important;
  box-shadow: none !important;
  font-size: 2.2rem;
  color: var(--bg-lighter);
  cursor: pointer;
  padding: 0 0.1rem;
  line-height: 1;
  transition: color 0.12s, transform 0.1s;
}
.star-btn:hover,
.star-btn.active {
  color: #ffd700 !important;
  background: transparent !important;
  border-color: transparent !important;
}
.star-btn:hover {
  transform: scale(1.18);
}

/* ── Scale row (1-5 labeled) ────────────────────────────────── */
.scale-row {
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  align-items: center;
  gap: 0.7rem;
}

.scale-label {
  font-size: 0.72rem;
  color: rgba(243, 234, 255, 0.45);
  line-height: 1.3;
}

.scale-label-high {
  text-align: right;
}

.scale-buttons {
  display: flex;
  gap: 0.4rem;
}

.scale-btn {
  width: 40px;
  height: 40px;
  border-radius: 50% !important;
  border: 1px solid var(--accent-base) !important;
  background: var(--bg-dark) !important;
  color: rgba(243, 234, 255, 0.6) !important;
  font-size: 0.88rem;
  font-weight: 700;
  cursor: pointer;
  transition: background 0.15s, border-color 0.15s, color 0.15s;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0;
}
.scale-btn:hover {
  border-color: var(--accent-light) !important;
  color: #fff !important;
  background: var(--bg-lighter) !important;
}
.scale-btn.active {
  background: var(--accent-base) !important;
  border-color: var(--accent-light) !important;
  color: #fff !important;
}

/* ── Textarea ───────────────────────────────────────────────── */
.textarea-input {
  background: var(--bg-dark);
  border: 1px solid var(--accent-base);
  border-radius: 7px;
  color: #fff;
  padding: 0.75rem 0.9rem;
  font-size: 0.9rem;
  resize: vertical;
  outline: none;
  font-family: inherit;
  transition: border-color 0.2s, box-shadow 0.2s;
  width: 100%;
  box-sizing: border-box;
}
.textarea-input:focus {
  border-color: var(--accent-light);
  box-shadow: 0 0 0 3px rgba(94, 64, 156, 0.35);
}

.char-count {
  font-size: 0.72rem;
  color: rgba(243, 234, 255, 0.3);
  text-align: right;
}

/* ── Submit button ──────────────────────────────────────────── */
.submit-btn {
  background: var(--accent-base) !important;
  color: #fff !important;
  border: 1px solid var(--accent-light) !important;
  border-radius: 8px;
  padding: 0.85rem 2rem;
  font-size: 1rem;
  font-weight: 700;
  cursor: pointer;
  transition: background 0.2s, opacity 0.2s;
  align-self: flex-start;
}
.submit-btn:hover:not(:disabled) {
  background: var(--bg-lighter) !important;
  border-color: #fff !important;
}
.submit-btn:disabled {
  opacity: 0.45;
  cursor: default;
}

/* ── Error ──────────────────────────────────────────────────── */
.form-error {
  color: #ff9db8;
  font-size: 0.88rem;
  margin: 0;
  background: rgba(255, 80, 120, 0.08);
  border: 1px solid rgba(255, 80, 120, 0.3);
  border-radius: 7px;
  padding: 0.65rem 0.9rem;
}

/* ── State messages (invalid / success) ─────────────────────── */
.state-msg {
  text-align: center;
  padding: 2.5rem 1rem;
}
.state-icon {
  font-size: 3.5rem;
  margin-bottom: 1rem;
  display: block;
}
.state-msg h2 {
  color: #fff;
  font-size: 1.4rem;
  margin: 0 0 0.6rem;
}
.state-msg p {
  color: rgba(243, 234, 255, 0.6);
  margin: 0;
  font-size: 0.95rem;
}

/* ── Responsive ─────────────────────────────────────────────── */
@media (max-width: 560px) {
  .review-card {
    padding: 1.6rem 1.2rem;
  }
  .scale-row {
    grid-template-columns: 1fr;
    gap: 0.5rem;
  }
  .scale-label-high {
    text-align: left;
    order: 3;
  }
  .scale-buttons {
    order: 2;
  }
}
</style>
