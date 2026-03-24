<script setup>
import { ref, computed, onMounted } from 'vue';
import { marked } from 'marked';
import DOMPurify from 'dompurify';

const activeTab = ref('art'); // 'art', 'blog', or 'commissions'
const apiPasscode = ref('');

// ─── Art Upload State (staging queue) ─────────────────────────────────────
const stagedFiles = ref([]); // [{ id, file, previewUrl, caption, tags, status, error }]
const publishingAll = ref(false);

// ─── Art List State ─────────────────────────────────────────────────────────
const artList = ref([]);
const loadingArt = ref(false);
const artError = ref('');

// ─── Blog State ─────────────────────────────────────────────────────────────
const blogTitle = ref('');
const blogContent = ref('');
const postingBlog = ref(false);
const blogList = ref([]);
const editingBlogId = ref(null);
const editBlogTitle = ref('');
const editBlogContent = ref('');
const savingBlog = ref(false);

function startEditBlog(post) {
  editingBlogId.value = post.id;
  editBlogTitle.value = post.title;
  editBlogContent.value = post.content;
}

function cancelEditBlog() {
  editingBlogId.value = null;
}

async function saveEditBlog(post) {
  savingBlog.value = true;
  try {
    const res = await fetch(`/api/blog?id=${post.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', 'x-admin-passcode': apiPasscode.value },
      body: JSON.stringify({ title: editBlogTitle.value, content: editBlogContent.value })
    });
    if (!res.ok) throw new Error((await res.json()).error);
    post.title = editBlogTitle.value;
    post.content = editBlogContent.value;
    editingBlogId.value = null;
  } catch (e) {
    alert('Save failed: ' + e.message);
  } finally {
    savingBlog.value = false;
  }
}
const loadingBlog = ref(false);
const blogError = ref('');

// ─── Commissions State ──────────────────────────────────────────────────────
const commissionsList = ref([]);
const loadingCommissions = ref(false);
const commissionsError = ref('');
const commissionsFilter = ref('all');
const expandedCommission = ref(null);
const savingCommission = ref(null);
const pendingAction = ref(null); // { id, type: 'accept' | 'deny' }

// ─── Lightbox State ──────────────────────────────────────────────────────────
const lightbox = ref({ open: false, images: [], index: 0 });

function openLightbox(images, index) {
  lightbox.value = { open: true, images, index };
}
function closeLightbox() { lightbox.value.open = false; }
function lightboxPrev() { if (lightbox.value.index > 0) lightbox.value.index--; }
function lightboxNext() { if (lightbox.value.index < lightbox.value.images.length - 1) lightbox.value.index++; }

function imageUrl(key) {
  // key = "commissions/42/0-ref.png"  →  /api/image/commissions/42/0-ref.png
  return `/api/image/${key}`;
}

async function downloadAll(commission) {
  const keys = commission.reference_urls || [];
  if (!keys.length) return;
  for (let i = 0; i < keys.length; i++) {
    const key = keys[i];
    const url = imageUrl(key);
    const filename = key.split('/').pop();
    try {
      const res = await fetch(url);
      const blob = await res.blob();
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(a.href);
      // small delay between downloads so browser doesn't block
      await new Promise(r => setTimeout(r, 300));
    } catch { /* skip on failure */ }
  }
}

// ─── Load existing data ──────────────────────────────────────────────────────
// ─── Edit State ─────────────────────────────────────────────────────────────
const editingId = ref(null);
const editCaption = ref('');
const editDisplayCaption = ref('');
const editTags = ref('');

function startEdit(art) {
  editingId.value = art.id;
  editCaption.value = art.caption || '';
  editDisplayCaption.value = art.display_caption || '';
  editTags.value = Array.isArray(art.tags) ? art.tags.join(', ') : '';
}

function cancelEdit() {
  editingId.value = null;
}

async function saveEdit(art) {
  try {
    const tagsArray = editTags.value.split(/[\n,]+/).map(t => t.trim()).filter(t => t.length > 0);
    const res = await fetch(`/api/art?id=${art.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', 'x-admin-passcode': apiPasscode.value },
      body: JSON.stringify({ caption: editCaption.value, display_caption: editDisplayCaption.value, tags: tagsArray })
    });
    if (!res.ok) throw new Error((await res.json()).error);
    // Update in place
    art.caption = editCaption.value;
    art.display_caption = editDisplayCaption.value;
    art.tags = tagsArray;
    editingId.value = null;
  } catch (e) {
    alert('Save failed: ' + e.message);
  }
}

async function loadArtList() {
  loadingArt.value = true;
  artError.value = '';
  try {
    const res = await fetch('/api/art');
    if (res.ok) artList.value = await res.json();
    else artError.value = 'Failed to load artworks.';
  } catch { artError.value = 'Network error.'; }
  finally { loadingArt.value = false; }
}

async function loadBlogList() {
  loadingBlog.value = true;
  blogError.value = '';
  try {
    const res = await fetch('/api/blog');
    if (res.ok) blogList.value = await res.json();
    else blogError.value = 'Failed to load posts.';
  } catch { blogError.value = 'Network error.'; }
  finally { loadingBlog.value = false; }
}

// ─── Commission Functions ────────────────────────────────────────────────────
async function loadCommissions() {
  loadingCommissions.value = true;
  commissionsError.value = '';
  try {
    const url = commissionsFilter.value === 'all'
      ? '/api/commissions'
      : `/api/commissions?status=${commissionsFilter.value}`;
    const res = await fetch(url, {
      headers: { 'x-admin-passcode': apiPasscode.value }
    });
    if (res.status === 401) {
      commissionsError.value = 'Invalid passcode.';
      return;
    }
    if (res.ok) commissionsList.value = await res.json();
    else commissionsError.value = 'Failed to load commissions.';
  } catch { commissionsError.value = 'Network error.'; }
  finally { loadingCommissions.value = false; }
}

function toggleExpand(id) {
  expandedCommission.value = expandedCommission.value === id ? null : id;
}

function statusColor(status) {
  const colors = {
    pending: '#d4a017',
    accepted: '#44bb44',
    in_progress: '#4488ff',
    completed: '#aa66ff',
    declined: '#ee5555'
  };
  return colors[status] || '#888';
}

function statusLabel(status) {
  const labels = {
    pending: 'Pending',
    accepted: 'Accepted',
    in_progress: 'In Progress',
    completed: 'Completed',
    declined: 'Declined'
  };
  return labels[status] || status;
}

async function updateCommission(commission) {
  savingCommission.value = commission.id;
  try {
    const res = await fetch(`/api/commissions?id=${commission.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'x-admin-passcode': apiPasscode.value
      },
      body: JSON.stringify({
        status: commission.status,
        admin_notes: commission.admin_notes || ''
      })
    });
    if (!res.ok) throw new Error((await res.json()).error);
    // Reload to get fresh data
    await loadCommissions();
  } catch (e) {
    alert('Update failed: ' + e.message);
  } finally {
    savingCommission.value = null;
  }
}

onMounted(() => {
  loadArtList();
  loadBlogList();
});

// ─── File staging ────────────────────────────────────────────────────────────
const handleArtFileChange = (e) => {
  const files = Array.from(e.target.files);
  for (const file of files) {
    stagedFiles.value.push({
      id: crypto.randomUUID(),
      file,
      previewUrl: URL.createObjectURL(file),
      caption: '',
      display_caption: '',
      tags: '',
      status: 'pending', // pending | watermarking | uploading | done | error
      error: ''
    });
  }
  // Reset input so the same file can be re-added if needed
  e.target.value = '';
};

const removeStagedFile = (id) => {
  stagedFiles.value = stagedFiles.value.filter(f => f.id !== id);
};

// ─── Watermark ───────────────────────────────────────────────────────────────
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
            resolve(blob);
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

// ─── Publish All ─────────────────────────────────────────────────────────────
const publishAll = async () => {
  const pending = stagedFiles.value.filter(f => f.status === 'pending' || f.status === 'error');
  if (pending.length === 0) return alert('No files to publish.');
  publishingAll.value = true;

  for (const item of pending) {
    try {
      item.status = 'watermarking';
      const watermarkedBlob = await applyWatermark(item.file);

      item.status = 'uploading';
      const formData = new FormData();
      formData.append('image', watermarkedBlob, item.file.name);
      formData.append('caption', item.caption);
      formData.append('display_caption', item.display_caption || '');
      const tagsArray = item.tags.split(/[\n,]+/).map(t => t.trim()).filter(t => t.length > 0);
      formData.append('tags', JSON.stringify(tagsArray));

      const res = await fetch('/api/upload', {
        method: 'POST',
        headers: { 'x-admin-passcode': apiPasscode.value },
        body: formData
      });
      if (!res.ok) throw new Error(await res.text());
      item.status = 'done';
    } catch (e) {
      item.status = 'error';
      item.error = e.message;
    }
  }

  publishingAll.value = false;
  // Reload the published art list
  await loadArtList();
  // Remove successfully published items from staging
  stagedFiles.value = stagedFiles.value.filter(f => f.status !== 'done');
};

// ─── Delete Art ──────────────────────────────────────────────────────────────
const deleteArt = async (id) => {
  if (!confirm('Delete this artwork? This cannot be undone.')) return;
  try {
    const res = await fetch(`/api/art?id=${id}`, {
      method: 'DELETE',
      headers: { 'x-admin-passcode': apiPasscode.value }
    });
    if (!res.ok) throw new Error((await res.json()).error);
    artList.value = artList.value.filter(a => a.id !== id);
  } catch (e) {
    alert('Delete failed: ' + e.message);
  }
};

// ─── Post Blog ───────────────────────────────────────────────────────────────
const handleBlogSubmit = async () => {
  if (!blogTitle.value || !blogContent.value) return alert('Title and content required');
  postingBlog.value = true;
  try {
    const res = await fetch('/api/blog', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-admin-passcode': apiPasscode.value },
      body: JSON.stringify({ title: blogTitle.value, content: blogContent.value })
    });
    if (!res.ok) throw new Error(await res.text());
    alert('Blog post published!');
    blogTitle.value = '';
    blogContent.value = '';
    await loadBlogList();
  } catch (e) {
    alert('Post failed: ' + e.message);
  } finally {
    postingBlog.value = false;
  }
};

// ─── Delete Blog ─────────────────────────────────────────────────────────────
const deleteBlog = async (id) => {
  if (!confirm('Delete this post? This cannot be undone.')) return;
  try {
    const res = await fetch(`/api/blog?id=${id}`, {
      method: 'DELETE',
      headers: { 'x-admin-passcode': apiPasscode.value }
    });
    if (!res.ok) throw new Error((await res.json()).error);
    blogList.value = blogList.value.filter(p => p.id !== id);
  } catch (e) {
    alert('Delete failed: ' + e.message);
  }
};

// ─── Tag Autocomplete ─────────────────────────────────────────────────────────
const tagAC = ref({ show: false, context: null, suggestions: [] });

const allKnownTags = computed(() => {
  const tags = new Set();
  artList.value.forEach(art => {
    if (Array.isArray(art.tags)) art.tags.forEach(t => tags.add(t));
  });
  return Array.from(tags).sort();
});

function getPartialTag(value) {
  const parts = (value || '').split(',');
  return parts[parts.length - 1].trim().toLowerCase();
}

function computeTagSuggestions(value) {
  const partial = getPartialTag(value);
  if (!partial) return [];
  const existing = (value || '').split(',').map(t => t.trim().toLowerCase()).slice(0, -1);
  return allKnownTags.value
    .filter(t => t.toLowerCase().startsWith(partial) && !existing.includes(t.toLowerCase()))
    .slice(0, 8);
}

function onTagInput(value, context) {
  const suggestions = computeTagSuggestions(value);
  tagAC.value = { show: suggestions.length > 0, context, suggestions };
}

function hideTagAC() {
  tagAC.value.show = false;
}

function selectStagingTag(tag, item) {
  const parts = (item.tags || '').split(',');
  parts[parts.length - 1] = ' ' + tag;
  item.tags = parts.join(',') + ', ';
  tagAC.value = { show: false, context: null, suggestions: [] };
}

function selectEditTag(tag) {
  const parts = (editTags.value || '').split(',');
  parts[parts.length - 1] = ' ' + tag;
  editTags.value = parts.join(',') + ', ';
  tagAC.value = { show: false, context: null, suggestions: [] };
}

// ─── Art search + view mode ───────────────────────────────────────────────────
const artSearch = ref('');
const artViewMode = ref('list'); // 'list' | 'grid'
const filteredArtList = computed(() => {
  if (!artSearch.value.trim()) return artList.value;
  const q = artSearch.value.toLowerCase();
  return artList.value.filter(a =>
    a.caption?.toLowerCase().includes(q) ||
    a.display_caption?.toLowerCase().includes(q) ||
    a.tags?.some(t => t.toLowerCase().includes(q))
  );
});

// ─── Commission search ────────────────────────────────────────────────────────
const commissionSearch = ref('');
const filteredCommissions = computed(() => {
  if (!commissionSearch.value.trim()) return commissionsList.value;
  const q = commissionSearch.value.toLowerCase();
  return commissionsList.value.filter(c =>
    c.name?.toLowerCase().includes(q) ||
    c.email?.toLowerCase().includes(q) ||
    c.commission_type?.toLowerCase().includes(q)
  );
});

// ─── Pending count for badge ──────────────────────────────────────────────────
const pendingCount = computed(() =>
  commissionsList.value.filter(c => c.status === 'pending').length
);

// ─── Type label helper ────────────────────────────────────────────────────────
const TYPE_LABELS = {
  headshot: 'Headshot / Bust',
  halfbody: 'Half Body',
  fullbody: 'Full Body',
  reference_sheet: 'Reference Sheet',
  other: 'Other'
};
function typeLabel(type) { return TYPE_LABELS[type] || type; }

// ─── Quick status update ──────────────────────────────────────────────────────
async function quickStatus(commission, status) {
  const orig = commission.status;
  commission.status = status;
  savingCommission.value = commission.id;
  try {
    const res = await fetch(`/api/commissions?id=${commission.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', 'x-admin-passcode': apiPasscode.value },
      body: JSON.stringify({ status, admin_notes: commission.admin_notes || '' })
    });
    if (!res.ok) throw new Error((await res.json()).error);
    await loadCommissions();
  } catch (e) {
    commission.status = orig;
    alert('Update failed: ' + e.message);
  } finally {
    savingCommission.value = null;
  }
}

// ─── Copy email to clipboard ──────────────────────────────────────────────────
const copiedEmail = ref(null);
async function copyEmail(email) {
  try {
    await navigator.clipboard.writeText(email);
    copiedEmail.value = email;
    setTimeout(() => { copiedEmail.value = null; }, 2000);
  } catch { /* ignore */ }
}

// ─── Blog preview ─────────────────────────────────────────────────────────────
const blogPreview = ref(false);
function renderMarkdown(text) {
  return DOMPurify.sanitize(marked.parse(text || ''));
}
</script>

<template>
  <div class="admin-dashboard">
    <!-- Header with gradient -->
    <div class="admin-header">
      <div class="admin-title">
        <h2>Admin Dashboard</h2>
        <span class="admin-subtitle">slogoc.com</span>
      </div>
      <div class="admin-tabs">
        <button :class="{ active: activeTab === 'art' }" @click="activeTab = 'art'">
          🎨 Art <span class="tab-badge">{{ artList.length }}</span>
        </button>
        <button :class="{ active: activeTab === 'blog' }" @click="activeTab = 'blog'">
          📝 Blog <span class="tab-badge">{{ blogList.length }}</span>
        </button>
        <button :class="{ active: activeTab === 'commissions' }" @click="activeTab = 'commissions'; loadCommissions()">
          📬 Commissions
          <span v-if="pendingCount > 0" class="tab-badge pending">{{ pendingCount }}</span>
        </button>
      </div>
    </div>

    <div class="admin-content">

      <!-- PASSCODE -->
      <div class="passcode-bar">
        <label>Admin Passcode</label>
        <input type="password" v-model="apiPasscode" placeholder="Enter passcode" />
      </div>

      <!-- ═══ ART TAB ═══════════════════════════════════════════════════════ -->
      <div v-if="activeTab === 'art'">

        <!-- Upload / staging area -->
        <div class="upload-section">
          <h3>Upload Artwork</h3>

          <!-- File picker -->
          <div class="form-group">
            <label>Add Images (select multiple)</label>
            <input type="file" accept="image/png, image/jpeg, image/webp" multiple @change="handleArtFileChange" />
          </div>

          <!-- Staging queue -->
          <div v-if="stagedFiles.length > 0" class="staging-area">
            <div class="staging-header">
              <span class="staging-count">{{ stagedFiles.length }} file(s) staged</span>
              <button
                class="submit-btn"
                :disabled="publishingAll"
                @click="publishAll"
              >{{ publishingAll ? 'Publishing...' : 'Publish All' }}</button>
            </div>

            <div v-for="item in stagedFiles" :key="item.id" class="staged-item">
              <img :src="item.previewUrl" :alt="item.file.name" class="staged-thumb" />
              <div class="staged-info">
                <span class="staged-filename">{{ item.file.name }}</span>
                <input class="edit-input" v-model="item.caption" placeholder="Title (admin only, optional)" :disabled="item.status !== 'pending' && item.status !== 'error'" />
                <input class="edit-input" v-model="item.display_caption" placeholder="Caption (shown to visitors, optional)" :disabled="item.status !== 'pending' && item.status !== 'error'" />
                <div class="tag-ac-wrap">
                  <input
                    class="edit-input"
                    v-model="item.tags"
                    placeholder="Tags: e.g. 2026, Comics"
                    :disabled="item.status !== 'pending' && item.status !== 'error'"
                    @input="onTagInput(item.tags, item.id)"
                    @focus="onTagInput(item.tags, item.id)"
                    @blur="hideTagAC"
                  />
                  <div v-if="tagAC.show && tagAC.context === item.id" class="tag-ac-dropdown">
                    <div
                      v-for="s in tagAC.suggestions"
                      :key="s"
                      class="tag-ac-item"
                      @mousedown.prevent="selectStagingTag(s, item)"
                    >#{{ s }}</div>
                  </div>
                </div>
                <span v-if="item.status === 'error'" class="staged-error">⚠ {{ item.error }}</span>
              </div>
              <div class="staged-status">
                <span :class="['status-badge', `status-${item.status}`]">
                  {{ { pending: '⏳ Ready', watermarking: '🖼 Watermarking…', uploading: '⬆ Uploading…', done: '✅ Done', error: '❌ Error' }[item.status] }}
                </span>
                <button class="cancel-btn" @click="removeStagedFile(item.id)" v-if="item.status === 'pending' || item.status === 'error'">Remove</button>
              </div>
            </div>
          </div>
        </div>

        <!-- Existing artworks -->
        <div class="list-section">
          <div class="section-header">
            <h3>Existing Artworks ({{ artList.length }})</h3>
          </div>

          <!-- Search + view toggle toolbar -->
          <div class="list-toolbar">
            <input v-model="artSearch" class="search-input" placeholder="Filter by title, caption, or tag…" />
            <div class="view-toggle">
              <button :class="{ active: artViewMode === 'list' }" @click="artViewMode = 'list'">☰ List</button>
              <button :class="{ active: artViewMode === 'grid' }" @click="artViewMode = 'grid'">⊞ Grid</button>
            </div>
          </div>

          <div v-if="loadingArt">Loading...</div>
          <div v-else-if="artError" class="error-msg">{{ artError }}</div>
          <div v-else-if="artList.length === 0" class="empty-msg">No artworks yet.</div>
          <template v-else>
            <!-- Grid view -->
            <div v-if="artViewMode === 'grid'" class="art-grid-admin">
              <div v-for="art in filteredArtList" :key="art.id" class="art-grid-card">
                <div class="art-grid-img-wrap" @click="startEdit(art)">
                  <img :src="art.url" :alt="art.caption" />
                  <div class="art-grid-overlay">
                    <span class="grid-overlay-title">{{ art.caption || '(no title)' }}</span>
                    <span v-if="art.display_caption" class="grid-overlay-caption">{{ art.display_caption }}</span>
                    <span class="grid-overlay-meta">ID #{{ art.id }}</span>
                    <span v-if="art.tags?.length" class="grid-overlay-tags">{{ art.tags.join(', ') }}</span>
                  </div>
                </div>
                <div class="art-grid-card-footer">
                  <span class="grid-card-title">{{ art.caption || '(no title)' }}</span>
                  <button class="delete-btn-sm" @click="deleteArt(art.id)" title="Delete">🗑</button>
                </div>
              </div>
            </div>

            <!-- List view -->
            <div v-else class="art-list">
              <div v-for="art in filteredArtList" :key="art.id" class="list-item art-list-item">
                <img :src="art.url" :alt="art.caption" class="thumb" />
                <div class="list-item-info">
                  <!-- View mode -->
                  <template v-if="editingId !== art.id">
                    <span class="list-item-title">{{ art.caption || '(no title)' }}</span>
                    <span v-if="art.display_caption" class="list-item-meta">Caption: {{ art.display_caption }}</span>
                    <span class="list-item-meta">ID: {{ art.id }} · {{ art.tags?.join(', ') || 'no tags' }}</span>
                    <span class="list-item-meta">{{ art.filename }}</span>
                  </template>
                  <!-- Edit mode -->
                  <template v-else>
                    <input class="edit-input" v-model="editCaption" placeholder="Title (admin only)..." />
                    <input class="edit-input" v-model="editDisplayCaption" placeholder="Caption (shown to visitors)..." />
                    <div class="tag-ac-wrap">
                      <input
                        class="edit-input"
                        v-model="editTags"
                        placeholder="Tags (comma separated)"
                        @input="onTagInput(editTags, 'edit')"
                        @focus="onTagInput(editTags, 'edit')"
                        @blur="hideTagAC"
                      />
                      <div v-if="tagAC.show && tagAC.context === 'edit'" class="tag-ac-dropdown">
                        <div
                          v-for="s in tagAC.suggestions"
                          :key="s"
                          class="tag-ac-item"
                          @mousedown.prevent="selectEditTag(s)"
                        >#{{ s }}</div>
                      </div>
                    </div>
                    <div class="edit-actions">
                      <button class="save-btn" @click="saveEdit(art)">Save</button>
                      <button class="cancel-btn" @click="cancelEdit">Cancel</button>
                    </div>
                  </template>
                </div>
                <div class="item-btns">
                  <button class="edit-btn" @click="startEdit(art)" title="Edit" v-if="editingId !== art.id">✏️</button>
                  <button class="delete-btn" @click="deleteArt(art.id)">Delete</button>
                </div>
              </div>
            </div>
          </template>
        </div>
      </div>

      <!-- ═══ BLOG TAB ══════════════════════════════════════════════════════ -->
      <div v-if="activeTab === 'blog'">

        <!-- New post form -->
        <form class="admin-form" @submit.prevent="handleBlogSubmit">
          <div class="section-header-row">
            <h3>New Blog Post</h3>
            <button type="button" class="preview-toggle" @click="blogPreview = !blogPreview">
              {{ blogPreview ? '✏️ Edit' : '👁 Preview' }}
            </button>
          </div>

          <div class="form-group">
            <label>Title *</label>
            <input type="text" v-model="blogTitle" placeholder="Announcement title..." required />
          </div>

          <div class="form-group">
            <label>Body Content * (Markdown supported)</label>
            <div v-if="blogPreview" class="markdown-preview" v-html="renderMarkdown(blogContent)"></div>
            <textarea v-else v-model="blogContent" rows="8" placeholder="Write your post here... Supports **bold**, *italic*, [links](url), lists, etc." required></textarea>
          </div>

          <button type="submit" class="submit-btn" :disabled="postingBlog">
            {{ postingBlog ? 'Publishing...' : 'Publish Post' }}
          </button>
        </form>

        <!-- Existing posts -->
        <div class="list-section">
          <h3>Existing Posts ({{ blogList.length }})</h3>
          <div v-if="loadingBlog">Loading...</div>
          <div v-else-if="blogError" class="error-msg">{{ blogError }}</div>
          <div v-else-if="blogList.length === 0" class="empty-msg">No posts yet.</div>
          <div v-else class="blog-list">
            <div v-for="post in blogList" :key="post.id" class="list-item blog-list-item">
              <!-- View mode -->
              <template v-if="editingBlogId !== post.id">
                <div class="list-item-info">
                  <span class="list-item-title">{{ post.title }}</span>
                  <span class="list-item-meta">ID: {{ post.id }} · {{ new Date(post.created_at).toLocaleDateString() }}</span>
                  <span class="list-item-meta content-preview">{{ post.content.slice(0, 120) }}{{ post.content.length > 120 ? '…' : '' }}</span>
                </div>
                <div class="item-btns">
                  <button class="edit-btn" @click="startEditBlog(post)" title="Edit">✏️</button>
                  <button class="delete-btn" @click="deleteBlog(post.id)">Delete</button>
                </div>
              </template>
              <!-- Edit mode -->
              <template v-else>
                <div class="blog-edit-form">
                  <input class="edit-input" v-model="editBlogTitle" placeholder="Post title..." />
                  <textarea class="edit-textarea" v-model="editBlogContent" rows="8" placeholder="Post content (Markdown)..."></textarea>
                  <div class="edit-actions">
                    <button class="save-btn" @click="saveEditBlog(post)" :disabled="savingBlog">{{ savingBlog ? 'Saving…' : 'Save' }}</button>
                    <button class="cancel-btn" @click="cancelEditBlog">Cancel</button>
                  </div>
                </div>
              </template>
            </div>
          </div>
        </div>
      </div>

      <!-- ═══ COMMISSIONS TAB ═══════════════════════════════════════════════ -->
      <div v-if="activeTab === 'commissions'">

        <!-- Filter + search toolbar -->
        <div class="commissions-toolbar">
          <h3>Commission Requests</h3>
          <div class="filter-bar">
            <label>Filter:</label>
            <select v-model="commissionsFilter" @change="loadCommissions()">
              <option value="all">All</option>
              <option value="pending">Pending</option>
              <option value="accepted">Accepted</option>
              <option value="in_progress">In Progress</option>
              <option value="completed">Completed</option>
              <option value="declined">Declined</option>
            </select>
            <button class="refresh-btn" @click="loadCommissions()" :disabled="loadingCommissions">↻ Refresh</button>
          </div>
        </div>

        <!-- Commission search -->
        <input v-model="commissionSearch" class="search-input commission-search" placeholder="Search by name or email…" />

        <div v-if="loadingCommissions" style="color: var(--accent-light); padding: 1rem;">Loading commissions...</div>
        <div v-else-if="commissionsError" class="error-msg">{{ commissionsError }}</div>
        <div v-else-if="commissionsList.length === 0" class="empty-msg">No commission requests found.</div>
        <div v-else class="commissions-list">
          <div v-for="c in filteredCommissions" :key="c.id" class="commission-card">
            <!-- Header row -->
            <div class="commission-header" @click="toggleExpand(c.id)">
              <div class="commission-summary">
                <span class="commission-badge" :style="{ background: statusColor(c.status) + '22', color: statusColor(c.status), borderColor: statusColor(c.status) }">
                  {{ statusLabel(c.status) }}
                </span>
                <span class="commission-name">{{ c.name }}</span>
                <span class="commission-type-label">{{ typeLabel(c.commission_type) }}</span>
                <span class="commission-date">{{ new Date(c.created_at).toLocaleDateString() }}</span>
              </div>
              <div class="commission-header-right">
                <!-- Quick action buttons -->
                <div class="commission-quick-actions" @click.stop>
                  <template v-if="c.status === 'pending'">
                    <!-- Initial buttons -->
                    <template v-if="pendingAction?.id !== c.id">
                      <button class="qa-btn accept" @click.stop="pendingAction = { id: c.id, type: 'accept' }" :disabled="savingCommission === c.id">Accept</button>
                      <span class="qa-divider">|</span>
                      <button class="qa-btn decline" @click.stop="pendingAction = { id: c.id, type: 'deny' }" :disabled="savingCommission === c.id">Deny</button>
                    </template>
                    <!-- Confirmation row -->
                    <template v-else>
                      <span class="qa-confirm-label" :class="pendingAction.type">{{ pendingAction.type === 'accept' ? 'Accept?' : 'Deny?' }}</span>
                      <button
                        class="qa-btn"
                        :class="pendingAction.type === 'accept' ? 'confirm-accept' : 'confirm-deny'"
                        @click.stop="quickStatus(c, pendingAction.type === 'accept' ? 'accepted' : 'declined'); pendingAction = null"
                        :disabled="savingCommission === c.id"
                      >Yes</button>
                      <button class="qa-btn confirm-cancel" @click.stop="pendingAction = null">No</button>
                    </template>
                  </template>
                  <button v-if="c.status === 'accepted'" class="qa-btn progress" @click.stop="quickStatus(c, 'in_progress')" :disabled="savingCommission === c.id">▶ Start</button>
                  <button v-if="c.status === 'in_progress'" class="qa-btn complete" @click.stop="quickStatus(c, 'completed')" :disabled="savingCommission === c.id">✓ Done</button>
                  <button v-if="['accepted','declined','in_progress','completed'].includes(c.status)" class="qa-btn undo" @click.stop="quickStatus(c, 'pending')" :disabled="savingCommission === c.id" title="Revert to pending">↩ Undo</button>
                </div>
                <span class="expand-arrow" :class="{ expanded: expandedCommission === c.id }">▸</span>
              </div>
            </div>

            <!-- Expanded details -->
            <div v-if="expandedCommission === c.id" class="commission-details">
              <div class="detail-grid">
                <div class="detail-row">
                  <span class="detail-label">Email</span>
                  <span class="detail-value email-value">{{ c.email }}</span>
                  <div class="email-actions">
                    <button class="copy-btn" @click="copyEmail(c.email)">{{ copiedEmail === c.email ? '✓ Copied' : 'Copy' }}</button>
                    <a :href="'mailto:' + c.email" class="reply-btn">Reply ↗</a>
                  </div>
                </div>
                <div class="detail-row" v-if="c.name_platform"><span class="detail-label">Platform</span><span class="detail-value">{{ c.name_platform }}</span></div>
                <div class="detail-row" v-if="c.discord"><span class="detail-label">Discord</span><span class="detail-value">{{ c.discord }}</span></div>
                <div class="detail-row"><span class="detail-label">Type</span><span class="detail-value">{{ typeLabel(c.commission_type) }}</span></div>
                <div class="detail-row" v-if="c.budget"><span class="detail-label">Estimated Price</span><span class="detail-value">{{ c.budget }}</span></div>
                <div class="detail-row"><span class="detail-label">Gallery Consent</span><span class="detail-value" :style="c.gallery_agreed === 'yes' ? 'color:#5ddd5d;font-weight:bold' : 'color:#ff8888;font-weight:bold'">{{ c.gallery_agreed === 'yes' ? '✅ Yes' : '❌ No' }}</span></div>
                <div class="detail-row"><span class="detail-label">Description</span><span class="detail-value desc-value">{{ c.description }}</span></div>
                <div class="detail-row" v-if="c.reference_urls && c.reference_urls.length > 0">
                  <span class="detail-label">References</span>
                  <div class="ref-images">
                    <img
                      v-for="(key, i) in c.reference_urls"
                      :key="i"
                      :src="imageUrl(key)"
                      :alt="'Reference ' + (i+1)"
                      class="ref-thumb"
                      @click="openLightbox(c.reference_urls, i)"
                      title="Click to enlarge"
                    />
                    <button class="download-all-btn" @click="downloadAll(c)" title="Download all reference images">
                      ⬇ Download All
                    </button>
                  </div>
                </div>
                <div class="detail-row"><span class="detail-label">Submitted</span><span class="detail-value">{{ new Date(c.created_at).toLocaleString() }}</span></div>
                <div class="detail-row" v-if="c.ip_address"><span class="detail-label">IP</span><span class="detail-value" style="color:#666">{{ c.ip_address }}</span></div>
              </div>

              <!-- Admin controls -->
              <div class="admin-controls">
                <div class="control-row">
                  <label>Status</label>
                  <select v-model="c.status">
                    <option value="pending">Pending</option>
                    <option value="accepted">Accepted</option>
                    <option value="in_progress">In Progress</option>
                    <option value="completed">Completed</option>
                    <option value="declined">Declined</option>
                  </select>
                </div>
                <div class="control-row">
                  <label>Admin Notes</label>
                  <textarea v-model="c.admin_notes" rows="3" placeholder="Internal notes..."></textarea>
                </div>
                <button class="save-btn commission-save" @click="updateCommission(c)" :disabled="savingCommission === c.id">
                  {{ savingCommission === c.id ? 'Saving...' : 'Save Changes' }}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

    </div>
  </div>

  <!-- ═══ LIGHTBOX ══════════════════════════════════════════════════════════ -->
  <Teleport to="body">
    <div v-if="lightbox.open" class="lightbox-overlay" @click.self="closeLightbox">
      <button class="lightbox-close" @click="closeLightbox">✕</button>
      <button class="lightbox-nav lightbox-prev" @click="lightboxPrev" :disabled="lightbox.index === 0">‹</button>
      <div class="lightbox-img-wrap">
        <img :src="imageUrl(lightbox.images[lightbox.index])" class="lightbox-img" alt="Reference image" />
        <div class="lightbox-counter">{{ lightbox.index + 1 }} / {{ lightbox.images.length }}</div>
        <a :href="imageUrl(lightbox.images[lightbox.index])" :download="lightbox.images[lightbox.index].split('/').pop()" class="lightbox-download-btn">⬇ Download</a>
      </div>
      <button class="lightbox-nav lightbox-next" @click="lightboxNext" :disabled="lightbox.index === lightbox.images.length - 1">›</button>
    </div>
  </Teleport>
</template>

<style scoped>
.admin-dashboard {
  max-width: 900px;
  margin: 220px auto 4rem;
  background: #1e1e1e;
  border-radius: 12px;
  overflow: hidden;
  box-shadow: 0 10px 30px rgba(0,0,0,0.5);
}

.admin-header {
  background: linear-gradient(135deg, var(--bg-panel), #1a1035);
  padding: 2rem;
  border-bottom: 1px solid var(--accent-base);
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 1rem;
}

.admin-title {
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
}

.admin-header h2 { margin: 0; color: #fff; }

.admin-subtitle {
  font-size: 0.78rem;
  color: #888;
  letter-spacing: 0.05em;
  text-transform: uppercase;
}

.admin-tabs { display: flex; gap: 0.5rem; flex-wrap: wrap; }
.admin-tabs button {
  background: rgba(255,255,255,0.05);
  color: #aaa;
  border: 1px solid transparent;
  border-radius: 20px;
  padding: 0.45rem 1rem;
  font-size: 0.9rem;
  font-weight: bold;
  cursor: pointer;
  transition: all 0.2s;
  display: flex;
  align-items: center;
  gap: 0.4rem;
}
.admin-tabs button.active {
  background: rgba(140, 120, 255, 0.18);
  color: var(--accent-light);
  border-color: var(--accent-base);
}
.admin-tabs button:hover:not(.active) { background: rgba(255,255,255,0.08); color: #fff; }

.tab-badge {
  background: rgba(255,255,255,0.12);
  color: #bbb;
  font-size: 0.72rem;
  font-weight: bold;
  padding: 0.1rem 0.45rem;
  border-radius: 10px;
  min-width: 18px;
  text-align: center;
}
.tab-badge.pending {
  background: rgba(212,115,23,0.25);
  color: #f0a040;
}

.admin-content { padding: 2rem; }

.passcode-bar {
  display: flex; align-items: center; gap: 1rem;
  padding-bottom: 1.5rem; border-bottom: 1px solid var(--accent-base); margin-bottom: 2rem;
}
.passcode-bar label { color: #bbb; font-weight: bold; white-space: nowrap; }
.passcode-bar input {
  background: var(--bg-lighter); border: 1px solid var(--bg-lighter); color: #fff;
  padding: 0.5rem 0.8rem; border-radius: 6px; width: min(260px, 100%);
}

.admin-form { display: flex; flex-direction: column; gap: 1.2rem; margin-bottom: 2.5rem; }
.admin-form h3 { margin: 0; color: #ddd; }

.form-group { display: flex; flex-direction: column; gap: 0.4rem; }
.form-group label { color: #bbb; font-weight: bold; font-size: 0.9rem; }
.form-group input[type="text"],
.form-group textarea {
  background: var(--bg-lighter); border: 1px solid var(--bg-lighter); color: #fff;
  padding: 0.7rem; border-radius: 6px; font-family: inherit;
}
.form-group input[type="file"] {
  background: var(--bg-lighter); padding: 0.8rem; border-radius: 6px;
  border: 1px dashed #666; color: #fff; cursor: pointer;
}

.preview-box {
  display: flex; flex-direction: column; gap: 0.4rem;
}
.preview-box img {
  max-height: 220px; max-width: 100%; border-radius: 6px;
  object-fit: contain; border: 1px solid var(--accent-base); background: #222;
}
.preview-label { font-size: 0.8rem; color: #888; }

.submit-btn {
  background: var(--accent-light); color: #111; border: none;
  padding: 0.8rem 1.5rem; border-radius: 6px;
  font-size: 1rem; font-weight: bold; cursor: pointer;
  align-self: flex-start; transition: background 0.2s;
}
.submit-btn:hover { background: #8888ff; }
.submit-btn:disabled { background: var(--bg-lighter); color: #888; cursor: not-allowed; }

/* ─── Section headers ────────────────────────────────────── */
.section-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 1rem;
}
.section-header h3 { margin: 0; color: #ddd; }

.section-header-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
}
.section-header-row h3 { margin: 0; color: #ddd; }

/* ─── Preview toggle ─────────────────────────────────────── */
.preview-toggle {
  background: rgba(140,120,255,0.12);
  color: var(--accent-light);
  border: 1px solid var(--accent-base);
  padding: 0.35rem 0.9rem;
  border-radius: 20px;
  font-size: 0.85rem;
  cursor: pointer;
  transition: background 0.2s;
  white-space: nowrap;
}
.preview-toggle:hover { background: rgba(140,120,255,0.22); }

.markdown-preview {
  background: var(--bg-lighter);
  border: 1px solid var(--bg-lighter);
  color: #ddd;
  padding: 0.7rem;
  border-radius: 6px;
  font-family: inherit;
  min-height: 160px;
  line-height: 1.6;
}
.markdown-preview :deep(h1),
.markdown-preview :deep(h2),
.markdown-preview :deep(h3) { color: var(--accent-light); }
.markdown-preview :deep(a) { color: var(--accent-light); }
.markdown-preview :deep(code) { background: #2a2a3a; padding: 0.1rem 0.3rem; border-radius: 3px; }

/* ─── List toolbar ───────────────────────────────────────── */
.list-toolbar {
  display: flex;
  align-items: center;
  gap: 0.8rem;
  margin-bottom: 1rem;
  flex-wrap: wrap;
}

.search-input {
  flex: 1;
  min-width: 160px;
  background: var(--bg-lighter);
  border: 1px solid var(--bg-lighter);
  color: #fff;
  padding: 0.5rem 0.8rem;
  border-radius: 20px;
  font-size: 0.9rem;
  font-family: inherit;
  outline: none;
  transition: border-color 0.2s;
}
.search-input:focus { border-color: var(--accent-base); }
.search-input::placeholder { color: #666; }

.commission-search {
  display: block;
  width: 100%;
  box-sizing: border-box;
  margin-bottom: 1rem;
}

.view-toggle {
  display: flex;
  gap: 0.3rem;
  flex-shrink: 0;
}
.view-toggle button {
  background: rgba(255,255,255,0.05);
  color: #888;
  border: 1px solid transparent;
  border-radius: 6px;
  padding: 0.4rem 0.7rem;
  font-size: 0.82rem;
  cursor: pointer;
  transition: all 0.15s;
}
.view-toggle button.active {
  background: rgba(140,120,255,0.18);
  color: var(--accent-light);
  border-color: var(--accent-base);
}
.view-toggle button:hover:not(.active) { background: rgba(255,255,255,0.1); color: #ccc; }

/* ─── Art grid ───────────────────────────────────────────── */
.art-grid-admin {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
  gap: 0.8rem;
  margin-bottom: 1rem;
}

.art-grid-card {
  border-radius: 8px;
  overflow: hidden;
  background: var(--bg-panel);
  border: 1px solid #444;
  display: flex;
  flex-direction: column;
}

.art-grid-img-wrap {
  position: relative;
  aspect-ratio: 1;
  cursor: pointer;
  overflow: hidden;
  background: var(--bg-lighter);
}
.art-grid-img-wrap img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
  transition: transform 0.2s;
}
.art-grid-img-wrap:hover img { transform: scale(1.04); }

.art-grid-overlay {
  position: absolute;
  inset: 0;
  background: rgba(0,0,0,0.72);
  opacity: 0;
  transition: opacity 0.2s;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  gap: 0.2rem;
  padding: 0.6rem;
  text-align: left;
}
.art-grid-img-wrap:hover .art-grid-overlay { opacity: 1; }

.grid-overlay-title {
  color: #fff;
  font-size: 0.78rem;
  font-weight: bold;
  word-break: break-word;
  line-height: 1.3;
}
.grid-overlay-caption {
  color: #ccc;
  font-size: 0.72rem;
  word-break: break-word;
  line-height: 1.2;
}
.grid-overlay-meta {
  color: #aaaaff;
  font-size: 0.68rem;
}
.grid-overlay-tags {
  color: #888;
  font-size: 0.68rem;
  word-break: break-word;
}

.art-grid-card-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0.35rem 0.5rem;
  gap: 0.4rem;
  border-top: 1px solid #333;
  min-height: 32px;
}
.grid-card-title {
  color: #aaa;
  font-size: 0.75rem;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  flex: 1;
}

.delete-btn-sm {
  background: rgba(180,30,30,0.8);
  border: none;
  border-radius: 5px;
  padding: 0.25rem 0.5rem;
  font-size: 0.85rem;
  cursor: pointer;
  transition: background 0.15s;
}
.delete-btn-sm:hover { background: rgba(220,40,40,0.9); }

/* ─── Lists ─────────────────────────────────────────────── */
.list-section { border-top: 1px solid var(--accent-base); padding-top: 2rem; }
.list-section h3 { margin: 0 0 1rem; color: #ddd; }

.list-item {
  display: flex; align-items: center; gap: 1rem;
  background: var(--bg-panel); border: 1px solid var(--accent-base); border-radius: 8px;
  padding: 0.8rem 1rem; margin-bottom: 0.8rem;
}
.art-list-item { align-items: flex-start; }

.thumb {
  width: 70px; height: 70px; object-fit: cover;
  border-radius: 4px; flex-shrink: 0; background: var(--bg-lighter);
}

.list-item-info {
  flex: 1; display: flex; flex-direction: column; gap: 0.25rem; min-width: 0;
}
.list-item-title { color: #ddd; font-weight: bold; font-size: 0.95rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.list-item-meta { font-size: 0.78rem; color: #888; }
.content-preview { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

.delete-btn {
  background: #5a1f1f; color: #ffaaaa; border: 1px solid #7a2f2f;
  padding: 0.4rem 0.8rem; border-radius: 6px; cursor: pointer;
  font-size: 0.85rem; white-space: nowrap; flex-shrink: 0;
  transition: background 0.2s;
}
.delete-btn:hover { background: #8a2f2f; }

.error-msg { color: #ff8888; }
.item-btns {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
  flex-shrink: 0;
}

.edit-btn {
  background: #2a2a4a;
  border: 1px solid #44448a;
  padding: 0.4rem 0.6rem;
  border-radius: 6px;
  cursor: pointer;
  font-size: 1rem;
  line-height: 1;
  transition: background 0.2s;
}
.edit-btn:hover { background: #3a3a7a; }

.edit-input {
  background: var(--bg-panel);
  border: 1px solid #666;
  color: #fff;
  padding: 0.4rem 0.6rem;
  border-radius: 4px;
  font-size: 0.85rem;
  width: 100%;
  box-sizing: border-box;
}

.tag-ac-wrap {
  position: relative;
  width: 100%;
}

.tag-ac-dropdown {
  position: absolute;
  top: 100%;
  left: 0;
  right: 0;
  background: #2a2a3a;
  border: 1px solid var(--accent-base);
  border-top: none;
  border-radius: 0 0 6px 6px;
  z-index: 200;
  max-height: 200px;
  overflow-y: auto;
}

.tag-ac-item {
  padding: 0.38rem 0.75rem;
  color: var(--accent-light);
  font-size: 0.85rem;
  cursor: pointer;
  transition: background 0.1s;
}
.tag-ac-item:hover {
  background: #3a3a5a;
  color: #fff;
}

.edit-actions { display: flex; gap: 0.5rem; margin-top: 0.2rem; }

.save-btn {
  background: #2a4a2a; color: #aaffaa;
  border: 1px solid #3a7a3a;
  padding: 0.35rem 0.8rem; border-radius: 5px;
  cursor: pointer; font-size: 0.85rem;
  transition: background 0.2s;
}
.save-btn:hover { background: #3a7a3a; }

.cancel-btn {
  background: #3a3a3a; color: var(--accent-light);
  border: 1px solid var(--bg-lighter);
  padding: 0.35rem 0.8rem; border-radius: 5px;
  cursor: pointer; font-size: 0.85rem;
  transition: background 0.2s;
}
.upload-section { margin-bottom: 2.5rem; }
.upload-section h3 { margin: 0 0 1.2rem; color: #ddd; }

.staging-area { margin-top: 1.2rem; border: 1px solid var(--accent-base); border-radius: 8px; overflow: hidden; }

.staging-header {
  display: flex; align-items: center; justify-content: space-between;
  padding: 0.8rem 1rem; background: var(--bg-panel); border-bottom: 1px solid var(--accent-base);
}
.staging-count { color: var(--accent-light); font-size: 0.9rem; }

.staged-item {
  display: flex; align-items: flex-start; gap: 1rem;
  padding: 0.8rem 1rem; border-bottom: 1px solid var(--bg-lighter);
}
.staged-item:last-child { border-bottom: none; }

.staged-thumb {
  width: 80px; height: 80px; object-fit: cover;
  border-radius: 4px; flex-shrink: 0; background: var(--bg-lighter);
}

.staged-info {
  flex: 1; display: flex; flex-direction: column; gap: 0.4rem; min-width: 0;
}
.staged-filename { font-size: 0.8rem; color: #888; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.staged-error { font-size: 0.78rem; color: #ff8888; }

.staged-status {
  display: flex; flex-direction: column; align-items: flex-end;
  gap: 0.4rem; flex-shrink: 0;
}

.status-badge {
  font-size: 0.78rem; padding: 0.2rem 0.5rem;
  border-radius: 4px; white-space: nowrap;
}
.status-pending   { background: var(--bg-panel); color: var(--accent-light); }
.status-watermarking { background: #2a2a4a; color: var(--accent-light); }
.status-uploading { background: #2a3a2a; color: #88ff88; }
.status-done      { background: #1a3a1a; color: #44ff44; }
.status-error     { background: #3a1a1a; color: #ff8888; }

/* ─── Commissions Tab ───────────────────────────────── */
.commissions-toolbar {
  display: flex; justify-content: space-between; align-items: center;
  margin-bottom: 1rem; flex-wrap: wrap; gap: 1rem;
}
.commissions-toolbar h3 { margin: 0; color: #ddd; }

.filter-bar {
  display: flex; align-items: center; gap: 0.6rem;
}
.filter-bar label { color: var(--accent-light); font-size: 0.9rem; }
.filter-bar select {
  background: var(--bg-lighter); border: 1px solid var(--bg-lighter); color: #fff;
  padding: 0.4rem 0.6rem; border-radius: 6px;
}

.refresh-btn {
  background: #2a2a4a; border: 1px solid #44448a; color: var(--accent-light);
  padding: 0.4rem 0.8rem; border-radius: 6px; cursor: pointer;
  font-size: 0.85rem; transition: background 0.2s;
}
.refresh-btn:hover { background: #3a3a7a; }
.refresh-btn:disabled { opacity: 0.5; cursor: not-allowed; }

.commissions-list { display: flex; flex-direction: column; gap: 0.6rem; }

.commission-card {
  background: var(--bg-panel); border: 1px solid var(--accent-base);
  border-radius: 8px; overflow: hidden;
}

.commission-header {
  display: flex; align-items: center; justify-content: space-between;
  padding: 0.8rem 1rem; cursor: pointer; transition: background 0.15s;
}
.commission-header:hover { background: var(--bg-lighter); }

.commission-summary {
  display: flex; align-items: center; gap: 0.8rem; flex-wrap: wrap;
  flex: 1; min-width: 0;
}

.commission-header-right {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  flex-shrink: 0;
}

.commission-badge {
  font-size: 0.75rem; font-weight: bold; padding: 0.2rem 0.6rem;
  border-radius: 4px; border: 1px solid; white-space: nowrap;
}

.commission-name { color: #ddd; font-weight: bold; font-size: 0.95rem; }
.commission-type-label { color: #888; font-size: 0.85rem; }
.commission-date { color: #666; font-size: 0.8rem; }

/* ─── Quick action buttons ───────────────────────────── */
.commission-quick-actions {
  display: flex;
  gap: 0.3rem;
  align-items: center;
}

.qa-btn {
  font-size: 0.75rem;
  font-weight: bold;
  padding: 0.25rem 0.55rem;
  border-radius: 12px;
  border: 1px solid;
  cursor: pointer;
  transition: background 0.15s, opacity 0.15s;
  white-space: nowrap;
}
.qa-btn:disabled { opacity: 0.4; cursor: not-allowed; }

.qa-btn.accept {
  background: rgba(40,160,40,0.18);
  color: #5ddd5d;
  border-color: rgba(40,160,40,0.4);
}
.qa-btn.accept:hover:not(:disabled) { background: rgba(40,160,40,0.3); }

/* Confirmation buttons */
.qa-confirm-label {
  font-size: 0.75rem;
  font-weight: bold;
  white-space: nowrap;
}
.qa-confirm-label.accept { color: #5ddd5d; }
.qa-confirm-label.deny   { color: #ff7777; }

.qa-btn.confirm-accept {
  background: rgba(40,160,40,0.25);
  color: #5ddd5d;
  border-color: rgba(40,160,40,0.6);
}
.qa-btn.confirm-accept:hover:not(:disabled) { background: rgba(40,160,40,0.4); }

.qa-btn.confirm-deny {
  background: rgba(200,40,40,0.25);
  color: #ff7777;
  border-color: rgba(200,40,40,0.6);
}
.qa-btn.confirm-deny:hover:not(:disabled) { background: rgba(200,40,40,0.4); }

.qa-btn.confirm-cancel {
  background: transparent;
  color: #888;
  border-color: #444;
}
.qa-btn.confirm-cancel:hover { color: #ccc; border-color: #666; }

.qa-divider {
  color: #444;
  margin: 0 0.15rem;
  user-select: none;
}

.qa-btn.decline {
  background: transparent;
  color: #888;
  border-color: #444;
}
.qa-btn.decline:hover:not(:disabled) { color: #ff7777; border-color: rgba(200,40,40,0.5); background: rgba(200,40,40,0.12); }


.qa-btn.undo {
  background: transparent;
  color: #aaa;
  border-color: #444;
  margin-left: 0.3rem;
  font-size: 0.7rem;
}
.qa-btn.undo:hover:not(:disabled) { color: #fff; border-color: #888; background: rgba(255,255,255,0.06); }

.qa-btn.progress {
  background: rgba(40,100,220,0.18);
  color: #6699ff;
  border-color: rgba(40,100,220,0.4);
}
.qa-btn.progress:hover:not(:disabled) { background: rgba(40,100,220,0.3); }

.qa-btn.complete {
  background: rgba(140,80,240,0.18);
  color: #cc88ff;
  border-color: rgba(140,80,240,0.4);
}
.qa-btn.complete:hover:not(:disabled) { background: rgba(140,80,240,0.3); }

.expand-arrow {
  color: #666; font-size: 1rem; transition: transform 0.2s;
}
.expand-arrow.expanded { transform: rotate(90deg); }

.commission-details {
  border-top: 1px solid var(--accent-base); padding: 1rem;
}

.detail-grid {
  display: flex; flex-direction: column; gap: 0.1rem; margin-bottom: 1.2rem;
}

.detail-row {
  display: flex; gap: 1rem; padding: 0.4rem 0;
  border-bottom: 1px solid var(--bg-lighter);
  align-items: center;
  flex-wrap: wrap;
}
.detail-row:last-child { border-bottom: none; }

.detail-label {
  color: #888; font-size: 0.82rem; min-width: 90px; flex-shrink: 0;
}
.detail-value {
  color: #ddd; font-size: 0.9rem; word-break: break-word; flex: 1;
}
.email-value { color: var(--accent-light); }
.desc-value { white-space: pre-wrap; }

/* ─── Email copy + reply ─────────────────────────────── */
.email-actions {
  display: flex;
  gap: 0.4rem;
  align-items: center;
  flex-shrink: 0;
}

.copy-btn {
  background: rgba(140,120,255,0.12);
  color: var(--accent-light);
  border: 1px solid var(--accent-base);
  padding: 0.2rem 0.55rem;
  border-radius: 10px;
  font-size: 0.75rem;
  cursor: pointer;
  transition: background 0.15s;
  white-space: nowrap;
}
.copy-btn:hover { background: rgba(140,120,255,0.22); }

.reply-btn {
  background: rgba(40,100,220,0.12);
  color: #6699ff;
  border: 1px solid rgba(40,100,220,0.35);
  padding: 0.2rem 0.55rem;
  border-radius: 10px;
  font-size: 0.75rem;
  cursor: pointer;
  text-decoration: none;
  transition: background 0.15s;
  white-space: nowrap;
}
.reply-btn:hover { background: rgba(40,100,220,0.22); }

.ref-link {
  display: block; color: #88aaff; font-size: 0.85rem;
  text-decoration: none; word-break: break-all;
}
.ref-link:hover { text-decoration: underline; }

.admin-controls {
  background: var(--bg-panel); border: 1px solid var(--accent-base); border-radius: 6px;
  padding: 1rem; display: flex; flex-direction: column; gap: 0.8rem;
}

.control-row {
  display: flex; flex-direction: column; gap: 0.3rem;
}
.control-row label { color: #bbb; font-weight: bold; font-size: 0.85rem; }
.control-row select,
.control-row textarea {
  background: var(--bg-lighter); border: 1px solid var(--bg-lighter); color: #fff;
  padding: 0.5rem; border-radius: 6px; font-family: inherit;
}

.commission-save { align-self: flex-start; }

.empty-msg { color: #888; padding: 1rem 0; }

/* ─── Reference Image Thumbnails ─────────────────────────── */
.ref-images {
  display: flex; flex-wrap: wrap; gap: 0.6rem;
  align-items: flex-end; margin-top: 0.3rem;
}

.ref-thumb {
  width: clamp(60px, 15vw, 80px);
  height: clamp(60px, 15vw, 80px);
  object-fit: cover;
  border-radius: 6px; border: 2px solid var(--bg-lighter);
  cursor: pointer; transition: border-color 0.15s, transform 0.15s;
  background: var(--bg-lighter);
}
.ref-thumb:hover { border-color: var(--accent-light); transform: scale(1.05); }

.download-all-btn {
  background: #2a2a4a; color: var(--accent-light);
  border: 1px solid #44448a; border-radius: 6px;
  padding: 0.4rem 0.8rem; font-size: 0.82rem;
  cursor: pointer; transition: background 0.2s; white-space: nowrap;
}
.download-all-btn:hover { background: #3a3a7a; }

/* ─── Lightbox ───────────────────────────────────────────── */
.lightbox-overlay {
  position: fixed; inset: 0; z-index: 9999;
  background: rgba(0,0,0,0.92);
  display: flex; align-items: center; justify-content: center;
  gap: 1rem;
}

.lightbox-img-wrap {
  display: flex; flex-direction: column; align-items: center; gap: 0.8rem;
  max-width: 85vw; max-height: 90vh;
}

.lightbox-img {
  max-width: 80vw; max-height: 80vh;
  object-fit: contain; border-radius: 6px;
  box-shadow: 0 0 40px rgba(0,0,0,0.8);
}

.lightbox-counter {
  color: var(--accent-light); font-size: 0.85rem;
}

.lightbox-close {
  position: fixed; top: 1.2rem; right: 1.5rem;
  background: var(--bg-lighter); color: #fff; border: none;
  border-radius: 50%; width: 40px; height: 40px;
  font-size: 1.2rem; cursor: pointer;
  display: flex; align-items: center; justify-content: center;
  transition: background 0.2s; z-index: 10000;
}
.lightbox-close:hover { background: var(--bg-lighter); }

.lightbox-nav {
  background: rgba(255,255,255,0.1); color: #fff; border: none;
  border-radius: 50%; width: 48px; height: 48px;
  font-size: 2rem; cursor: pointer; transition: background 0.2s;
  display: flex; align-items: center; justify-content: center;
  flex-shrink: 0;
}
.lightbox-nav:hover:not(:disabled) { background: rgba(255,255,255,0.2); }
.lightbox-nav:disabled { opacity: 0.2; cursor: default; }

.lightbox-download-btn {
  background: #2a2a4a; color: var(--accent-light);
  border: 1px solid #44448a; border-radius: 6px;
  padding: 0.5rem 1.2rem; font-size: 0.9rem;
  text-decoration: none; transition: background 0.2s;
}
.lightbox-download-btn:hover { background: #3a3a7a; }

/* ─── Blog Edit Form ─────────────────────────────────────── */
.blog-list-item { align-items: flex-start; flex-wrap: wrap; }

.blog-edit-form {
  width: 100%; display: flex; flex-direction: column; gap: 0.6rem;
  padding: 0.4rem 0;
}

.edit-textarea {
  background: var(--bg-panel); border: 1px solid #666; color: #fff;
  padding: 0.5rem 0.7rem; border-radius: 4px;
  font-size: 0.88rem; font-family: inherit;
  width: 100%; box-sizing: border-box; resize: vertical;
}

/* ─── Responsive ─────────────────────────────────────────── */
@media (max-width: 900px) {
  .admin-dashboard {
    margin-top: 230px;
    border-radius: 0;
  }
}

@media (max-width: 600px) {
  .admin-dashboard {
    margin-top: 200px;
  }

  .admin-header {
    flex-direction: column;
    align-items: flex-start;
    gap: 1rem;
    padding: 1.2rem;
  }

  .admin-content {
    padding: 1rem;
  }

  .passcode-bar {
    flex-direction: column;
    align-items: flex-start;
  }

  .list-item {
    flex-wrap: wrap;
  }

  .item-btns {
    flex-direction: row;
    width: 100%;
    justify-content: flex-end;
  }

  .staged-item {
    flex-wrap: wrap;
  }

  .staged-status {
    flex-direction: row;
    align-items: center;
    width: 100%;
    justify-content: space-between;
  }

  .staging-header {
    flex-direction: column;
    align-items: flex-start;
    gap: 0.6rem;
  }

  .submit-btn {
    align-self: stretch;
    text-align: center;
  }

  .commissions-toolbar {
    flex-direction: column;
    align-items: flex-start;
  }

  .commission-quick-actions {
    flex-wrap: wrap;
  }

  .art-grid-admin {
    grid-template-columns: repeat(auto-fill, minmax(110px, 1fr));
  }

  .list-toolbar {
    flex-direction: column;
    align-items: stretch;
  }

  .view-toggle {
    align-self: flex-end;
  }
}
</style>
