<script setup>
import { ref, computed, onMounted } from 'vue';
import { useRoute } from 'vue-router';

const route = useRoute();
const token = computed(() => route.query.token || '');

const state = ref('form'); // 'form' | 'submitting' | 'success' | 'invalid'
const error = ref('');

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
  if (!token.value) {
    state.value = 'invalid';
  }
});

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

async function submit() {
  error.value = '';

  if (!form.value.nickname.trim()) { error.value = 'Nickname is required.'; return; }
  if (!form.value.overall_rating) { error.value = 'Overall rating is required.'; return; }
  if (!form.value.communication_rating) { error.value = 'Communication rating is required.'; return; }
  if (!form.value.turnaround_rating) { error.value = 'Turnaround rating is required.'; return; }
  if (!form.value.cost_rating) { error.value = 'Cost rating is required.'; return; }
  if (!form.value.review_text.trim()) { error.value = 'Review text is required.'; return; }

  state.value = 'submitting';

  try {
    const res = await fetch(`/api/reviews/submit?token=${encodeURIComponent(token.value)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        nickname: form.value.nickname.trim(),
        overall_rating: form.value.overall_rating,
        communication_rating: form.value.communication_rating,
        turnaround_rating: form.value.turnaround_rating,
        cost_rating: form.value.cost_rating,
        review_text: form.value.review_text.trim(),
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
            <label class="field-label">{{ scale.label }} <span class="required">*</span></label>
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
            <label class="field-label">What do you want others to know about your experience and commission? <span class="required">*</span></label>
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
.review-page {
  min-height: 100vh;
  background: #1a1a1a;
  display: flex;
  align-items: flex-start;
  justify-content: center;
  padding: 3rem 1rem;
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
}

.review-card {
  background: #2a2a2a;
  border: 1px solid #444;
  border-radius: 12px;
  width: 100%;
  max-width: 620px;
  padding: 2.5rem 2rem;
  color: #ccc;
}

/* Header */
.review-header {
  margin-bottom: 2rem;
  border-bottom: 1px solid #444;
  padding-bottom: 1.5rem;
}

.review-header h1 {
  color: #fff;
  font-size: 1.5rem;
  margin: 0 0 0.5rem;
}

.review-subtitle {
  color: #aaa;
  margin: 0;
  font-size: 0.95rem;
}

/* Form */
.review-form {
  display: flex;
  flex-direction: column;
  gap: 1.8rem;
}

.field-group {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
}

.field-label {
  color: #ddd;
  font-size: 0.95rem;
  font-weight: 600;
}

.field-sublabel {
  color: #999;
  font-size: 0.82rem;
  margin: 0;
}

.field-note {
  color: #888;
  font-size: 0.8rem;
  margin: 0;
  font-style: italic;
}

.private-note {
  color: #7a7aaa;
}

.required {
  color: #ff6666;
}

/* Text input */
.text-input {
  background: #1e1e1e;
  border: 1px solid #555;
  border-radius: 6px;
  color: #eee;
  padding: 0.6rem 0.8rem;
  font-size: 0.95rem;
  outline: none;
  transition: border-color 0.2s;
}
.text-input:focus {
  border-color: #7777dd;
}

/* Star rating */
.star-row {
  display: flex;
  gap: 0.3rem;
}

.star-btn {
  background: none;
  border: none;
  font-size: 2rem;
  color: #444;
  cursor: pointer;
  padding: 0;
  line-height: 1;
  transition: color 0.15s, transform 0.1s;
}
.star-btn:hover,
.star-btn.active {
  color: #ffd700;
}
.star-btn:hover {
  transform: scale(1.15);
}

/* Scale (1-5 labeled) */
.scale-row {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  flex-wrap: wrap;
}

.scale-label {
  font-size: 0.75rem;
  color: #888;
  flex-shrink: 0;
  max-width: 110px;
  line-height: 1.3;
}

.scale-buttons {
  display: flex;
  gap: 0.4rem;
}

.scale-btn {
  width: 38px;
  height: 38px;
  border-radius: 50%;
  border: 1px solid #555;
  background: #1e1e1e;
  color: #aaa;
  font-size: 0.9rem;
  font-weight: bold;
  cursor: pointer;
  transition: background 0.15s, border-color 0.15s, color 0.15s;
}
.scale-btn:hover {
  border-color: #7777dd;
  color: #fff;
}
.scale-btn.active {
  background: #5555cc;
  border-color: #7777dd;
  color: #fff;
}

/* Textarea */
.textarea-input {
  background: #1e1e1e;
  border: 1px solid #555;
  border-radius: 6px;
  color: #eee;
  padding: 0.7rem 0.8rem;
  font-size: 0.9rem;
  resize: vertical;
  outline: none;
  font-family: inherit;
  transition: border-color 0.2s;
}
.textarea-input:focus {
  border-color: #7777dd;
}

.char-count {
  font-size: 0.75rem;
  color: #666;
  text-align: right;
}

/* Submit */
.submit-btn {
  background: #5555cc;
  color: #fff;
  border: none;
  border-radius: 8px;
  padding: 0.85rem 1.5rem;
  font-size: 1rem;
  font-weight: bold;
  cursor: pointer;
  transition: background 0.2s, opacity 0.2s;
}
.submit-btn:hover:not(:disabled) {
  background: #6666dd;
}
.submit-btn:disabled {
  opacity: 0.5;
  cursor: default;
}

.form-error {
  color: #ff8888;
  font-size: 0.9rem;
  margin: 0;
  background: rgba(255, 80, 80, 0.08);
  border: 1px solid rgba(255, 80, 80, 0.25);
  border-radius: 6px;
  padding: 0.6rem 0.8rem;
}

/* State messages */
.state-msg {
  text-align: center;
  padding: 2rem 1rem;
}
.state-icon {
  font-size: 3rem;
  margin-bottom: 1rem;
}
.state-msg h2 {
  color: #fff;
  margin: 0 0 0.5rem;
}
.state-msg p {
  color: #aaa;
  margin: 0;
}

/* Responsive */
@media (max-width: 500px) {
  .review-card {
    padding: 1.5rem 1.2rem;
  }
  .scale-row {
    flex-direction: column;
    align-items: flex-start;
  }
  .scale-label {
    max-width: none;
  }
}
</style>
