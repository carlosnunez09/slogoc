<script setup>
import { ref, onMounted } from 'vue';

const activeTab = ref('art'); // 'art' or 'blog'
const apiPasscode = ref('');

// ─── Art Upload State ───────────────────────────────────────────────────────
const artFile = ref(null);
const artPreviewUrl = ref(null);
const artCaption = ref('');
const artTagsInput = ref('');
const uploadingArt = ref(false);

// ─── Art List State ─────────────────────────────────────────────────────────
const artList = ref([]);
const loadingArt = ref(false);
const artError = ref('');

// ─── Blog State ─────────────────────────────────────────────────────────────
const blogTitle = ref('');
const blogContent = ref('');
const postingBlog = ref(false);
const blogList = ref([]);
const loadingBlog = ref(false);
const blogError = ref('');

// ─── Load existing data ──────────────────────────────────────────────────────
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

onMounted(() => {
  loadArtList();
  loadBlogList();
});

// ─── File preview ────────────────────────────────────────────────────────────
const handleArtFileChange = (e) => {
  const file = e.target.files[0];
  artFile.value = file;
  if (file) {
    artPreviewUrl.value = URL.createObjectURL(file);
  } else {
    artPreviewUrl.value = null;
  }
};

// ─── Watermark ───────────────────────────────────────────────────────────────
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

        const boxWidth = Math.floor(img.width * 0.4);
        const boxHeight = Math.floor(img.height * 0.1);
        const startX = Math.floor((img.width - boxWidth) / 2);
        const startY = Math.floor((img.height - boxHeight) / 2);

        const imageData = ctx.getImageData(0, 0, img.width, img.height);
        const data = imageData.data;

        for (let y = startY; y < startY + boxHeight; y++) {
          for (let x = startX; x < startX + boxWidth; x++) {
            const idx = (y * img.width + x) * 4;
            if ((x + y) % 10 < 5) {
              data[idx]   = Math.max(0, data[idx]   - 60);
              data[idx+1] = Math.max(0, data[idx+1] - 60);
              data[idx+2] = Math.max(0, data[idx+2] - 60);
            }
          }
        }
        ctx.putImageData(imageData, 0, 0);
        canvas.toBlob((blob) => {
          if (!blob) return reject(new Error('Canvas export failed'));
          resolve(blob);
        }, file.type);
      };
      img.onerror = reject;
      img.src = e.target.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
};

// ─── Upload Art ──────────────────────────────────────────────────────────────
const handleArtSubmit = async () => {
  if (!artFile.value) return alert('Please select an image');
  uploadingArt.value = true;
  try {
    const formData = new FormData();
    const watermarkedBlob = await applyWatermark(artFile.value);
    formData.append('image', watermarkedBlob, artFile.value.name);
    formData.append('caption', artCaption.value);
    const tagsArray = artTagsInput.value.split(',').map(t => t.trim()).filter(t => t.length > 0);
    formData.append('tags', JSON.stringify(tagsArray));

    const res = await fetch('/api/upload', {
      method: 'POST',
      headers: { 'x-admin-passcode': apiPasscode.value },
      body: formData
    });
    if (!res.ok) throw new Error(await res.text());
    alert('Artwork uploaded!');
    artFile.value = null;
    artPreviewUrl.value = null;
    artCaption.value = '';
    artTagsInput.value = '';
    await loadArtList();
  } catch (e) {
    alert('Upload failed: ' + e.message);
  } finally {
    uploadingArt.value = false;
  }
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
</script>

<template>
  <div class="admin-dashboard">
    <div class="admin-header">
      <h2>Slogoc Admin Dashboard</h2>
      <div class="admin-tabs">
        <button :class="{ active: activeTab === 'art' }" @click="activeTab = 'art'">Art</button>
        <button :class="{ active: activeTab === 'blog' }" @click="activeTab = 'blog'">Blog</button>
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

        <!-- Upload form -->
        <form class="admin-form" @submit.prevent="handleArtSubmit">
          <h3>Upload New Artwork</h3>

          <div class="form-group">
            <label>Image File *</label>
            <input type="file" accept="image/png, image/jpeg, image/webp" @change="handleArtFileChange" required />
          </div>

          <!-- Preview -->
          <div v-if="artPreviewUrl" class="preview-box">
            <img :src="artPreviewUrl" alt="Preview" />
            <span class="preview-label">Preview (watermark applied on upload)</span>
          </div>

          <div class="form-group">
            <label>Caption (Optional)</label>
            <input type="text" v-model="artCaption" placeholder="Title or short description..." />
          </div>

          <div class="form-group">
            <label>Tags (Comma separated)</label>
            <input type="text" v-model="artTagsInput" placeholder="e.g. 2026, Comics, D&D" />
          </div>

          <button type="submit" class="submit-btn" :disabled="uploadingArt">
            {{ uploadingArt ? 'Uploading & Watermarking...' : 'Publish Artwork' }}
          </button>
        </form>

        <!-- Existing artworks -->
        <div class="list-section">
          <h3>Existing Artworks ({{ artList.length }})</h3>
          <div v-if="loadingArt">Loading...</div>
          <div v-else-if="artError" class="error-msg">{{ artError }}</div>
          <div v-else-if="artList.length === 0" class="empty-msg">No artworks yet.</div>
          <div v-else class="art-list">
            <div v-for="art in artList" :key="art.id" class="list-item art-list-item">
              <img :src="art.url" :alt="art.caption" class="thumb" />
              <div class="list-item-info">
                <span class="list-item-title">{{ art.caption || '(no caption)' }}</span>
                <span class="list-item-meta">ID: {{ art.id }} · {{ art.tags?.join(', ') || 'no tags' }}</span>
                <span class="list-item-meta">{{ art.filename }}</span>
              </div>
              <button class="delete-btn" @click="deleteArt(art.id)">Delete</button>
            </div>
          </div>
        </div>
      </div>

      <!-- ═══ BLOG TAB ══════════════════════════════════════════════════════ -->
      <div v-if="activeTab === 'blog'">

        <!-- New post form -->
        <form class="admin-form" @submit.prevent="handleBlogSubmit">
          <h3>New Blog Post</h3>

          <div class="form-group">
            <label>Title *</label>
            <input type="text" v-model="blogTitle" placeholder="Announcement title..." required />
          </div>

          <div class="form-group">
            <label>Body Content * (Markdown supported)</label>
            <textarea v-model="blogContent" rows="8" placeholder="Write your post here... Supports **bold**, *italic*, [links](url), lists, etc." required></textarea>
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
            <div v-for="post in blogList" :key="post.id" class="list-item">
              <div class="list-item-info">
                <span class="list-item-title">{{ post.title }}</span>
                <span class="list-item-meta">ID: {{ post.id }} · {{ new Date(post.created_at).toLocaleDateString() }}</span>
                <span class="list-item-meta content-preview">{{ post.content.slice(0, 100) }}{{ post.content.length > 100 ? '…' : '' }}</span>
              </div>
              <button class="delete-btn" @click="deleteBlog(post.id)">Delete</button>
            </div>
          </div>
        </div>
      </div>

    </div>
  </div>
</template>

<style scoped>
.admin-dashboard {
  max-width: 900px;
  margin: 180px auto 4rem;
  background: #1e1e1e;
  border-radius: 12px;
  overflow: hidden;
  box-shadow: 0 10px 30px rgba(0,0,0,0.5);
}

.admin-header {
  background: #252525;
  padding: 2rem;
  border-bottom: 1px solid #444;
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.admin-header h2 { margin: 0; color: #fff; }

.admin-tabs { display: flex; gap: 1rem; }
.admin-tabs button {
  background: transparent; color: #aaa;
  border: none; border-bottom: 2px solid transparent;
  padding: 0.5rem 1rem; font-size: 1rem; font-weight: bold;
  cursor: pointer; transition: all 0.2s;
}
.admin-tabs button.active { color: #aaaaff; border-bottom-color: #aaaaff; }
.admin-tabs button:hover:not(.active) { color: #fff; }

.admin-content { padding: 2rem; }

.passcode-bar {
  display: flex; align-items: center; gap: 1rem;
  padding-bottom: 1.5rem; border-bottom: 1px solid #444; margin-bottom: 2rem;
}
.passcode-bar label { color: #bbb; font-weight: bold; white-space: nowrap; }
.passcode-bar input {
  background: #333; border: 1px solid #555; color: #fff;
  padding: 0.5rem 0.8rem; border-radius: 6px; width: 260px;
}

.admin-form { display: flex; flex-direction: column; gap: 1.2rem; margin-bottom: 2.5rem; }
.admin-form h3 { margin: 0; color: #ddd; }

.form-group { display: flex; flex-direction: column; gap: 0.4rem; }
.form-group label { color: #bbb; font-weight: bold; font-size: 0.9rem; }
.form-group input[type="text"],
.form-group textarea {
  background: #333; border: 1px solid #555; color: #fff;
  padding: 0.7rem; border-radius: 6px; font-family: inherit;
}
.form-group input[type="file"] {
  background: #333; padding: 0.8rem; border-radius: 6px;
  border: 1px dashed #666; color: #fff; cursor: pointer;
}

.preview-box {
  display: flex; flex-direction: column; gap: 0.4rem;
}
.preview-box img {
  max-height: 220px; max-width: 100%; border-radius: 6px;
  object-fit: contain; border: 1px solid #444; background: #222;
}
.preview-label { font-size: 0.8rem; color: #888; }

.submit-btn {
  background: #aaaaff; color: #111; border: none;
  padding: 0.8rem 1.5rem; border-radius: 6px;
  font-size: 1rem; font-weight: bold; cursor: pointer;
  align-self: flex-start; transition: background 0.2s;
}
.submit-btn:hover { background: #8888ff; }
.submit-btn:disabled { background: #555; color: #888; cursor: not-allowed; }

/* ─── Lists ─────────────────────────────────────────────── */
.list-section { border-top: 1px solid #444; padding-top: 2rem; }
.list-section h3 { margin: 0 0 1rem; color: #ddd; }

.list-item {
  display: flex; align-items: center; gap: 1rem;
  background: #2a2a2a; border: 1px solid #444; border-radius: 8px;
  padding: 0.8rem 1rem; margin-bottom: 0.8rem;
}
.art-list-item { align-items: flex-start; }

.thumb {
  width: 70px; height: 70px; object-fit: cover;
  border-radius: 4px; flex-shrink: 0; background: #333;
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
.empty-msg { color: #888; }
</style>
