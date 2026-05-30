<script setup>
// ─── ContactTab ─────────────────────────────────────────────────────────────
// Simple "Contact" tab — a name/email/message form that POSTs to /api/contact.
// On the server side it relays the message via Resend (see functions/api/contact.js).
//
// Anti-spam: includes a honeypot field (`website`) hidden from real users via
// CSS — bots autofill it, we reject those submissions on the server.

import { ref } from 'vue';
import { useHaptics } from '../composables/useHaptics.js';

const { haptic, hapticConfirm, hapticError } = useHaptics();

// Single source of form state. `website` is the honeypot — never filled by
// real users (hidden via the .honeypot CSS class).
const form = ref({ name: '', email: '', message: '', website: '' });
// Map of field-name → error message. Keys reflect which field failed.
const errors = ref({});
const submitting = ref(false); // disables the submit button during the request
const submitted = ref(false);  // swaps the form for the success card on success
const submitError = ref('');   // top-level error (server returned non-200)

// Light client-side validation. Server validates again — this is just UX.
// Returns true if everything passes; populates `errors` either way.
function validate() {
  const e = {};
  if (!form.value.name.trim())    e.name    = 'Name is required.';
  if (!form.value.email.trim())   e.email   = 'Email is required.';
  // Loose email check — must contain @ and a dot. Server does stricter checks.
  else if (!form.value.email.includes('@') || !form.value.email.includes('.'))
                                  e.email   = 'Enter a valid email address.';
  if (!form.value.message.trim()) e.message = 'Message is required.';
  errors.value = e;
  return Object.keys(e).length === 0;
}

// Submit the form to /api/contact. Trims fields before sending so accidental
// trailing spaces don't show up in the email. Honeypot field is sent as-is
// so the server can check it.
async function send() {
  submitError.value = '';
  if (!validate()) {
    hapticError();
    return;
  }
  hapticConfirm();
  submitting.value = true;
  try {
    const res = await fetch('/api/contact', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name:    form.value.name.trim(),
        email:   form.value.email.trim(),
        message: form.value.message.trim(),
        website: form.value.website,  // honeypot
      })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Something went wrong.');
    submitted.value = true;
  } catch (err) {
    submitError.value = err.message;
    hapticError();
  } finally {
    submitting.value = false;
  }
}

// Clear all state so the user can send another message after success.
function reset() {
  form.value = { name: '', email: '', message: '', website: '' };
  errors.value = {};
  submitError.value = '';
  submitted.value = false;
}
</script>

<template>
  <div class="main-content">
    <main class="content-area full-width">
      <div class="contact-wrap">

        <!-- Contact Form -->
        <div class="contact-card">
          <h2>Get in Touch</h2>
          <p class="contact-subtitle">Questions, collabs, or just want to say hi — send me a message!</p>

          <!-- Success -->
          <div v-if="submitted" class="success-state">
            <div class="success-icon">✅</div>
            <h3>Message sent!</h3>
            <p>I'll get back to you at <strong>{{ form.email || 'your email' }}</strong> soon.</p>
            <button class="contact-btn secondary-btn" @click="haptic(); reset()">Send another message</button>
          </div>

          <!-- Form -->
          <form v-else @submit.prevent="send" class="contact-form">
            <!-- Honeypot -->
            <div class="honeypot" aria-hidden="true">
              <input type="text" v-model="form.website" tabindex="-1" autocomplete="off" />
            </div>

            <div class="field">
              <label for="contact-name">Name <span class="req">*</span></label>
              <input
                id="contact-name"
                type="text"
                v-model="form.name"
                placeholder="Your name"
                maxlength="100"
                :class="{ 'input-error': errors.name }"
              />
              <span v-if="errors.name" class="field-error">{{ errors.name }}</span>
            </div>

            <div class="field">
              <label for="contact-email">Email <span class="req">*</span></label>
              <input
                id="contact-email"
                type="email"
                v-model="form.email"
                placeholder="you@example.com"
                maxlength="254"
                :class="{ 'input-error': errors.email }"
              />
              <span v-if="errors.email" class="field-error">{{ errors.email }}</span>
            </div>

            <div class="field">
              <label for="contact-message">Message <span class="req">*</span></label>
              <textarea
                id="contact-message"
                v-model="form.message"
                rows="5"
                maxlength="2000"
                placeholder="What's on your mind?"
                :class="{ 'input-error': errors.message }"
              ></textarea>
              <span v-if="errors.message" class="field-error">{{ errors.message }}</span>
            </div>

            <div v-if="submitError" class="submit-error">⚠ {{ submitError }}</div>

            <button type="submit" class="contact-btn primary-btn" :disabled="submitting">
              {{ submitting ? 'Sending…' : 'Send Message' }}
            </button>
          </form>
        </div>

      </div>
    </main>
  </div>
</template>

<style scoped>
.contact-wrap {
  max-width: 600px;
  margin: 0 auto;
}

/* ── Contact Form Card ───────────────────────────────────── */
.contact-card {
  background: var(--bg-panel);
  border: 1px solid var(--accent-base);
  border-radius: 10px;
  padding: 2rem;
}

.contact-card h2 {
  margin: 0 0 0.4rem;
  color: #fff;
  border-bottom: none;
  padding-bottom: 0;
  text-align: center;
}

.contact-subtitle {
  color: var(--accent-light);
  font-size: 0.9rem;
  margin: 0 0 1.5rem;
}

.contact-form {
  display: flex;
  flex-direction: column;
  gap: 1.1rem;
}

.honeypot {
  position: absolute;
  left: -9999px;
  opacity: 0;
  height: 0;
  width: 0;
  overflow: hidden;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
}

.field label {
  color: rgba(255,255,255,0.85);
  font-weight: bold;
  font-size: 0.9rem;
}

.req { color: #ff8888; }

.field input,
.field textarea {
  background: var(--bg-lighter);
  border: 1px solid var(--bg-lighter);
  color: #fff;
  padding: 0.7rem;
  border-radius: 6px;
  font-family: inherit;
  font-size: 0.95rem;
  transition: border-color 0.2s;
  resize: vertical;
}

.field input:focus,
.field textarea:focus {
  outline: none;
  border-color: var(--accent-light);
}

.input-error { border-color: #ff6666 !important; }

.field-error {
  color: #ff8888;
  font-size: 0.82rem;
}

.submit-error {
  color: #ff8888;
  background: #3a1a1a;
  border: 1px solid #5a2a2a;
  border-radius: 6px;
  padding: 0.7rem 1rem;
  font-size: 0.9rem;
}

.contact-btn {
  padding: 0.8rem 1.5rem;
  border: none;
  border-radius: 6px;
  font-size: 1rem;
  font-weight: bold;
  cursor: pointer;
  transition: background 0.2s, transform 0.1s;
  align-self: flex-start;
}

.contact-btn:active { transform: scale(0.98); }

.primary-btn {
  background: var(--accent-light);
  color: #111;
}
.primary-btn:hover { background: #8888ff; }
.primary-btn:disabled { background: var(--bg-lighter); color: #888; cursor: not-allowed; }

.secondary-btn {
  background: #3a3a3a;
  color: rgba(255,255,255,0.85);
  border: 1px solid var(--bg-lighter);
}
.secondary-btn:hover { background: #4a4a4a; }

/* ── Success State ───────────────────────────────────────── */
.success-state {
  text-align: center;
  padding: 2rem 0;
}

.success-icon { font-size: 2.5rem; margin-bottom: 0.5rem; }

.success-state h3 {
  color: #aaffaa;
  margin: 0 0 0.5rem;
}

.success-state p {
  color: rgba(255,255,255,0.8);
  margin: 0 0 1.5rem;
}

.success-state strong { color: var(--accent-light); }

/* ── Responsive ──────────────────────────────────────────── */

@media (max-width: 480px) {
  .contact-card {
    padding: 1.5rem 1rem;
  }

  .contact-btn {
    align-self: stretch;
    text-align: center;
  }
}
</style>
