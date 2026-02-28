<script setup>
import { ref } from 'vue';

const activeTab = ref('art'); // 'art' or 'blog'
const apiPasscode = ref('');

// Art Upload State
const artFile = ref(null);
const artCaption = ref('');
const artTagsInput = ref('');
const uploadingArt = ref(false);

// Blog Post State
const blogTitle = ref('');
const blogContent = ref('');
const postingBlog = ref(false);

const handleArtFileChange = (e) => {
  artFile.value = e.target.files[0];
};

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

        // Calculate watermark box in the center
        const boxWidth = Math.floor(img.width * 0.4);
        const boxHeight = Math.floor(img.height * 0.1);
        const startX = Math.floor((img.width - boxWidth) / 2);
        const startY = Math.floor((img.height - boxHeight) / 2);

        const imageData = ctx.getImageData(0, 0, img.width, img.height);
        const data = imageData.data;

        // Draw translucent checkered bar directly into pixel buffer
        for (let y = startY; y < startY + boxHeight; y++) {
          for (let x = startX; x < startX + boxWidth; x++) {
            const idx = (y * img.width + x) * 4;
            if ((x + y) % 10 < 5) {
              data[idx] = Math.max(0, data[idx] - 60);       // R
              data[idx+1] = Math.max(0, data[idx + 1] - 60); // G
              data[idx+2] = Math.max(0, data[idx + 2] - 60); // B
            }
          }
        }
        ctx.putImageData(imageData, 0, 0);

        // Export as Blob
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

const handleArtSubmit = async () => {
  if (!artFile.value) return alert('Please select an image');
  
  uploadingArt.value = true;
  
  try {
    const formData = new FormData();
    const watermarkedBlob = await applyWatermark(artFile.value);
    formData.append('image', watermarkedBlob, artFile.value.name);
    formData.append('caption', artCaption.value);
    
    // Process comma-separated tags into JSON array string
    const tagsArray = artTagsInput.value
      .split(',')
      .map(t => t.trim())
      .filter(t => t.length > 0);
    
    formData.append('tags', JSON.stringify(tagsArray));

    const res = await fetch('/api/upload', {
      method: 'POST',
      headers: {
        'x-admin-passcode': apiPasscode.value
      },
      body: formData
    });

    if (!res.ok) throw new Error(await res.text());

    alert('Artwork uploaded successfully!');
    // Reset form
    artFile.value = null;
    artCaption.value = '';
    artTagsInput.value = '';
  } catch (e) {
    alert('Upload failed: ' + e.message);
  } finally {
    uploadingArt.value = false;
  }
};

const handleBlogSubmit = async () => {
  if (!blogTitle.value || !blogContent.value) return alert('Title and content required');
  
  postingBlog.value = true;
  
  try {
    const res = await fetch('/api/blog', {
      method: 'POST',
      headers: { 
        'Content-Type': 'application/json',
        'x-admin-passcode': apiPasscode.value
      },
      body: JSON.stringify({
        title: blogTitle.value,
        content: blogContent.value
      })
    });

    if (!res.ok) throw new Error(await res.text());

    alert('Blog post published!');
    // Reset form
    blogTitle.value = '';
    blogContent.value = '';
  } catch (e) {
    alert('Post failed: ' + e.message);
  } finally {
    postingBlog.value = false;
  }
};
</script>

<template>
  <div class="admin-dashboard">
    <div class="admin-header">
      <h2>Slogoc Admin Dashboard</h2>
      <div class="admin-tabs">
        <button 
          :class="{ active: activeTab === 'art' }" 
          @click="activeTab = 'art'">Upload Art
        </button>
        <button 
          :class="{ active: activeTab === 'blog' }" 
          @click="activeTab = 'blog'">Write Blog Post
        </button>
      </div>
    </div>

    <div class="admin-content">
      
      <!-- AUTHENTICATION BAR -->
      <div class="form-group passcode-group" style="padding-bottom: 2rem; border-bottom: 1px solid #444; margin-bottom: 2rem;">
        <label>Admin Passcode *</label>
        <input type="password" v-model="apiPasscode" placeholder="Enter API Passcode" required style="max-width: 300px;" />
      </div>

      <!-- ART UPLOAD FORM -->
      <form v-if="activeTab === 'art'" class="admin-form" @submit.prevent="handleArtSubmit">
        <h3>Upload New Artwork</h3>
        
        <div class="form-group">
          <label>Image File *</label>
          <input type="file" accept="image/png, image/jpeg, image/webp" @change="handleArtFileChange" required />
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

      <!-- BLOG POST FORM -->
      <form v-if="activeTab === 'blog'" class="admin-form" @submit.prevent="handleBlogSubmit">
        <h3>New Blog Post</h3>
        
        <div class="form-group">
          <label>Title *</label>
          <input type="text" v-model="blogTitle" placeholder="Announcement title..." required />
        </div>

        <div class="form-group">
          <label>Body Content * (Markdown/HTML supported)</label>
          <textarea v-model="blogContent" rows="10" placeholder="Write your post here..." required></textarea>
        </div>

        <button type="submit" class="submit-btn" :disabled="postingBlog">
          {{ postingBlog ? 'Publishing...' : 'Publish Post' }}
        </button>
      </form>

    </div>
  </div>
</template>

<style scoped>
.admin-dashboard {
  max-width: 800px;
  margin: 100px auto;
  background: #1e1e1e;
  border-radius: 12px;
  overflow: hidden;
  box-shadow: 0 10px 30px rgba(0,0,0,0.5);
}

.admin-header {
  background: #252525;
  padding: 2rem;
  border-bottom: 1px solid #444;
}

.admin-header h2 {
  margin-top: 0;
  border: none;
  font-family: inherit;
  color: #fff;
}

.admin-tabs {
  display: flex;
  gap: 1rem;
  margin-top: 1.5rem;
}

.admin-tabs button {
  background: transparent;
  color: #aaa;
  border: none;
  border-bottom: 2px solid transparent;
  padding: 0.5rem 1rem;
  font-size: 1.1rem;
  font-weight: bold;
  cursor: pointer;
  transition: all 0.2s;
}

.admin-tabs button.active {
  color: #aaaaff;
  border-bottom-color: #aaaaff;
}

.admin-tabs button:hover:not(.active) {
  color: #fff;
}

.admin-content {
  padding: 2rem;
}

.admin-form {
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
}

.admin-form h3 {
  margin-top: 0;
  color: #ddd;
}

.form-group {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.form-group label {
  font-weight: bold;
  color: #bbb;
  font-size: 0.9rem;
}

.form-group input[type="text"],
.form-group textarea {
  width: 100%;
  background: #333;
  border: 1px solid #555;
  padding: 0.8rem;
  border-radius: 6px;
  color: #fff;
  font-family: inherit;
}

.form-group input[type="file"] {
  background: #333;
  padding: 1rem;
  border-radius: 6px;
  border: 1px dashed #666;
  color: #fff;
  cursor: pointer;
}

.submit-btn {
  background: #aaaaff;
  color: #111;
  border: none;
  padding: 1rem;
  border-radius: 6px;
  font-size: 1.1rem;
  font-weight: bold;
  cursor: pointer;
  margin-top: 1rem;
  transition: background 0.2s;
}

.submit-btn:hover {
  background: #8888ff;
}

.submit-btn:disabled {
  background: #555;
  color: #888;
  cursor: not-allowed;
}
</style>
