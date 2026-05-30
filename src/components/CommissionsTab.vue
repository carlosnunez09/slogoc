<script setup>
// ─── CommissionsTab ─────────────────────────────────────────────────────────
// The commission-request page — the main money-making tab.
// Two-column layout on desktop:
//   LEFT  — pricing table, example art, will/won't list, TOS snippet
//   RIGHT — the multi-step request form (input → review → success)
//
// On mobile the left panel collapses into three accordions below the form.
//
// Form is a 3-step state machine controlled by `formStep` (1 = fill, 2 =
// review, 3 = success). Reference images are auto-converted to WebP in the
// browser before being attached to the FormData submission.
//
// /// SUGGESTION: /api/art is also fetched by HomeTab and GalleryTab. A
// /// shared useArtData() composable would dedupe all three requests.

import { ref, computed, onMounted, onUnmounted } from 'vue';
import { useHaptics } from '../composables/useHaptics.js';

const { haptic, hapticConfirm } = useHaptics();

// Emitted when the user clicks an "example" thumbnail. Parent opens the lightbox.
const emit = defineEmits(['openModal']);

// ─── Gallery State ──────────────────────────────────────────────────────────
// We fetch the full /api/art so we can filter to "commissions"-tagged items
// (for the Examples grid) and "ych"-tagged items (for the pose-ideas modal).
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

  // Measure the sticky nav bar so the mobile price pill can sit just below it.
  // ResizeObserver re-fires whenever the bar wraps to a new height on resize.
  const nav = document.querySelector('.nav-bar');
  if (nav) {
    navHeight.value = nav.offsetHeight;
    navRo = new ResizeObserver(() => { navHeight.value = nav.offsetHeight; });
    navRo.observe(nav);
  }
});

// First 6 artworks tagged "commissions" — shown in the Examples grid on the
// left panel. Case-insensitive match so legacy "Commissions" tags still work.
const commissionsArt = computed(() => {
  return [...allArtData.value]
    .filter(art => {
      if (art.tags && Array.isArray(art.tags)) {
        return art.tags.some(tag => tag.toLowerCase() === 'commissions');
      }
      return false;
    })
    .slice(0, 6);
});

// ─── YCH Pose Modal ─────────────────────────────────────────────────────────
// "YCH" = Your Character Here — reusable pose templates the client can pick.
// Triggered by the "Not sure what pose you want?" link next to the description.
const ychArt = computed(() =>
  allArtData.value.filter(art =>
    Array.isArray(art.tags) && art.tags.some(t => t.toLowerCase() === 'ych')
  )
);

const ychOpen    = ref(false);
const ychIndex   = ref(0);

// Open the modal at a random pose to surface variety rather than the same
// first item every time.
function openYch() {
  if (ychArt.value.length) {
    ychIndex.value = Math.floor(Math.random() * ychArt.value.length);
  }
  ychOpen.value = true;
}
// Carousel navigation — wraps around at both ends.
function ychPrev() { ychIndex.value = (ychIndex.value - 1 + ychArt.value.length) % ychArt.value.length; }
function ychNext() { ychIndex.value = (ychIndex.value + 1) % ychArt.value.length; }

// ─── Commission Types & Pricing ─────────────────────────────────────────────
// These three constants drive every dropdown, the pricing table cells, and
// the live price computation. Add/remove an entry here and the UI follows.
// `startingAt` is the cheapest size's price for the dropdown label.
const commissionStyles = [
  { value: 'lineart',     label: 'Lineart',     startingAt: '$5'  },
  { value: 'flat_color',  label: 'Flat Color',  startingAt: '$10' },
  { value: 'full_render', label: 'Full Render', startingAt: '$15' },
];

// `tbd: true` means the price is variable — these sizes show "Variable" in
// the table and don't get a numeric price added to the running total.
const commissionSizes = [
  { value: 'bust',                  label: 'Bust'                    },
  { value: 'halfbody',              label: 'Halfbody'                },
  { value: 'fullbody',              label: 'Fullbody'                },
  { value: 'standard_ref_sheet',    label: 'Standard Ref Sheet'      },
  { value: 'custom_ref_sheet',      label: 'Custom Ref Sheet',  tbd: true },
  { value: 'multiple_characters',   label: 'Multiple Characters', tbd: true },
];

// Background pricing is a flat add-on on top of the (style × size) price.
const commissionBackgrounds = [
  { value: 'transparent', label: 'Simple Background',   price: 0  },
  { value: 'flat_color',  label: 'Standard Background', price: 15 },
  { value: 'detailed',    label: 'Detailed Background', price: 30 },
];

// (style × size) → base price. Background is added separately (see selectedPrice).
// 'Variable' rows skip the math entirely — they're priced after a conversation.
/// SUGGESTION: prices are stored as strings ('$5') which forces parseInt()
/// + replace() every time we do discount math. Store as numbers
/// ({ bust: 5, halfbody: 10, ... }) and format only at display time —
/// cuts a tiny but per-render-recurring cost.
const pricingMatrix = {
  lineart:     { bust: '$5',  halfbody: '$10', fullbody: '$15', standard_ref_sheet: '$30', custom_ref_sheet: 'Variable', multiple_characters: 'Variable' },
  flat_color:  { bust: '$10', halfbody: '$15', fullbody: '$20', standard_ref_sheet: '$45', custom_ref_sheet: 'Variable', multiple_characters: 'Variable' },
  full_render: { bust: '$15', halfbody: '$20', fullbody: '$30', standard_ref_sheet: '$70', custom_ref_sheet: 'Variable', multiple_characters: 'Variable' },
};

// ─── Size option label — shows exact price when a style is selected, range otherwise
// Examples:
//   No style picked → "Bust ($5–$15)"
//   Lineart picked  → "Bust ($5)"
//   Variable size   → "Custom Ref Sheet (Variable)"
function sizeOptionLabel(size) {
  if (size.tbd) return `${size.label} (Variable)`;
  const style = form.value.commission_style;
  if (style) {
    return `${size.label} (${pricingMatrix[style][size.value]})`;
  }
  // No style yet — show a range across all three styles for this size.
  const prices = commissionStyles.map(s => parseInt(pricingMatrix[s.value][size.value].replace('$', '')));
  const min = Math.min(...prices), max = Math.max(...prices);
  return min === max ? `${size.label} ($${min})` : `${size.label} ($${min}–$${max})`;
}

// ─── Mobile Accordion State ─────────────────────────────────────────────────
// On mobile the desktop left-panel content is collapsed into three accordions
// below the form. Each ref tracks open/closed state for one of them.
const pricingOpen  = ref(false);
const willDrawOpen = ref(false);
const tosOpen      = ref(false);

// ─── Commission Form State ──────────────────────────────────────────────────
// 3-step state machine: 1 = filling form, 2 = review summary, 3 = success card.
const formStep = ref(1);
const submitting = ref(false);     // disables submit button during the POST
const submitError = ref('');       // top-level error displayed on the review screen
const commissionId = ref(null);    // server-assigned ID, shown on the success card
const tosAgreed = ref(false);      // required — submit is blocked if false
const galleryAgreed = ref(false);  // optional — sent as 'yes'/'no' to the server

// Dropdown for "where is this username from?" — purely informational, helps
// the artist contact the client on the right platform if email bounces.
const usernamePlatforms = [
  'Instagram', 'Twitter / X', 'Toyhouse', 'DeviantArt', 'Furaffinity',
  'Bluesky', 'Tumblr', 'Discord', 'Other',
];

// Single source of form state. `website` is the honeypot — see submitCommission.
const form = ref({
  name: '',
  name_platform: '',
  email: '',
  commission_style: '',
  commission_size: '',
  commission_background: '',
  description: '',
  website: ''
});

// ─── WebP Conversion ─────────────────────────────────────────────────────────
// Convert a user-picked image File → WebP File in the browser before upload.
// Saves bandwidth + storage cost: a typical 5MB JPEG becomes ~800KB as WebP
// at quality 0.9, and the visual difference is negligible.
//
// Returns a Promise that resolves with the new File. No quality fallback —
// every browser that supports canvas.toBlob('image/webp') is in our target
// matrix (98%+ globally as of 2026).
function toWebP(file) {
  return new Promise((resolve) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      // Free the source object URL as soon as the image is decoded.
      URL.revokeObjectURL(url);
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      canvas.getContext('2d').drawImage(img, 0, 0);
      canvas.toBlob((blob) => {
        // Strip the original extension and append .webp.
        const webpName = file.name.replace(/\.[^.]+$/, '') + '.webp';
        resolve(new File([blob], webpName, { type: 'image/webp' }));
      }, 'image/webp', 0.9);
    };
    img.src = url;
  });
}

// ─── Reference Image Upload State ───────────────────────────────────────────
// Each entry is { file, preview, name } where `preview` is a blob: URL kept
// alive until the component unmounts or the image is removed.
const referenceImages = ref([]);
const imageError = ref('');
const MAX_IMAGES = 10;     // server also enforces this — see commissions.js
const MAX_SIZE_MB = 50;    // per-image cap; UI prevents oversize before upload
const isDragging = ref(false); // toggles the dropzone hover style during drag-over

// File picker handler. Resetting `e.target.value` after reading lets the
// user pick the same file twice in a row (browsers ignore identical selections).
function handleImageSelect(e) {
  const files = Array.from(e.target.files || []);
  addImages(files);
  e.target.value = '';
}

// Drag-and-drop handler. Drops outside of an input still bubble up here.
// We filter to image MIME types so dragging a PDF doesn't get weirdly accepted.
function handleDrop(e) {
  e.preventDefault();
  isDragging.value = false;
  const files = Array.from(e.dataTransfer.files).filter(f => f.type.startsWith('image/'));
  addImages(files);
}

// Required to make the dropzone a valid drop target. Default behavior is "no drop".
function handleDragOver(e) {
  e.preventDefault();
  isDragging.value = true;
}

function handleDragLeave() {
  isDragging.value = false;
}

// Validate + convert + store each file. Iterates in order so the first error
// gets surfaced; uses `break` for "too many" (one error, stop), `continue`
// for per-file rejections (skip bad ones, keep good ones).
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
    // Convert to WebP and create a blob URL for preview rendering.
    const webpFile = await toWebP(file);
    const preview = URL.createObjectURL(webpFile);
    referenceImages.value.push({ file: webpFile, preview, name: webpFile.name });
  }
}

// Remove a reference image. Revokes the blob URL so the browser can free
// the underlying ArrayBuffer.
function removeImage(index) {
  URL.revokeObjectURL(referenceImages.value[index].preview);
  referenceImages.value.splice(index, 1);
  imageError.value = '';
}

onUnmounted(() => {
  // Always revoke remaining blob URLs to avoid leaking memory.
  referenceImages.value.forEach(img => URL.revokeObjectURL(img.preview));
  // Disconnect the nav-height observer set up in onMounted.
  if (navRo) navRo.disconnect();
});

// ─── Validation ─────────────────────────────────────────────────────────────
// Map of field-name → error message. Empty means "no errors anywhere".
// Renders inline below each field via the `validationErrors.foo` lookups.
const validationErrors = ref({});

// Client-side validation gate before moving to the review step.
// Server re-validates everything on submit — this is purely UX.
function validateForm() {
  const errors = {};
  if (!form.value.name.trim()) errors.name = 'Name is required';
  if (!form.value.email.trim()) errors.email = 'Email is required';
  // Loose email check — must contain @ and a dot.
  else if (!form.value.email.includes('@') || !form.value.email.includes('.')) errors.email = 'Please enter a valid email';
  if (!form.value.commission_style) errors.commission_style = 'Please select a commission type';
  if (!form.value.commission_size) errors.commission_size = 'Please select a size';
  if (!form.value.commission_background) errors.commission_background = 'Please select a background';
  if (!form.value.description.trim()) errors.description = 'Please describe what you want';
  if (!tosAgreed.value) errors.tos = 'You must agree to the Terms of Service';
  validationErrors.value = errors;
  return Object.keys(errors).length === 0;
}

// Step 1 → Step 2. Scrolls back to the top of the form so the user sees the
// review summary without having to scroll up after submitting a long description.
function goToReview() {
  if (validateForm()) {
    formStep.value = 2;
    const el = document.querySelector('.commission-page');
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  }
}

// Step 2 → Step 1. Keeps all the user's input in place.
function goBackToForm() {
  formStep.value = 1;
}

// ─── Submit ─────────────────────────────────────────────────────────────────
// POST the full request (text fields + reference images) as multipart/form-data.
// Server returns { id: N } on success — we jump straight to the success card.
//
// `commission_type` is a human-readable concat ("Lineart - Bust - Simple
// Background") used in emails. The structured pieces (style/size/background)
// are sent separately for filtering + analytics on the backend.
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
    // Honeypot — real users never fill this; bots do.
    formData.append('website', form.value.website);
    formData.append('gallery_agreed', galleryAgreed.value ? 'yes' : 'no');
    // Reference images attached with indexed keys so the server can match
    // them in order. Server expects ref_image_0..ref_image_9.
    referenceImages.value.forEach((img, i) => {
      formData.append(`ref_image_${i}`, img.file);
    });
    const res = await fetch('/api/commissions', { method: 'POST', body: formData });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Something went wrong. Please try again.');
    commissionId.value = data.id;
    formStep.value = 3;
  } catch (e) {
    submitError.value = e.message;
  } finally {
    submitting.value = false;
  }
}

// "Submit Another Request" button on the success card. Wipes every piece
// of form state so the next submission starts fresh. Also revokes blob URLs
// for the reference image previews so the browser can free their memory.
function resetForm() {
  referenceImages.value.forEach(img => URL.revokeObjectURL(img.preview));
  form.value = { name: '', name_platform: '', email: '', commission_style: '', commission_size: '', commission_background: '', description: '', website: '' };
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
// Coupons are validated server-side; on success the server returns metadata
// including any `locked_*` constraints — those force the form's style/size/
// background to specific values (e.g. a "free bust" coupon locks size=bust).
const couponInput = ref('');      // raw input as the user types
const appliedCoupon = ref(null);  // server response if validation succeeded
const couponError = ref('');      // inline error if validation failed
const couponLoading = ref(false); // disables the Apply button mid-request

// POST the code to /api/coupons/validate. If accepted, lock any constrained
// fields and flip the form into the "coupon applied" UI state.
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
      // Lock the form to the coupon's constraints. The selects become
      // disabled in the template once appliedCoupon.locked_* is set.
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

// Remove a previously applied coupon. Clears the locked fields so the user
// can pick different style/size/background, then resets coupon state.
function clearCoupon() {
  if (appliedCoupon.value?.locked_style) form.value.commission_style = '';
  if (appliedCoupon.value?.locked_size) form.value.commission_size = '';
  if (appliedCoupon.value?.locked_background) form.value.commission_background = '';
  couponInput.value = '';
  appliedCoupon.value = null;
  couponError.value = '';
}

// ─── Computed Helpers ───────────────────────────────────────────────────────
// Human-readable labels for the currently-selected dropdown values.
// Used in the review screen and the success card.
const selectedStyleLabel = computed(() => commissionStyles.find(s => s.value === form.value.commission_style)?.label || '');
const selectedSizeLabel = computed(() => commissionSizes.find(s => s.value === form.value.commission_size)?.label || '');
const selectedBackgroundLabel = computed(() => commissionBackgrounds.find(b => b.value === form.value.commission_background)?.label || '');

// Base price (style × size) + background add-on. Updates live as the user
// changes any dropdown. Returns '$-' when style/size are incomplete and
// 'Variable' for the TBD sizes (custom ref sheet, multiple characters).
const selectedPrice = computed(() => {
  if (!form.value.commission_style || !form.value.commission_size) return '$-';
  const base = pricingMatrix[form.value.commission_style]?.[form.value.commission_size];
  if (!base) return '$-';
  if (base === 'Variable') return 'Variable';
  const bg = commissionBackgrounds.find(b => b.value === form.value.commission_background);
  const bgPrice = bg ? bg.price : 0;
  /// SUGGESTION: parseInt(base.replace('$', '')) here parses the string form
  /// of the price every recompute. Storing pricingMatrix as numbers would
  /// remove this entirely. Also see discountedPrice below.
  return `$${parseInt(base.replace('$', '')) + bgPrice}`;
});

// Apply the active coupon to `selectedPrice`. Returns null when no coupon
// is applied, the price is '$-', or the price is 'Variable' (no math to do).
// Discount types:
//   free       → final price is $0
//   percentage → discount_value is a percent off (e.g. 50 = half off)
//   amount     → discount_value is a flat dollar amount off
// In all cases we clamp at $0 so a too-big discount doesn't show negative.
const discountedPrice = computed(() => {
  if (!appliedCoupon.value || selectedPrice.value === '$-' || selectedPrice.value === 'Variable') return null;
  if (appliedCoupon.value.discount_type === 'free') return '$0';
  if (appliedCoupon.value.discount_type === 'percentage') {
    const baseNum = parseInt(selectedPrice.value.replace('$', ''), 10) || 0;
    return `$${Math.max(0, Math.round(baseNum * (1 - appliedCoupon.value.discount_value / 100)))}`;
  }
  if (appliedCoupon.value.discount_type === 'amount') {
    const baseNum = parseInt(selectedPrice.value.replace('$', ''), 10) || 0;
    return `$${Math.max(0, baseNum - appliedCoupon.value.discount_value)}`;
  }
  return null;
});

// Final amount the user is quoted. Falls back to the undiscounted price
// when no coupon is applied or the price is Variable/incomplete.
const finalPrice = computed(() => discountedPrice.value || selectedPrice.value);

// Helper notes shown beneath the Size dropdown when certain options are
// picked. Only some sizes have a note (ref sheets, multi-char) — the rest
// are self-explanatory and don't trigger the inline panel.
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
    lines: ['Price is always Variable — use this when your commission involves more than one character.'],
  },
};

// Notes shown beneath the Background dropdown for each option.
const backgroundNotes = {
  transparent: { lines: ['This includes flat colors (single or multi), gradient color, basic textured, transparent and photo backgrounds. You can still request 1 small prop with this background type.'] },
  flat_color:  { lines: ['This includes a background with flat colors and minimal shading and texture, basic scenes (indoor and outdoor) and up to 3 props.'] },
  detailed:    { lines: ['This includes a colored background with complicated texture and shading, allows multiple props and any scene type.'] },
};

// Currently-active note for the selected size/background (or null = no note).
const selectedSizeNote = computed(() => sizeNotes[form.value.commission_size] || null);
const selectedBackgroundNote = computed(() => backgroundNotes[form.value.commission_background] || null);

// ─── Nav height tracking (for sticky price pill) ─────────────────────────────
// On mobile the sticky price pill needs to sit right below the AppHeader nav.
// We measure the nav bar at mount + watch for resizes, then use the height
// as a CSS `top:` offset for the pill (see template `:style` binding).
const navHeight = ref(60);
let navRo = null; // ResizeObserver disposed in onUnmounted
</script>

<template>
  <div class="main-content commission-page">

    <!-- ═══ LEFT PANEL — desktop only ═══ -->
    <!--
      /// SUGGESTION: the Pricing Table, Will/Won't Draw lists, and Terms of
      /// Service content below are re-rendered inside the "Mobile Info Accordions"
      /// section further down (≈ line 720+ in the original file). Same literal
      /// content in two places. Extract <PricingTable>, <WillDrawList>,
      /// and <TosList> components (or just shared <template> partials) and
      /// render each twice. Currently a TOS change must be edited 3 times
      /// (here, the mobile accordion, AND src/components/TosPage.vue).
    -->
    <aside class="commission-left-panel" v-if="formStep !== 3">
      <div class="pricing-card" id="pricing-section">
        <h2 class="panel-title">Commission Prices</h2>
        <div class="pricing-table-scroll">
          <div class="pricing-table" :style="`grid-template-columns: auto repeat(${commissionStyles.length}, minmax(0, 1fr))`">
            <div class="pricing-corner"></div>
            <div v-for="style in commissionStyles" :key="style.value" class="pricing-style-header" :class="{ 'header-active': form.commission_style === style.value }">{{ style.label }}</div>
            <template v-for="size in commissionSizes" :key="size.value">
              <div class="pricing-size-label" :class="{ 'size-active': form.commission_size === size.value }">{{ size.label }}</div>
              <template v-if="size.tbd">
                <div class="pricing-cell tbd-cell" :class="{ 'cell-active': form.commission_size === size.value }" :style="`grid-column: span ${commissionStyles.length}`">Variable</div>
              </template>
              <template v-else>
                <div v-for="style in commissionStyles" :key="style.value" class="pricing-cell" :class="{ 'col-active': form.commission_style === style.value, 'cell-active': form.commission_style === style.value && form.commission_size === size.value }">{{ pricingMatrix[style.value][size.value] }}</div>
              </template>
            </template>
          </div>
        </div>
        <div class="bg-pricing-note">
          Background add-ons:
          <span v-for="(bg, i) in commissionBackgrounds" :key="bg.value">{{ bg.label.split(' ')[0] }} +${{ bg.price }}<span v-if="i < commissionBackgrounds.length - 1"> · </span></span>
        </div>
        <div class="selection-summary" v-if="formStep === 1 && selectedPrice !== '$-'">
          <div class="summary-label">Selected</div>
          <div class="summary-value">{{ selectedStyleLabel }} · {{ selectedSizeLabel }}{{ selectedBackgroundLabel ? ` · ${selectedBackgroundLabel}` : '' }}</div>
          <div v-if="discountedPrice" class="summary-price-original">{{ selectedPrice }}</div>
          <div class="summary-price" :class="{ 'price-discounted': discountedPrice }">{{ finalPrice }}</div>
          <div v-if="appliedCoupon" class="summary-coupon">🏷 {{ appliedCoupon.description }}</div>
        </div>
        <div class="selection-placeholder" v-else-if="formStep === 1">Select a type and size to see pricing</div>
      </div>

      <div class="examples-section" v-if="commissionsArt.length > 0">
        <h3 class="section-label">Examples</h3>
        <div class="examples-grid">
          <div v-for="art in commissionsArt" :key="art.id" class="example-thumb" @click="emit('openModal', art)">
            <video
              v-if="art.media_type === 'video'"
              :src="art.url"
              :poster="art.thumbnail_url || undefined"
              autoplay loop muted playsinline
            />
            <img
              v-else
              :src="art.media_type === 'gif' ? art.url : (art.thumbnail_url || art.url)"
              :alt="art.caption"
              loading="lazy"
            />
          </div>
        </div>
      </div>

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

      <!-- STEP 1 -->
      <div v-if="formStep === 1" class="form-container">
        <!-- Mobile sticky price bar -->
        <div class="mobile-price-pill" :style="{ top: navHeight + 'px' }">
          <span class="price-pill-label">Est. Price</span>
          <div class="price-pill-right">
            <span v-if="discountedPrice" class="price-pill-original">{{ selectedPrice }}</span>
            <span class="price-pill-value" :class="{ 'price-pill-discounted': discountedPrice }">{{ finalPrice }}</span>
            <span v-if="appliedCoupon" class="price-pill-coupon">🏷 {{ appliedCoupon.description }}</span>
          </div>
        </div>

        <div class="form-header">
          <h2 class="panel-title">Submit Request</h2>
          <p class="form-subtitle">Fill out the form below and I'll get back to you via email!</p>
        </div>

        <form class="commission-form" @submit.prevent="goToReview" id="commission-request-form">
          <!--
            Honeypot field — hidden off-screen via the .honeypot-field CSS.
            Bots autofill anything labelled "Website"; real users never see it.
            The submit handler rejects requests where this field is populated.
            (tabindex="-1" and autocomplete="off" further hide it from human users.)
          -->
          <div class="honeypot-field" aria-hidden="true">
            <label for="website">Website</label>
            <input type="text" id="website" v-model="form.website" tabindex="-1" autocomplete="off" />
          </div>

          <div class="form-field coupon-field">
            <label for="comm-coupon">Coupon Code <span class="optional">(optional)</span></label>
            <div v-if="!appliedCoupon" class="coupon-input-row">
              <input type="text" id="comm-coupon" v-model="couponInput" placeholder="Enter code…" maxlength="32" :disabled="couponLoading" @keydown.enter.prevent="validateCoupon" class="coupon-input" />
              <button type="button" class="coupon-apply-btn" @click="validateCoupon" :disabled="couponLoading || !couponInput.trim()">{{ couponLoading ? '…' : 'Apply' }}</button>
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

          <!-- Commission Type -->
          <div class="form-field">
            <label for="comm-style">Commission Type <span class="required">*</span>
              <span v-if="appliedCoupon?.locked_style" class="coupon-lock-badge">🏷 Locked by coupon</span>
            </label>
            <select id="comm-style" v-model="form.commission_style" :class="{ 'input-error': validationErrors.commission_style }" :disabled="!!appliedCoupon?.locked_style">
              <option value="" disabled>Select a type…</option>
              <option v-for="s in commissionStyles" :key="s.value" :value="s.value">{{ s.label }} ({{ s.startingAt }})</option>
            </select>
            <span v-if="validationErrors.commission_style" class="field-error">{{ validationErrors.commission_style }}</span>
          </div>

          <!-- Size -->
          <div class="form-field">
            <label for="comm-size">Size <span class="required">*</span>
              <span v-if="appliedCoupon?.locked_size" class="coupon-lock-badge">🏷 Locked by coupon</span>
            </label>
            <select id="comm-size" v-model="form.commission_size" :class="{ 'input-error': validationErrors.commission_size }" :disabled="!!appliedCoupon?.locked_size">
              <option value="" disabled>Select a size…</option>
              <option v-for="s in commissionSizes" :key="s.value" :value="s.value">{{ sizeOptionLabel(s) }}</option>
            </select>
            <span v-if="validationErrors.commission_size" class="field-error">{{ validationErrors.commission_size }}</span>
            <Transition name="size-note-fade" mode="out-in">
              <div v-if="selectedSizeNote" :key="form.commission_size" class="size-note">
                <p v-for="(line, i) in selectedSizeNote.lines" :key="i">{{ line }}</p>
              </div>
            </Transition>
          </div>

          <!-- Background -->
          <div class="form-field">
            <label for="comm-background">Background <span class="required">*</span>
              <span v-if="appliedCoupon?.locked_background" class="coupon-lock-badge">🏷 Locked by coupon</span>
            </label>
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

          <div class="form-field">
            <label>Reference Images <span class="optional">(optional, up to {{ MAX_IMAGES }})</span></label>
            <div class="image-dropzone" :class="{ 'dropzone-active': isDragging, 'dropzone-has-images': referenceImages.length > 0 }" @drop="handleDrop" @dragover="handleDragOver" @dragleave="handleDragLeave" @click="$refs.fileInput.click()">
              <input ref="fileInput" type="file" accept="image/*" multiple class="file-input-hidden" @change="handleImageSelect" />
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
                <div v-if="referenceImages.length < MAX_IMAGES" class="add-more-btn" @click.stop="$refs.fileInput.click()"><span>+</span></div>
              </div>
            </div>
            <span v-if="imageError" class="field-error">{{ imageError }}</span>
          </div>

          <div class="form-field tos-checkbox-field">
            <label class="tos-checkbox-label" :class="{ 'input-error-text': validationErrors.tos }">
              <input type="checkbox" v-model="tosAgreed" id="tos-agree" />
              <span>I agree to the <a href="/tos" target="_blank" rel="noopener">Terms of Service</a></span>
            </label>
            <span v-if="validationErrors.tos" class="field-error">{{ validationErrors.tos }}</span>
          </div>

          <div class="form-field tos-checkbox-field">
            <label class="tos-checkbox-label">
              <input type="checkbox" v-model="galleryAgreed" id="gallery-agree" />
              <span>I agree to my commission being used in Slogoc's gallery and promotional work</span>
            </label>
          </div>

          <button type="submit" class="form-btn primary-btn" id="commission-review-btn" @click="haptic()">Review Request →</button>
        </form>
      </div>

      <!-- STEP 2 -->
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
          <button class="form-btn primary-btn" @click="hapticConfirm(); submitCommission()" :disabled="submitting" id="commission-submit-btn">{{ submitting ? 'Submitting...' : 'Submit Request' }}</button>
        </div>
      </div>

      <!-- STEP 3 -->
      <div v-else-if="formStep === 3" class="commission-success" id="commission-success">
        <div class="success-icon">✅</div>
        <h3>Request Received!</h3>
        <p class="success-message">Your commission request has been received!<br /><strong>A confirmation receipt has been sent to your email.</strong></p>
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

    <!-- ═══ Mobile Info Accordions ═══ -->
    <!--
      Mobile-only collapsed view of the same Pricing / Will-Won't / TOS
      content rendered in the desktop left panel above. See the SUGGESTION
      block on the left panel for the duplication note.
    -->
    <div class="mobile-info-sections" v-if="formStep !== 3">

      <div class="accordion-item">
        <button class="accordion-header" type="button" @click="pricingOpen = !pricingOpen">
          <span>See all prices</span>
          <span class="accordion-icon" :class="{ open: pricingOpen }">▾</span>
        </button>
        <div v-if="pricingOpen" class="accordion-body">
          <div class="pricing-table-scroll">
            <div class="pricing-table" :style="`grid-template-columns: auto repeat(${commissionStyles.length}, minmax(0, 1fr))`">
              <div class="pricing-corner"></div>
              <div v-for="style in commissionStyles" :key="style.value" class="pricing-style-header" :class="{ 'header-active': form.commission_style === style.value }">{{ style.label }}</div>
              <template v-for="size in commissionSizes" :key="size.value">
                <div class="pricing-size-label" :class="{ 'size-active': form.commission_size === size.value }">{{ size.label }}</div>
                <template v-if="size.tbd">
                  <div class="pricing-cell tbd-cell" :class="{ 'cell-active': form.commission_size === size.value }" :style="`grid-column: span ${commissionStyles.length}`">Variable</div>
                </template>
                <template v-else>
                  <div v-for="style in commissionStyles" :key="style.value" class="pricing-cell" :class="{ 'col-active': form.commission_style === style.value, 'cell-active': form.commission_style === style.value && form.commission_size === size.value }">{{ pricingMatrix[style.value][size.value] }}</div>
                </template>
              </template>
            </div>
          </div>
          <div class="bg-pricing-note">
            Background add-ons:
            <span v-for="(bg, i) in commissionBackgrounds" :key="bg.value">{{ bg.label.split(' ')[0] }} +${{ bg.price }}<span v-if="i < commissionBackgrounds.length - 1"> · </span></span>
          </div>
        </div>
      </div>

      <div class="accordion-item">
        <button class="accordion-header" type="button" @click="willDrawOpen = !willDrawOpen">
          <span>Will / Won't Draw</span>
          <span class="accordion-icon" :class="{ open: willDrawOpen }">▾</span>
        </button>
        <div v-if="willDrawOpen" class="accordion-body">
          <div class="will-draw-group">
            <h4 class="will-draw-title">WILL DRAW</h4>
            <ul>
              <li>Furry Characters, Digitigrade and Plantigrade</li>
              <li>Animal/Feral Characters</li>
              <li>All Furry/Animal Types (reptiles, amphibians, birds etc)</li>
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

      <div class="accordion-item">
        <button class="accordion-header" type="button" @click="tosOpen = !tosOpen">
          <span>Terms of Service</span>
          <span class="accordion-icon" :class="{ open: tosOpen }">▾</span>
        </button>
        <div v-if="tosOpen" class="accordion-body">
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
              <li>Please provide visual references if possible. Non-visual references may result in additional fees.</li>
              <li>I will send progress images of the sketch (and flat color if necessary) for your review. All progress images will be watermarked.</li>
              <li>Once finalized, I will email you full res .png files and watermarked .pngs for social media. No physical product will be delivered.</li>
            </ul>
          </div>
          <div class="tos-group">
            <h4 class="tos-group-title">Payment</h4>
            <ul>
              <li>Listed prices are the base price, all in USD.</li>
              <li>Payment is via PayPal only. A deposit of at least 50% must be paid before I start. Remaining balance due once sketch is approved.</li>
              <li>Cancellation after deposit: 75% refund; 25% inconvenience fee.</li>
              <li>If I cancel: full refund plus any completed artwork at full resolution.</li>
              <li>Three (3) minor revisions included. Additional revisions incur a fee.</li>
            </ul>
          </div>
        </div>
      </div>

    </div>
  </div>

  <!-- ═══ YCH Modal ═══ -->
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
/* ═══ Layout ═════════════════════════════════════════════════════════════════ */
.commission-page { display: flex !important; gap: 2.5rem; align-items: flex-start; }

.commission-left-panel {
  flex: 1; max-width: 380px; min-width: 260px;
  position: sticky; top: 170px;
  display: flex; flex-direction: column; gap: 1.5rem;
}

.commission-right-panel { flex: 1.5; min-width: 0; }
.commission-right-panel.full-width-success { flex: 1; width: 100%; max-width: 100%; }

.panel-title { margin: 0 0 1rem; color: #fff; font-size: 1.3rem; border-bottom: 2px solid var(--bg-lighter); padding-bottom: 0.5rem; }

/* ═══ Pricing Card ═══════════════════════════════════════════════════════════ */
.pricing-card { background: var(--bg-panel); border: 1px solid var(--accent-base); border-radius: 10px; padding: 1.3rem; }
.pricing-table-scroll { overflow: hidden; }
.pricing-table { display: grid; border: 1px solid var(--bg-lighter); border-radius: 6px; overflow: hidden; width: 100%; }
.pricing-corner { background: rgba(0,0,0,0.2); padding: 0.4rem; }
.bg-pricing-note { font-size: 0.72rem; color: #aaa; margin-top: 0.4rem; padding: 0 0.25rem; }

.pricing-style-header {
  text-align: center; font-size: 0.72rem; font-weight: bold; padding: 0.5rem 0.2rem;
  background: rgba(0,0,0,0.2); color: rgba(255,255,255,0.5);
  border-left: 1px solid var(--bg-lighter); transition: color 0.2s, background 0.2s;
  overflow-wrap: break-word; word-break: break-word; min-width: 0;
}
.pricing-style-header.header-active { color: var(--accent-light); background: rgba(170,170,255,0.1); }

.pricing-size-label {
  font-size: 0.82rem; padding: 0.5rem 0.6rem; color: rgba(255,255,255,0.6);
  border-top: 1px solid var(--bg-lighter); transition: color 0.2s;
  overflow-wrap: break-word; word-break: break-word; min-width: 0;
}
.pricing-size-label.size-active { color: #fff; font-weight: bold; }

.pricing-cell {
  text-align: center; font-size: 0.85rem; padding: 0.5rem 0.2rem;
  color: rgba(255,255,255,0.4); border-top: 1px solid var(--bg-lighter);
  border-left: 1px solid var(--bg-lighter); transition: all 0.2s;
}
.pricing-cell.col-active  { color: var(--accent-light); background: rgba(170,170,255,0.05); }
.pricing-cell.cell-active { color: #fff; background: rgba(170,170,255,0.18); font-weight: bold; }
.pricing-cell.tbd-cell    { color: rgba(255,255,255,0.35); font-style: italic; letter-spacing: 0.05em; }
.pricing-cell.tbd-cell.cell-active { color: rgba(255,255,255,0.7); }

.selection-summary { margin-top: 1rem; padding-top: 1rem; border-top: 1px solid var(--accent-base); text-align: center; }
.summary-label { color: #888; font-size: 0.75rem; text-transform: uppercase; letter-spacing: 1px; margin-bottom: 0.3rem; }
.summary-value { color: #fff; font-size: 1.05rem; font-weight: bold; }
.summary-price { color: var(--accent-light); font-size: 1.4rem; font-weight: bold; margin-top: 0.2rem; }
.summary-price-original { color: #666; text-decoration: line-through; font-size: 1rem; margin-top: 0.2rem; }
.summary-price.price-discounted { color: #5ddd5d; }
.summary-coupon { color: #aaffaa; font-size: 0.78rem; margin-top: 0.15rem; }
.selection-placeholder { margin-top: 0.8rem; padding-top: 0.8rem; border-top: 1px solid var(--accent-base); text-align: center; color: #666; font-size: 0.8rem; font-style: italic; }

/* ═══ Examples ═══════════════════════════════════════════════════════════════ */
.section-label { color: var(--accent-light); font-size: 0.85rem; text-transform: uppercase; letter-spacing: 1px; margin: 0 0 0.8rem; }
.examples-section { background: var(--bg-panel); border: 1px solid var(--accent-base); border-radius: 10px; padding: 1.3rem; }
.examples-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 0.5rem; }
.example-thumb { aspect-ratio: 1; border-radius: 6px; overflow: hidden; cursor: pointer; border: 1px solid var(--accent-base); transition: transform 0.2s, border-color 0.2s; }
.example-thumb:hover { transform: scale(1.05); border-color: var(--accent-light); }
.example-thumb img,
.example-thumb video { width: 100%; height: 100%; object-fit: cover; }

/* ═══ Desktop TOS / Will-Won't (left panel) ══════════════════════════════════ */
.tos-section, .will-draw-section { background: var(--bg-panel); border: 1px solid var(--accent-base); border-radius: 10px; padding: 1.3rem; }
.will-draw-section { text-align: left; }

.tos-content, .will-draw-content {
  color: var(--accent-light); font-size: 0.82rem; line-height: 1.65;
  overflow-y: auto; padding-right: 0.5rem;
}
.tos-content { max-height: 300px; }
.will-draw-content { max-height: 240px; text-align: left; }

.tos-content::-webkit-scrollbar,
.will-draw-content::-webkit-scrollbar { width: 4px; }
.tos-content::-webkit-scrollbar-track,
.will-draw-content::-webkit-scrollbar-track { background: transparent; }
.tos-content::-webkit-scrollbar-thumb,
.will-draw-content::-webkit-scrollbar-thumb { background: var(--bg-lighter); border-radius: 2px; }

.tos-group, .will-draw-group { margin-bottom: 0.75rem; }
.tos-group:last-child, .will-draw-group:last-child { margin-bottom: 0; }

.will-draw-group { background: var(--bg-lighter, #2a2a3a); border: 1px solid var(--accent-base, #7b5ea7); border-radius: 8px; padding: 0.8rem 1rem; }

.tos-group-title, .will-draw-title {
  margin: 0 0 0.4rem; font-size: 0.8rem; text-transform: uppercase;
  letter-spacing: 0.08em; color: var(--accent-light);
  border-bottom: 1px solid var(--bg-lighter); padding-bottom: 0.2rem;
}
.will-draw-title.wont { color: #e07070; }

.tos-content ul, .will-draw-content ul { padding-left: 1.2rem; margin: 0; }
.tos-content li, .will-draw-content li { margin-bottom: 0.45rem; }
.tos-content strong { color: rgba(255,255,255,0.95); }

/* ═══ Form ═══════════════════════════════════════════════════════════════════ */
.form-header { margin-bottom: 1.5rem; }
.form-subtitle { color: var(--accent-light); margin: 0; font-size: 0.95rem; }
.honeypot-field { position: absolute; left: -9999px; opacity: 0; height: 0; width: 0; overflow: hidden; }
.commission-form { display: flex; flex-direction: column; gap: 1.2rem; }
.form-field { display: flex; flex-direction: column; gap: 0.35rem; }
.form-field label { color: rgba(255,255,255,0.85); font-weight: bold; font-size: 0.9rem; }
.required { color: #ff8888; }
.optional { color: #888; font-weight: normal; font-size: 0.85rem; }

.form-field input, .form-field textarea, .form-field select {
  background: var(--bg-lighter); border: 1px solid var(--bg-lighter);
  color: #fff; padding: 0.7rem; border-radius: 6px;
  font-family: inherit; font-size: 0.95rem; transition: border-color 0.2s;
}
.form-field input:focus, .form-field textarea:focus, .form-field select:focus { outline: none; border-color: var(--accent-light); }
.form-field select { cursor: pointer; }
.platform-select { margin-top: 0.4rem; font-size: 0.85rem; color: rgba(255,255,255,0.6); }

.input-error { border-color: #ff6666 !important; }
.input-error-text { color: #ff8888 !important; }
.field-error { color: #ff8888; font-size: 0.82rem; }

.size-note { margin-top: 0.5rem; padding: 0.55rem 0.75rem; background: rgba(170,170,255,0.07); border-left: 3px solid var(--accent-base); border-radius: 0 4px 4px 0; }
.size-note p { margin: 0; font-size: 0.8rem; color: rgba(255,255,255,0.6); line-height: 1.45; }
.size-note p + p { margin-top: 0.3rem; }

.size-note-fade-enter-active { transition: opacity 0.2s ease, transform 0.2s ease; }
.size-note-fade-leave-active { transition: opacity 0.15s ease, transform 0.15s ease; }
.size-note-fade-enter-from, .size-note-fade-leave-to { opacity: 0; transform: translateY(-4px); }
.size-note-fade-enter-to, .size-note-fade-leave-from { opacity: 1; transform: translateY(0); }


/* ═══ Mobile Price Pill ══════════════════════════════════════════════════════ */
.mobile-price-pill { display: none; }
/* (shown + made sticky in the mobile media query) */

/* ═══ Mobile Accordions ══════════════════════════════════════════════════════ */
.mobile-info-sections { display: none; }

.accordion-item { background: var(--bg-panel); border: 1px solid var(--accent-base); border-radius: 10px; overflow: hidden; }

.accordion-header {
  width: 100%; display: flex; align-items: center; justify-content: space-between;
  padding: 1rem 1.2rem; background: transparent; border: none;
  color: #fff; font-size: 0.95rem; font-weight: bold; font-family: inherit;
  cursor: pointer; text-align: left; transition: background 0.15s;
}
.accordion-header:hover { background: rgba(170,170,255,0.06); }

.accordion-icon { font-size: 0.9rem; color: var(--accent-light); transition: transform 0.2s; flex-shrink: 0; }
.accordion-icon.open { transform: rotate(180deg); }

.accordion-body { padding: 0 1.2rem 1.2rem; color: var(--accent-light); font-size: 0.82rem; line-height: 1.65; }
.accordion-body ul { padding-left: 1.2rem; margin: 0; }
.accordion-body li { margin-bottom: 0.45rem; }
.accordion-body strong { color: rgba(255,255,255,0.95); }

.accordion-body .will-draw-group { background: var(--bg-lighter, #2a2a3a); border: 1px solid var(--accent-base, #7b5ea7); border-radius: 8px; padding: 0.8rem 1rem; margin-bottom: 0.75rem; }
.accordion-body .will-draw-group:last-child { margin-bottom: 0; }
.accordion-body .tos-group { margin-bottom: 1rem; }
.accordion-body .tos-group:last-child { margin-bottom: 0; }

/* ═══ Image Dropzone ═════════════════════════════════════════════════════════ */
.file-input-hidden { display: none; }
.image-dropzone { border: 2px dashed var(--bg-lighter); border-radius: 8px; padding: 1.5rem; text-align: center; cursor: pointer; transition: all 0.25s ease; background: var(--bg-panel); min-height: 100px; }
.image-dropzone:hover, .dropzone-active { border-color: var(--accent-light); background: rgba(170,170,255,0.05); }
.dropzone-has-images { cursor: default; padding: 0.8rem; }
.dropzone-icon { font-size: 2rem; margin-bottom: 0.5rem; }
.dropzone-placeholder p { color: var(--accent-light); margin: 0.3rem 0; font-size: 0.9rem; }
.dropzone-link { color: var(--accent-light); text-decoration: underline; cursor: pointer; }
.dropzone-hint { color: #666 !important; font-size: 0.8rem !important; }
.image-previews { display: flex; gap: 0.6rem; flex-wrap: wrap; }
.image-preview-item { position: relative; width: clamp(70px,18vw,90px); height: clamp(70px,18vw,90px); border-radius: 6px; overflow: hidden; border: 1px solid var(--bg-lighter); }
.image-preview-item img { width: 100%; height: 100%; object-fit: cover; }
.remove-image-btn { position: absolute; top: 2px; right: 2px; width: 20px; height: 20px; background: rgba(0,0,0,0.7); color: #fff; border: none; border-radius: 50%; font-size: 0.65rem; cursor: pointer; display: flex; align-items: center; justify-content: center; transition: background 0.2s; }
.remove-image-btn:hover { background: rgba(255,80,80,0.8); }
.add-more-btn { width: clamp(70px,18vw,90px); height: clamp(70px,18vw,90px); border-radius: 6px; border: 2px dashed var(--bg-lighter); display: flex; align-items: center; justify-content: center; cursor: pointer; transition: border-color 0.2s; color: #888; font-size: 1.5rem; }
.add-more-btn:hover { border-color: var(--accent-light); color: var(--accent-light); }

/* ═══ TOS Checkbox ═══════════════════════════════════════════════════════════ */
.tos-checkbox-field { flex-direction: row; align-items: flex-start; gap: 0.5rem; }
.tos-checkbox-label { display: flex; align-items: center; gap: 0.5rem; cursor: pointer; font-weight: normal !important; color: rgba(255,255,255,0.85) !important; font-size: 0.9rem !important; }
.tos-checkbox-label input[type="checkbox"] { width: 16px; height: 16px; accent-color: var(--accent-light); cursor: pointer; flex-shrink: 0; }
.tos-checkbox-label a { color: var(--accent-light); text-decoration: underline; }

/* ═══ Buttons ════════════════════════════════════════════════════════════════ */
.form-btn { padding: 0.8rem 1.5rem; border: none; border-radius: 6px; font-size: 1rem; font-weight: bold; cursor: pointer; transition: background 0.2s, transform 0.1s; }
.form-btn:active { transform: scale(0.98); }
.primary-btn { background: var(--accent-light); color: #111; align-self: flex-start; }
.primary-btn:hover { background: #8888ff; }
.primary-btn:disabled { background: var(--bg-lighter); color: #888; cursor: not-allowed; }
.secondary-btn { background: #3a3a3a; color: rgba(255,255,255,0.85); border: 1px solid var(--bg-lighter); }
.secondary-btn:hover { background: #4a4a4a; }

/* ═══ No-close Warning ═══════════════════════════════════════════════════════ */
.no-close-warning { text-align: center; color: #ffcc66; font-weight: bold; font-size: 0.88rem; margin: 0 0 1rem; padding: 0.6rem 1rem; background: rgba(255,200,80,0.08); border: 1px solid rgba(255,200,80,0.35); border-radius: 6px; }

/* ═══ Description row ════════════════════════════════════════════════════════ */
.desc-label-row { display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; flex-wrap: wrap; }
.ych-hint-btn { background: transparent; border: 1px solid var(--accent-base); color: var(--accent-light); border-radius: 20px; padding: 0.25rem 0.75rem; font-size: 0.78rem; cursor: pointer; white-space: nowrap; transition: background 0.15s, border-color 0.15s; }
.ych-hint-btn:hover { background: rgba(140,99,197,0.2); border-color: var(--accent-light); }

/* ═══ Coupon ═════════════════════════════════════════════════════════════════ */
.coupon-lock-badge { font-size: 0.72rem; color: #a98eff; font-weight: normal; margin-left: 0.4rem; }
.coupon-field label { margin-bottom: 0.35rem; }
.coupon-input-row { display: flex; gap: 0.5rem; }
.coupon-input { flex: 1; background: var(--bg-lighter); border: 1px solid var(--bg-lighter); color: #fff; padding: 0.7rem; border-radius: 6px; font-family: inherit; font-size: 0.95rem; text-transform: uppercase; letter-spacing: 0.08em; transition: border-color 0.2s; }
.coupon-input:focus { outline: none; border-color: var(--accent-light); }
.coupon-apply-btn { background: var(--accent-base); color: #fff; border: none; border-radius: 6px; padding: 0 1.1rem; font-size: 0.9rem; cursor: pointer; font-weight: bold; transition: background 0.15s; white-space: nowrap; }
.coupon-apply-btn:hover:not(:disabled) { background: #7a6aaa; }
.coupon-apply-btn:disabled { opacity: 0.5; cursor: not-allowed; }
.coupon-applied { display: flex; align-items: center; gap: 0.75rem; background: rgba(93,221,93,0.08); border: 1px solid rgba(93,221,93,0.35); border-radius: 6px; padding: 0.6rem 0.9rem; }
.coupon-tag { color: #5ddd5d; font-size: 0.9rem; font-weight: bold; flex: 1; }
.coupon-remove-btn { background: transparent; border: none; color: rgba(255,255,255,0.4); cursor: pointer; font-size: 0.8rem; padding: 0; transition: color 0.15s; }
.coupon-remove-btn:hover { color: #ff8888; }
.review-price-original { color: #666; text-decoration: line-through; margin-right: 0.4rem; font-size: 0.9em; }
.review-coupon-tag { display: inline-block; margin-left: 0.4rem; color: #5ddd5d; font-size: 0.82rem; font-weight: normal; }

/* ═══ Review Step ════════════════════════════════════════════════════════════ */
.review-card { background: var(--bg-panel); border: 1px solid var(--accent-base); border-radius: 8px; padding: 1.2rem; margin-bottom: 1.5rem; }
.review-row { display: flex; gap: 1rem; padding: 0.5rem 0; border-bottom: 1px solid var(--bg-lighter); }
.review-row:last-child { border-bottom: none; }
.review-label { color: #888; font-size: 0.85rem; min-width: 100px; flex-shrink: 0; }
.review-value { color: #ddd; font-size: 0.95rem; word-break: break-word; }
.review-price { color: var(--accent-light); font-weight: bold; }
.review-desc { white-space: pre-wrap; }
.review-images-section { margin-bottom: 1.5rem; }
.review-images-section h4 { font-size: 0.95rem; margin-bottom: 0.8rem; color: #fff; }
.review-images-grid { display: flex; gap: 0.6rem; flex-wrap: wrap; }
.review-image-thumb { width: clamp(70px,18vw,100px); height: clamp(70px,18vw,100px); border-radius: 6px; overflow: hidden; border: 1px solid var(--accent-base); }
.review-image-thumb img { width: 100%; height: 100%; object-fit: cover; }
.review-actions { display: flex; gap: 1rem; }
.submit-error { color: #ff8888; background: #3a1a1a; border: 1px solid #5a2a2a; border-radius: 6px; padding: 0.7rem 1rem; margin-bottom: 1rem; font-size: 0.9rem; }

/* ═══ Success ════════════════════════════════════════════════════════════════ */
.commission-success { text-align: center; max-width: 500px; margin: 0 auto; padding: 3rem 0; }
.success-icon { font-size: 3rem; margin-bottom: 0.5rem; }
.commission-success h3 { color: #aaffaa; font-size: 1.5rem; margin: 0 0 1rem; }
.success-message { color: rgba(255,255,255,0.85); font-size: 1.05rem; line-height: 1.6; margin-bottom: 1rem; }
.success-message strong { color: var(--accent-light); }
.success-ref { color: #888; font-size: 0.85rem; margin-bottom: 1rem; }
.success-details { background: var(--bg-panel); border: 1px solid var(--accent-base); border-radius: 8px; padding: 1rem; margin-bottom: 1.5rem; display: inline-block; }
.success-detail-row { display: flex; gap: 1rem; justify-content: center; }
.success-detail-row span:first-child { color: #888; }
.success-detail-row span:last-child { color: var(--accent-light); font-weight: bold; }

/* ═══ YCH Modal ══════════════════════════════════════════════════════════════ */
.ych-overlay { position: fixed; inset: 0; background: rgba(0,0,0,0.75); z-index: 1000; display: flex; align-items: center; justify-content: center; padding: 1rem; }
.ych-modal { background: var(--bg-panel); border: 1px solid var(--accent-base); border-radius: 14px; padding: 1.5rem; max-width: 520px; width: 100%; position: relative; display: flex; flex-direction: column; align-items: center; gap: 0.75rem; }
.ych-close { position: absolute; top: 0.75rem; right: 0.75rem; background: transparent; border: none; color: rgba(255,255,255,0.5); font-size: 1.1rem; cursor: pointer; line-height: 1; padding: 0.2rem 0.4rem; }
.ych-close:hover { color: #fff; }
.ych-title { margin: 0; color: #fff; font-size: 1.1rem; }
.ych-sub { margin: 0; font-size: 0.82rem; color: rgba(255,255,255,0.45); text-align: center; }
.ych-empty { color: rgba(255,255,255,0.4); font-size: 0.9rem; text-align: center; padding: 2rem 1rem; }
.ych-img-wrap { width: 100%; max-height: 420px; display: flex; align-items: center; justify-content: center; overflow: hidden; border-radius: 8px; background: #111; }
.ych-img { max-width: 100%; max-height: 420px; object-fit: contain; display: block; }
.ych-nav { display: flex; align-items: center; gap: 1rem; }
.ych-arrow { background: var(--bg-lighter); border: 1px solid var(--accent-base); color: #fff; border-radius: 50%; width: 36px; height: 36px; font-size: 1.3rem; cursor: pointer; display: flex; align-items: center; justify-content: center; line-height: 1; transition: background 0.15s; }
.ych-arrow:hover { background: var(--accent-base); }
.ych-counter { font-size: 0.85rem; color: rgba(255,255,255,0.5); min-width: 40px; text-align: center; }

/* ═══ Responsive ═════════════════════════════════════════════════════════════ */
@media (max-width: 900px) {
  .commission-page { flex-direction: column !important; gap: 1rem; }
  .commission-left-panel { display: none !important; }
  .commission-right-panel { order: 1; width: 100%; }

  .mobile-info-sections {
    display: flex; flex-direction: column; gap: 0.5rem; width: 100%; order: 2;
  }

  /* Price pill: contained (no negative margins that cause horizontal overflow) */
  .mobile-price-pill {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    padding: 0.55rem 0.9rem;
    background: var(--bg-panel);
    border: 1px solid var(--accent-base);
    border-radius: 8px;
    position: sticky;
    z-index: 9;
    margin-bottom: 1rem;
  }
  .price-pill-label { font-size: 0.7rem; color: #888; text-transform: uppercase; letter-spacing: 0.06em; flex-shrink: 0; }
  .price-pill-right { display: flex; align-items: center; gap: 0.4rem; flex-wrap: wrap; justify-content: flex-end; }
  .price-pill-value { font-size: 1rem; font-weight: bold; color: var(--accent-light); }
  .price-pill-discounted { color: #5ddd5d; }
  .price-pill-original { font-size: 0.8rem; color: #666; text-decoration: line-through; }
  .price-pill-coupon { font-size: 0.66rem; color: #aaffaa; width: 100%; text-align: right; }

  /* Tighter type + spacing for the whole form on mobile */
  .panel-title   { font-size: 1.1rem; margin-bottom: 0.6rem; }
  .form-subtitle { font-size: 0.84rem; }
  .form-header   { margin-bottom: 1rem; }

  .commission-form { gap: 0.85rem; }

  .form-field label { font-size: 0.82rem; }

  .form-field input,
  .form-field textarea,
  .form-field select {
    font-size: 0.88rem;
    padding: 0.55rem 0.7rem;
  }

  .platform-select { font-size: 0.8rem; }

  /* Stack coupon so Apply never clips */
  .coupon-input-row { flex-direction: column; }
  .coupon-apply-btn { width: 100%; padding: 0.55rem; text-align: center; }

  .size-note p { font-size: 0.76rem; }

  .form-btn { font-size: 0.9rem; padding: 0.7rem 1.2rem; }

  .tos-checkbox-label { font-size: 0.82rem !important; }

  .field-error { font-size: 0.77rem; }

  .image-dropzone { padding: 1rem; }
  .dropzone-placeholder p { font-size: 0.82rem; }
  .dropzone-hint { font-size: 0.74rem !important; }

  .accordion-header { font-size: 0.88rem; padding: 0.8rem 1rem; }
  .accordion-body   { font-size: 0.79rem; }

  .primary-btn { align-self: stretch; text-align: center; }
}

@media (max-width: 480px) {
  .review-actions { flex-direction: column; }
  .form-btn { width: 100%; text-align: center; }
}
</style>
