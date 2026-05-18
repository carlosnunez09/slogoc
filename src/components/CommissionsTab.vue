<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue';
import { useHaptics } from '../composables/useHaptics.js';

const { haptic, hapticConfirm } = useHaptics();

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

// ─── YCH Pose Modal ─────────────────────────────────────────────────────────
const ychArt = computed(() =>
  allArtData.value.filter(art =>
    Array.isArray(art.tags) && art.tags.some(t => t.toLowerCase() === 'ych')
  )
);

const ychOpen    = ref(false);
const ychIndex   = ref(0);

function openYch() {
  if (ychArt.value.length) {
    ychIndex.value = Math.floor(Math.random() * ychArt.value.length);
  }
  ychOpen.value = true;
}
function ychPrev() { ychIndex.value = (ychIndex.value - 1 + ychArt.value.length) % ychArt.value.length; }
function ychNext() { ychIndex.value = (ychIndex.value + 1) % ychArt.value.length; }

// ─── Commission Types & Pricing ─────────────────────────────────────────────
const commissionStyles = [
  { value: 'lineart',     label: 'Lineart'     },
  { value: 'flat_color',  label: 'Flat Color'  },
  { value: 'full_render', label: 'Full Render' },
];

const commissionSizes = [
  { value: 'bust',                  label: 'Bust'                     },
  { value: 'halfbody',              label: 'Halfbody'                  },
  { value: 'fullbody',              label: 'Fullbody'                  },
  { value: 'standard_ref_sheet',    label: 'Standard Reference Sheet'  },
  { value: 'custom_ref_sheet',      label: 'Custom Reference Sheet',   tbd: true },
  { value: 'multiple_characters',   label: 'Multiple Characters',      tbd: true },
];

const commissionBackgrounds = [
  { value: 'transparent', label: 'Simple Background', price: 0  },
  { value: 'flat_color',  label: 'Standard Background', price: 15 },
  { value: 'detailed',    label: 'Detailed Background', price: 30 },
];

const pricingMatrix = {
  lineart:     { bust: '$5',  halfbody: '$10', fullbody: '$15', standard_ref_sheet: '$30', custom_ref_sheet: 'Variable', multiple_characters: 'Variable' },
  flat_color:  { bust: '$10', halfbody: '$15', fullbody: '$20', standard_ref_sheet: '$45', custom_ref_sheet: 'Variable', multiple_characters: 'Variable' },
  full_render: { bust: '$15', halfbody: '$20', fullbody: '$30', standard_ref_sheet: '$70', custom_ref_sheet: 'Variable', multiple_characters: 'Variable' },
};

// ─── Commission Form State ──────────────────────────────────────────────────
const formStep = ref(1); // 1 = fill, 2 = review, 3 = success
const submitting = ref(false);
const submitError = ref('');
const commissionId = ref(null);
const tosAgreed = ref(false);
const galleryAgreed = ref(false);

const usernamePlatforms = [
  'Instagram', 'Twitter / X', 'Toyhouse', 'DeviantArt', 'Furaffinity',
  'Bluesky', 'Tumblr', 'Discord', 'Other',
];

const form = ref({
  name: '',
  name_platform: '',
  email: '',
  commission_style: '',
  commission_size: '',
  commission_background: '',
  description: '',
  website: ''  // honeypot
});

// ─── WebP Conversion ─────────────────────────────────────────────────────────
function toWebP(file) {
  return new Promise((resolve) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      canvas.getContext('2d').drawImage(img, 0, 0);
      canvas.toBlob((blob) => {
        const webpName = file.name.replace(/\.[^.]+$/, '') + '.webp';
        resolve(new File([blob], webpName, { type: 'image/webp' }));
      }, 'image/webp', 0.9);
    };
    img.src = url;
  });
}

// ─── Reference Image Upload State ───────────────────────────────────────────
const referenceImages = ref([]); // { file, preview, name }
const imageError = ref('');
const MAX_IMAGES = 10;
const MAX_SIZE_MB = 50;
const isDragging = ref(false);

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
    
    const webpFile = await toWebP(file);
    const preview = URL.createObjectURL(webpFile);
    referenceImages.value.push({ file: webpFile, preview, name: webpFile.name });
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
  if (!form.value.commission_style) errors.commission_style = 'Please select a commission type';
  if (!form.value.commission_size) errors.commission_size = 'Please select a size';
  if (!form.value.commission_background) errors.commission_background = 'Please select a background';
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
    if (form.value.name_platform) formData.append('name_platform', form.value.name_platform);
    formData.append('email', form.value.email.trim());
    formData.append('commission_type', `${selectedStyleLabel.value} - ${selectedSizeLabel.value} - ${selectedBackgroundLabel.value}`);
    formData.append('commission_style', form.value.commission_style);
    formData.append('commission_size', form.value.commission_size);
    formData.append('commission_background', form.value.commission_background);
    formData.append('estimated_price', selectedPrice.value);
    if (appliedCoupon.value) formData.append('coupon_code', appliedCoupon.value.code);
    formData.append('description', form.value.description.trim());
    formData.append('website', form.value.website); // honeypot
    formData.append('gallery_agreed', galleryAgreed.value ? 'yes' : 'no');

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
    name_platform: '',
    email: '',
    commission_style: '',
    commission_size: '',
    commission_background: '',
    description: '',
    website: ''
  };
  referenceImages.value = [];
  tosAgreed.value = false;
  galleryAgreed.value = false;
  validationErrors.value = {};
  submitError.value = '';
  commissionId.value = null;
  formStep.value = 1;
  clearCoupon();
}

// ─── Coupon State ────────────────────────────────────────────────────────────
const couponInput = ref('');
const appliedCoupon = ref(null); // { code, discount_type, discount_value, description }
const couponError = ref('');
const couponLoading = ref(false);

async function validateCoupon() {
  const code = couponInput.value.trim().toUpperCase();
  if (!code) return;
  couponLoading.value = true;
  couponError.value = '';
  appliedCoupon.value = null;
  try {
    const res = await fetch('/api/coupons/validate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code })
    });
    const data = await res.json();
    if (data.valid) {
      appliedCoupon.value = data;
      couponError.value = '';
      // Lock commission type fields if coupon requires specific style/size/background
      if (data.locked_style) form.value.commission_style = data.locked_style;
      if (data.locked_size) form.value.commission_size = data.locked_size;
      if (data.locked_background) form.value.commission_background = data.locked_background;
    } else {
      couponError.value = data.error || 'Invalid coupon code.';
    }
  } catch {
    couponError.value = 'Could not validate coupon. Please try again.';
  } finally {
    couponLoading.value = false;
  }
}

function clearCoupon() {
  // Reset any fields the coupon locked so the user starts fresh.
  if (appliedCoupon.value?.locked_style) form.value.commission_style = '';
  if (appliedCoupon.value?.locked_size) form.value.commission_size = '';
  if (appliedCoupon.value?.locked_background) form.value.commission_background = '';
  couponInput.value = '';
  appliedCoupon.value = null;
  couponError.value = '';
}

// ─── Computed Helpers ───────────────────────────────────────────────────────
const selectedStyleLabel = computed(() => {
  return commissionStyles.find(s => s.value === form.value.commission_style)?.label || '';
});

const selectedSizeLabel = computed(() => {
  return commissionSizes.find(s => s.value === form.value.commission_size)?.label || '';
});

const selectedBackgroundLabel = computed(() => {
  return commissionBackgrounds.find(b => b.value === form.value.commission_background)?.label || '';
});

const selectedPrice = computed(() => {
  if (!form.value.commission_style || !form.value.commission_size) return '$-';
  const base = pricingMatrix[form.value.commission_style]?.[form.value.commission_size];
  if (!base) return '$-';
  if (base === 'Variable') return 'Variable';
  const bg = commissionBackgrounds.find(b => b.value === form.value.commission_background);
  const bgPrice = bg ? bg.price : 0;
  const baseNum = parseInt(base.replace('$', ''));
  return `$${baseNum + bgPrice}`;
});

const discountedPrice = computed(() => {
  if (!appliedCoupon.value || selectedPrice.value === '$-' || selectedPrice.value === 'Variable') return null;
  if (appliedCoupon.value.discount_type === 'free') return '$0';
  if (appliedCoupon.value.discount_type === 'percentage') {
    const baseNum = parseInt(selectedPrice.value.replace('$', ''), 10) || 0;
    const discounted = Math.max(0, Math.round(baseNum * (1 - appliedCoupon.value.discount_value / 100)));
    return `$${discounted}`;
  }
  if (appliedCoupon.value.discount_type === 'amount') {
    const baseNum = parseInt(selectedPrice.value.replace('$', ''), 10) || 0;
    const discounted = Math.max(0, baseNum - appliedCoupon.value.discount_value);
    return `$${discounted}`;
  }
  return null;
});

const finalPrice = computed(() => discountedPrice.value || selectedPrice.value);

const sizeNotes = {
  standard_ref_sheet: {
    lines: [
      'Lineart: $30 · Flat Color: $45 · Full Render: $70',
      'Includes 2 full bodies (front & back), 1 headshot/expression, up to 3 details, color palette, name + basic info/notes, simple background.',
    ],
  },
  custom_ref_sheet: {
    lines: [
      'Price is always Variable — determined after discussing your request.',
      'You decide what goes on your sheet; it can include more or less than what the standard package offers.',
    ],
  },
  multiple_characters: {
    lines: [
      'Price is always Variable — use this when your commission involves more than one character.',
    ],
  },
};

// ─── Background Notes (Issue #89) ──────────────────────────────────────────
const backgroundNotes = {
  transparent: {
    lines: ['This includes flat colors (single or multi), gradient color, basic textured, transparent and photo backgrounds. You can still request 1 small prop with this background type.']
  },
  flat_color: {
    lines: ['This includes a background with flat colors and minimal shading and texture, basic scenes (indoor and outdoor) and up to 3 props.']
  },
  detailed: {
    lines: ['This includes a colored background with complicated texture and shading, allows multiple props and any scene type.']
  }
};

const selectedSizeNote = computed(() => sizeNotes[form.value.commission_size] || null);
const selectedBackgroundNote = computed(() => backgroundNotes[form.value.commission_background] || null);

// Issue #39 fix: do not reset commission_size when commission_style changes

function scrollToPricing() {
  document.getElementById('pricing-section')?.scrollIntoView({ behavior: 'smooth' });
}
</script>

<template>
  <div class="main-content commission-page">

    <!-- ═══ LEFT PANEL — Summary & TOS ═══ -->
    <aside class="commission-left-panel" v-if="formStep !== 3">
      <!-- Pricing Summary Card -->
      <div class="pricing-card" id="pricing-section">
        <h2 class="panel-title">Commission Prices</h2>
        <div class="pricing-table-scroll">
        <div
          class="pricing-table"
          :style="`grid-template-columns: auto repeat(${commissionStyles.length}, minmax(0, 1fr))`"
        >
          <!-- Header row -->
          <div class="pricing-corner"></div>
          <div
            v-for="style in commissionStyles"
            :key="style.value"
            class="pricing-style-header"
            :class="{ 'header-active': form.commission_style === style.value }"
          >{{ style.label }}</div>
          <!-- Size rows -->
          <template v-for="size in commissionSizes" :key="size.value">
            <div class="pricing-size-label" :class="{ 'size-active': form.commission_size === size.value }">{{ size.label }}</div>
            <!-- TBD rows: single merged cell spanning all style columns -->
            <template v-if="size.tbd">
              <div
                class="pricing-cell tbd-cell"
                :class="{ 'cell-active': form.commission_size === size.value }"
                :style="`grid-column: span ${commissionStyles.length}`"
              >Variable</div>
            </template>
            <!-- Normal rows: one cell per style -->
            <template v-else>
              <div
                v-for="style in commissionStyles"
                :key="style.value"
                class="pricing-cell"
                :class="{
                  'col-active': form.commission_style === style.value,
                  'cell-active': form.commission_style === style.value && form.commission_size === size.value
                }"
              >{{ pricingMatrix[style.value][size.value] }}</div>
            </template>
          </template>
        </div>
        </div>
        <div class="bg-pricing-note">
          Background add-ons:
          <span v-for="(bg, i) in commissionBackgrounds" :key="bg.value">{{ bg.label.split('/')[0] }} +${{ bg.price }}<span v-if="i < commissionBackgrounds.length - 1"> · </span></span>
        </div>

        <!-- Current Selection Summary -->
        <div class="selection-summary" v-if="formStep === 1 && selectedPrice !== '$-'">
          <div class="summary-label">Selected</div>
          <div class="summary-value">{{ selectedStyleLabel }} · {{ selectedSizeLabel }}{{ selectedBackgroundLabel ? ` · ${selectedBackgroundLabel}` : '' }}</div>
          <div v-if="discountedPrice" class="summary-price-original">{{ selectedPrice }}</div>
          <div class="summary-price" :class="{ 'price-discounted': discountedPrice }">{{ finalPrice }}</div>
          <div v-if="appliedCoupon" class="summary-coupon">🏷 {{ appliedCoupon.description }}</div>
        </div>
        <div class="selection-placeholder" v-else-if="formStep === 1">
          Select a type and size to see pricing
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

      <!-- Will/Won't Draw Section -->
      <div class="will-draw-section">
        <h3 class="section-label">Will / Won't Draw</h3>
        <div class="will-draw-content">
          <div class="will-draw-group">
            <h4 class="will-draw-title">WILL DRAW</h4>
            <ul>
              <li>Furry Characters, Digitigrade and Plantigrade</li>
              <li>Animal/Feral Characters</li>
              <li>All Furry/Animal Types (This includes reptiles, amphibians, birds etc)</li>
              <li>Monster/Alien Characters</li>
              <li>Protogens</li>
              <li>OCs and Fanart</li>
              <li>Suggestive content</li>
              <li>Gore</li>
              <li>Chibis/Icons (Same Price as Bust)</li>
              <li>Multiple Characters</li>
            </ul>
          </div>
          <div class="will-draw-group">
            <h4 class="will-draw-title wont">WON'T DRAW</h4>
            <ul>
              <li>Mecha Characters (except Protogens)</li>
              <li>Explicit NSFW</li>
              <li>Hyper Realism</li>
            </ul>
          </div>
        </div>
      </div>

      <!-- TOS Section -->
      <div class="tos-section">
        <h3 class="section-label">Terms of Service</h3>
        <div class="tos-content">
          <div class="tos-group">
            <h4 class="tos-group-title">Rights</h4>
            <ul>
              <li>Commissions are fully yours after purchase for personal and commercial use (including reposting), though you must credit me where applicable.</li>
              <li>I still have permission to use your commission in posts/portfolios, unless you specifically request for me not to.</li>
              <li><strong>Putting my work into any AI engine is prohibited.</strong></li>
              <li>I maintain my right to decline a commission if I feel the request falls under subjects I do not feel good drawing.</li>
            </ul>
          </div>
          <div class="tos-group">
            <h4 class="tos-group-title">Process</h4>
            <ul>
              <li>Your commission should be finished within 2 weeks (assuming no issues occur). After 1 month you may ask for a full refund despite the progress of the commission.</li>
              <li>Please provide visual references if possible. Non-visual references may result in additional fees. Providing visual references helps me guarantee that I can better fulfill your request and avoid unnecessary mistakes in the process.</li>
              <li>I will send progress images of the sketch (and flat color if necessary) for your review to approve or make revisions before I proceed to finish the artwork. You can also ask for updates between these points at any time. All progress images will be watermarked.</li>
              <li>Once the finalized artwork is accepted, I will email you full res .png files of the work and watermarked .pngs for social media posting. No physical product will be delivered.</li>
            </ul>
          </div>
          <div class="tos-group">
            <h4 class="tos-group-title">Payment</h4>
            <ul>
              <li>Listed prices are the base price, all are in USD.</li>
              <li>Payment is via PayPal only. An invoice will be sent by me. A deposit of at least 50% the total cost must be paid before I start working. Once the sketch is approved, the remaining balance must be paid in full before I continue working and finish up your request.</li>
              <li>If for any reason you need to cancel your commission after paying a deposit, I will only refund 75% of what you've already paid; the remaining 25% is an inconvenience fee.</li>
              <li>If I need to cancel the commission for any reason, you will get a full refund and the full resolution of any artwork I have completed to that point.</li>
              <li>Once I am finished, I will send one final check for your review. Three (3) minor revisions may be requested. More than three (3) will incur an additional fee that needs paid before I continue.</li>
            </ul>
          </div>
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

        <!-- Mobile-only shortcut to pricing/TOS section (visible below the form on mobile) -->
        <div class="mobile-jump-bar">
          <button type="button" class="mobile-jump-btn" @click="scrollToPricing">↓ Jump to Pricing / TOS</button>
        </div>

        <form class="commission-form" @submit.prevent="goToReview" id="commission-request-form">
          <!-- Honeypot — hidden from humans -->
          <div class="honeypot-field" aria-hidden="true">
            <label for="website">Website</label>
            <input type="text" id="website" v-model="form.website" tabindex="-1" autocomplete="off" />
          </div>

          <!-- Coupon Code -->
          <div class="form-field coupon-field">
            <label for="comm-coupon">Coupon Code <span class="optional">(optional)</span></label>
            <div v-if="!appliedCoupon" class="coupon-input-row">
              <input
                type="text"
                id="comm-coupon"
                v-model="couponInput"
                placeholder="Enter code…"
                maxlength="32"
                :disabled="couponLoading"
                @keydown.enter.prevent="validateCoupon"
                class="coupon-input"
              />
              <button type="button" class="coupon-apply-btn" @click="validateCoupon" :disabled="couponLoading || !couponInput.trim()">
                {{ couponLoading ? '…' : 'Apply' }}
              </button>
            </div>
            <div v-else class="coupon-applied">
              <span class="coupon-tag">🏷 {{ appliedCoupon.code }} — {{ appliedCoupon.description }}</span>
              <button type="button" class="coupon-remove-btn" @click="clearCoupon">✕ Remove</button>
            </div>
            <span v-if="couponError" class="field-error">{{ couponError }}</span>
          </div>

          <div class="form-field">
            <label for="comm-name">Nickname / Username <span class="required">*</span></label>
            <input type="text" id="comm-name" v-model="form.name" placeholder="Your username or nickname" maxlength="100" :class="{ 'input-error': validationErrors.name }" />
            <span v-if="validationErrors.name" class="field-error">{{ validationErrors.name }}</span>
            <select id="comm-name-platform" v-model="form.name_platform" class="platform-select">
              <option value="" disabled>Where is this username from? (optional)</option>
              <option v-for="p in usernamePlatforms" :key="p" :value="p">{{ p }}</option>
            </select>
          </div>

          <div class="form-field">
            <label for="comm-email">Email <span class="required">*</span></label>
            <input type="email" id="comm-email" v-model="form.email" placeholder="you@example.com" maxlength="254" :class="{ 'input-error': validationErrors.email }" />
            <span v-if="validationErrors.email" class="field-error">{{ validationErrors.email }}</span>
          </div>

          <div class="form-field">
            <label for="comm-style">Commission Type <span class="required">*</span>
              <span v-if="appliedCoupon?.locked_style" class="coupon-lock-badge">🏷 Locked by coupon</span>
            </label>
            <select id="comm-style" v-model="form.commission_style" :class="{ 'input-error': validationErrors.commission_style }" :disabled="!!appliedCoupon?.locked_style">
              <option value="" disabled>Select a type…</option>
              <option v-for="s in commissionStyles" :key="s.value" :value="s.value">{{ s.label }}</option>
            </select>
            <span v-if="validationErrors.commission_style" class="field-error">{{ validationErrors.commission_style }}</span>
          </div>

          <div class="form-field">
            <label for="comm-size">Size <span class="required">*</span>
              <span v-if="appliedCoupon?.locked_size" class="coupon-lock-badge">🏷 Locked by coupon</span>
            </label>
            <select id="comm-size" v-model="form.commission_size" :class="{ 'input-error': validationErrors.commission_size }" :disabled="!!appliedCoupon?.locked_size">
              <option value="" disabled>Select a size…</option>
              <option v-for="s in commissionSizes" :key="s.value" :value="s.value">{{ s.label }}</option>
            </select>
            <span v-if="validationErrors.commission_size" class="field-error">{{ validationErrors.commission_size }}</span>
            <Transition name="size-note-fade" mode="out-in">
              <div v-if="selectedSizeNote" :key="form.commission_size" class="size-note">
                <p v-for="(line, i) in selectedSizeNote.lines" :key="i">{{ line }}</p>
              </div>
            </Transition>
          </div>

          <div class="form-field">
            <label for="comm-background">Background <span class="required">*</span></label>
              <span v-if="appliedCoupon?.locked_background" class="coupon-lock-badge">🏷 Locked by coupon</span>
            <select id="comm-background" v-model="form.commission_background" :class="{ 'input-error': validationErrors.commission_background }" :disabled="!!appliedCoupon?.locked_background">
              <option value="" disabled>Select a background…</option>
              <option v-for="b in commissionBackgrounds" :key="b.value" :value="b.value">{{ b.label }} (+${{ b.price }})</option>
            </select>
            <span v-if="validationErrors.commission_background" class="field-error">{{ validationErrors.commission_background }}</span>
            <Transition name="size-note-fade" mode="out-in">
              <div v-if="selectedBackgroundNote" :key="form.commission_background" class="size-note">
                <p v-for="(line, i) in selectedBackgroundNote.lines" :key="i">{{ line }}</p>
              </div>
            </Transition>
          </div>

          <div class="form-field">
            <div class="desc-label-row">
              <label for="comm-desc">Description <span class="required">*</span></label>
              <button type="button" class="ych-hint-btn" @click="openYch">Not sure what pose you want?</button>
            </div>
            <textarea id="comm-desc" v-model="form.description" rows="5" maxlength="2000" placeholder="Describe what you'd like commissioned — characters, pose, colors, mood, etc." :class="{ 'input-error': validationErrors.description }"></textarea>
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
              <span>I agree to the <a href="/tos" target="_blank" rel="noopener">Terms of Service</a></span>
            </label>
            <span v-if="validationErrors.tos" class="field-error">{{ validationErrors.tos }}</span>
          </div>

          <!-- Gallery Agreement Checkbox -->
          <div class="form-field tos-checkbox-field">
            <label class="tos-checkbox-label">
              <input type="checkbox" v-model="galleryAgreed" id="gallery-agree" />
              <span>I agree to my commission being used in Slogoc's gallery and promotional work</span>
            </label>
          </div>

          <button type="submit" class="form-btn primary-btn" id="commission-review-btn" @click="haptic()">Review Request →</button>
        </form>
      </div>

      <!-- STEP 2: Review & Confirm -->
      <div v-else-if="formStep === 2" class="commission-review">
        <h2 class="panel-title">Review Your Request</h2>

        <div class="review-card">
          <div class="review-row"><span class="review-label">Username</span><span class="review-value">{{ form.name }}{{ form.name_platform ? ` (${form.name_platform})` : '' }}</span></div>
          <div class="review-row"><span class="review-label">Email</span><span class="review-value">{{ form.email }}</span></div>
          <div class="review-row"><span class="review-label">Type</span><span class="review-value">{{ selectedStyleLabel }}</span></div>
          <div class="review-row"><span class="review-label">Size</span><span class="review-value">{{ selectedSizeLabel }}</span></div>
          <div class="review-row"><span class="review-label">Background</span><span class="review-value">{{ selectedBackgroundLabel }}</span></div>
          <div class="review-row">
            <span class="review-label">Price</span>
            <span class="review-value review-price">
              <span v-if="discountedPrice" class="review-price-original">{{ selectedPrice }}</span>
              {{ finalPrice }}
              <span v-if="appliedCoupon" class="review-coupon-tag">🏷 {{ appliedCoupon.description }}</span>
            </span>
          </div>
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

        <p class="no-close-warning">Do not close or refresh this tab while your request is being submitted</p>

        <div class="review-actions">
          <button class="form-btn secondary-btn" @click="haptic(); goBackToForm()" :disabled="submitting" id="commission-back-btn">← Go Back</button>
          <button class="form-btn primary-btn" @click="hapticConfirm(); submitCommission()" :disabled="submitting" id="commission-submit-btn">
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
            <span>{{ selectedStyleLabel }} · {{ selectedSizeLabel }} — {{ finalPrice }}</span>
          </div>
        </div>
        <button class="form-btn secondary-btn" @click="haptic(); resetForm()" id="commission-new-btn">Submit Another Request</button>
      </div>

    </main>
  </div>

  <!-- ═══ YCH Pose Modal ═══ -->
  <Teleport to="body">
    <div v-if="ychOpen" class="ych-overlay" @click.self="ychOpen = false">
      <div class="ych-modal">
        <button class="ych-close" @click="ychOpen = false" aria-label="Close">✕</button>
        <h3 class="ych-title">Pose Ideas</h3>
        <p class="ych-sub">Use one of these as inspiration or ask for the same pose!</p>

        <div v-if="!ychArt.length" class="ych-empty">No pose references available yet — check back soon!</div>

        <div v-else class="ych-img-wrap">
          <img :src="ychArt[ychIndex].url" :alt="ychArt[ychIndex].caption || 'YCH pose'" class="ych-img" />
        </div>

        <div class="ych-nav" v-if="ychArt.length > 1">
          <button class="ych-arrow" @click="ychPrev" aria-label="Previous">‹</button>
          <span class="ych-counter">{{ ychIndex + 1 }} / {{ ychArt.length }}</span>
          <button class="ych-arrow" @click="ychNext" aria-label="Next">›</button>
        </div>
      </div>
    </div>
  </Teleport>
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
  min-width: 260px;
  position: sticky;
  top: 170px;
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

.pricing-table-scroll {
  overflow: hidden;
}

.pricing-table {
  display: grid;
  border: 1px solid var(--bg-lighter);
  border-radius: 6px;
  overflow: hidden;
  width: 100%;
}

.pricing-corner {
  background: rgba(0,0,0,0.2);
  padding: 0.4rem;
}
.bg-pricing-note {
  font-size: 0.72rem;
  color: #aaa;
  margin-top: 0.4rem;
  padding: 0 0.25rem;
}

.pricing-style-header {
  text-align: center;
  font-size: 0.72rem;
  font-weight: bold;
  padding: 0.5rem 0.2rem;
  background: rgba(0,0,0,0.2);
  color: rgba(255,255,255,0.5);
  border-left: 1px solid var(--bg-lighter);
  transition: color 0.2s, background 0.2s;
  overflow-wrap: break-word;
  word-break: break-word;
  min-width: 0;
}

.pricing-style-header.header-active {
  color: var(--accent-light);
  background: rgba(170, 170, 255, 0.1);
}

.pricing-size-label {
  font-size: 0.82rem;
  padding: 0.5rem 0.6rem;
  color: rgba(255,255,255,0.6);
  border-top: 1px solid var(--bg-lighter);
  transition: color 0.2s;
  overflow-wrap: break-word;
  word-break: break-word;
  min-width: 0;
}

.pricing-size-label.size-active {
  color: #fff;
  font-weight: bold;
}

.pricing-cell {
  text-align: center;
  font-size: 0.85rem;
  padding: 0.5rem 0.2rem;
  color: rgba(255,255,255,0.4);
  border-top: 1px solid var(--bg-lighter);
  border-left: 1px solid var(--bg-lighter);
  transition: all 0.2s;
}

.pricing-cell.col-active {
  color: var(--accent-light);
  background: rgba(170, 170, 255, 0.05);
}

.pricing-cell.cell-active {
  color: #fff;
  background: rgba(170, 170, 255, 0.18);
  font-weight: bold;
}

.pricing-cell.tbd-cell {
  color: rgba(255,255,255,0.35);
  font-style: italic;
  letter-spacing: 0.05em;
}

.pricing-cell.tbd-cell.cell-active {
  color: rgba(255,255,255,0.7);
  font-style: italic;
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

.tos-group {
  margin-bottom: 1rem;
}
.tos-group:last-child { margin-bottom: 0; }

.tos-group-title {
  margin: 0 0 0.4rem;
  font-size: 0.8rem;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: var(--accent-light);
  border-bottom: 1px solid var(--bg-lighter);
  padding-bottom: 0.2rem;
}

.tos-content ul {
  padding-left: 1.2rem;
  margin: 0;
}

.tos-content li {
  margin-bottom: 0.45rem;
}

.tos-content strong {
  color: rgba(255,255,255,0.95);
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

.platform-select {
  margin-top: 0.4rem;
  font-size: 0.85rem;
  color: rgba(255,255,255,0.6);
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

.size-note {
  margin-top: 0.5rem;
  padding: 0.55rem 0.75rem;
  background: rgba(170, 170, 255, 0.07);
  border-left: 3px solid var(--accent-base);
  border-radius: 0 4px 4px 0;
}

.size-note p {
  margin: 0;
  font-size: 0.8rem;
  color: rgba(255, 255, 255, 0.6);
  line-height: 1.45;
}

.size-note p + p {
  margin-top: 0.3rem;
}

.size-note-fade-enter-active {
  transition: opacity 0.2s ease, transform 0.2s ease;
}
.size-note-fade-leave-active {
  transition: opacity 0.15s ease, transform 0.15s ease;
}
.size-note-fade-enter-from {
  opacity: 0;
  transform: translateY(-4px);
}
.size-note-fade-leave-to {
  opacity: 0;
  transform: translateY(-4px);
}
.size-note-fade-enter-to,
.size-note-fade-leave-from {
  opacity: 1;
  transform: translateY(0);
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
  width: clamp(70px, 18vw, 90px);
  height: clamp(70px, 18vw, 90px);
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
  width: clamp(70px, 18vw, 90px);
  height: clamp(70px, 18vw, 90px);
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

/* ═══ Will/Won't Draw Box ═════════════════════════════════════════════════════ */
.will-draw-section {
  background: var(--bg-panel);
  border: 1px solid var(--accent-base);
  border-radius: 10px;
  padding: 1.3rem;
  text-align: left;
}

.will-draw-content {
  color: var(--accent-light);
  font-size: 0.82rem;
  line-height: 1.65;
  max-height: 240px;
  overflow-y: auto;
  padding-right: 0.5rem;
  text-align: left;
}

.will-draw-content::-webkit-scrollbar {
  width: 4px;
}

.will-draw-content::-webkit-scrollbar-track {
  background: transparent;
}

.will-draw-content::-webkit-scrollbar-thumb {
  background: var(--bg-lighter);
  border-radius: 2px;
}

.will-draw-group {
  background: var(--bg-lighter, #2a2a3a);
  border: 1px solid var(--accent-base, #7b5ea7);
  border-radius: 8px;
  padding: 0.8rem 1rem;
  margin-bottom: 0.75rem;
}

.will-draw-group:last-child {
  margin-bottom: 0;
}

.will-draw-title {
  margin: 0 0 0.4rem;
  font-size: 0.8rem;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: var(--accent-light);
  border-bottom: 1px solid var(--bg-lighter);
  padding-bottom: 0.2rem;
}

.will-draw-title.wont {
  color: #e07070;
}

.will-draw-content ul {
  padding-left: 1.2rem;
  margin: 0;
}

.will-draw-content li {
  margin-bottom: 0.45rem;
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

/* ═══ No-close Warning ═══════════════════════════════════════════════════════ */
.no-close-warning {
  text-align: center;
  color: #ffcc66;
  font-weight: bold;
  font-size: 0.88rem;
  margin: 0 0 1rem;
  padding: 0.6rem 1rem;
  background: rgba(255, 200, 80, 0.08);
  border: 1px solid rgba(255, 200, 80, 0.35);
  border-radius: 6px;
}

.selection-placeholder {
  margin-top: 0.8rem;
  padding-top: 0.8rem;
  border-top: 1px solid var(--accent-base);
  text-align: center;
  color: #666;
  font-size: 0.8rem;
  font-style: italic;
}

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
  width: clamp(70px, 18vw, 100px);
  height: clamp(70px, 18vw, 100px);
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

/* ═══ Mobile Jump Button ═════════════════════════════════════════════════════ */
.mobile-jump-bar {
  display: none;
}

.mobile-jump-btn {
  background: transparent;
  border: 1px solid var(--accent-base);
  color: var(--accent-light);
  border-radius: 20px;
  padding: 0.35rem 1rem;
  font-size: 0.82rem;
  cursor: pointer;
  white-space: nowrap;
  transition: background 0.15s, border-color 0.15s;
}

.mobile-jump-btn:hover {
  background: rgba(140, 99, 197, 0.2);
  border-color: var(--accent-light);
}

/* ═══ Responsive ═════════════════════════════════════════════════════════════ */
@media (max-width: 900px) {
  .commission-page {
    flex-direction: column !important;
  }

  .commission-left-panel {
    max-width: 100%;
    min-width: 0;
    position: static;
    order: 2;
  }

  .commission-right-panel {
    order: 1;
    width: 100%;
  }

  .mobile-jump-bar {
    display: flex;
    justify-content: flex-end;
    margin-bottom: 0.75rem;
  }
}

@media (max-width: 480px) {
  .review-actions {
    flex-direction: column;
  }

  .form-btn {
    width: 100%;
    text-align: center;
  }

  .primary-btn {
    align-self: stretch;
  }
}

/* ═══ Description label row ══════════════════════════════════════════════════ */
.desc-label-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  flex-wrap: wrap;
}

.ych-hint-btn {
  background: transparent;
  border: 1px solid var(--accent-base);
  color: var(--accent-light);
  border-radius: 20px;
  padding: 0.25rem 0.75rem;
  font-size: 0.78rem;
  cursor: pointer;
  white-space: nowrap;
  transition: background 0.15s, border-color 0.15s;
}
.ych-hint-btn:hover {
  background: rgba(140, 99, 197, 0.2);
  border-color: var(--accent-light);
}

/* ═══ YCH Modal ══════════════════════════════════════════════════════════════ */
.ych-overlay {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.75);
  z-index: 1000;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1rem;
}

.ych-modal {
  background: var(--bg-panel);
  border: 1px solid var(--accent-base);
  border-radius: 14px;
  padding: 1.5rem;
  max-width: 520px;
  width: 100%;
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.75rem;
}

.ych-close {
  position: absolute;
  top: 0.75rem;
  right: 0.75rem;
  background: transparent;
  border: none;
  color: rgba(255,255,255,0.5);
  font-size: 1.1rem;
  cursor: pointer;
  line-height: 1;
  padding: 0.2rem 0.4rem;
}
.ych-close:hover { color: #fff; }

.ych-title {
  margin: 0;
  color: #fff;
  font-size: 1.1rem;
}

.ych-sub {
  margin: 0;
  font-size: 0.82rem;
  color: rgba(255,255,255,0.45);
  text-align: center;
}

.ych-empty {
  color: rgba(255,255,255,0.4);
  font-size: 0.9rem;
  text-align: center;
  padding: 2rem 1rem;
}

.ych-img-wrap {
  width: 100%;
  max-height: 420px;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  border-radius: 8px;
  background: #111;
}

.ych-img {
  max-width: 100%;
  max-height: 420px;
  object-fit: contain;
  display: block;
}

.ych-nav {
  display: flex;
  align-items: center;
  gap: 1rem;
}

.ych-arrow {
  background: var(--bg-lighter);
  border: 1px solid var(--accent-base);
  color: #fff;
  border-radius: 50%;
  width: 36px;
  height: 36px;
  font-size: 1.3rem;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  line-height: 1;
  transition: background 0.15s;
}
.ych-arrow:hover { background: var(--accent-base); }

.ych-counter {
  font-size: 0.85rem;
  color: rgba(255,255,255,0.5);
  min-width: 40px;
  text-align: center;
}

/* ═══ Coupon Field ═══════════════════════════════════════════════════════════ */
.coupon-lock-badge {
  font-size: 0.72rem;
  color: #a98eff;
  font-weight: normal;
  margin-left: 0.4rem;
}

.coupon-field label { margin-bottom: 0.35rem; }

.coupon-input-row {
  display: flex;
  gap: 0.5rem;
}

.coupon-input {
  flex: 1;
  background: var(--bg-lighter);
  border: 1px solid var(--bg-lighter);
  color: #fff;
  padding: 0.7rem;
  border-radius: 6px;
  font-family: inherit;
  font-size: 0.95rem;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  transition: border-color 0.2s;
}
.coupon-input:focus {
  outline: none;
  border-color: var(--accent-light);
}

.coupon-apply-btn {
  background: var(--accent-base);
  color: #fff;
  border: none;
  border-radius: 6px;
  padding: 0 1.1rem;
  font-size: 0.9rem;
  cursor: pointer;
  font-weight: bold;
  transition: background 0.15s;
  white-space: nowrap;
}
.coupon-apply-btn:hover:not(:disabled) { background: #7a6aaa; }
.coupon-apply-btn:disabled { opacity: 0.5; cursor: not-allowed; }

.coupon-applied {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  background: rgba(93, 221, 93, 0.08);
  border: 1px solid rgba(93, 221, 93, 0.35);
  border-radius: 6px;
  padding: 0.6rem 0.9rem;
}

.coupon-tag {
  color: #5ddd5d;
  font-size: 0.9rem;
  font-weight: bold;
  flex: 1;
}

.coupon-remove-btn {
  background: transparent;
  border: none;
  color: rgba(255,255,255,0.4);
  cursor: pointer;
  font-size: 0.8rem;
  padding: 0;
  transition: color 0.15s;
}
.coupon-remove-btn:hover { color: #ff8888; }

/* Pricing summary coupon display */
.summary-price-original {
  color: #666;
  text-decoration: line-through;
  font-size: 1rem;
  margin-top: 0.2rem;
}
.summary-price.price-discounted {
  color: #5ddd5d;
}
.summary-coupon {
  color: #aaffaa;
  font-size: 0.78rem;
  margin-top: 0.15rem;
}

/* Review step coupon display */
.review-price-original {
  color: #666;
  text-decoration: line-through;
  margin-right: 0.4rem;
  font-size: 0.9em;
}
.review-coupon-tag {
  display: inline-block;
  margin-left: 0.4rem;
  color: #5ddd5d;
  font-size: 0.82rem;
  font-weight: normal;
}
</style>
