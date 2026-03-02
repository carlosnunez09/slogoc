<script setup>
import { useRoute } from 'vue-router';

const route = useRoute();
// Optional: If we pass a status prop via route meta or router push, use it. Default to 404.
const status = route.meta.status || 404;

const catImageUrl = `https://http.cat/${status}`;
</script>

<template>
  <div class="error-page">
    <div class="error-container">
      <h1>{{ status === 404 ? 'Page Not Found' : 'An Error Occurred' }}</h1>
      <p>Sorry, the page you are looking for does not exist.</p>
      
      <div class="cat-wrapper">
        <img :src="catImageUrl" :alt="`HTTP Cat ${status}`" class="cat-image" />
      </div>
      
      <router-link to="/" class="home-btn">← Back to Home</router-link>
    </div>
  </div>
</template>

<style scoped>
.error-page {
  display: flex;
  justify-content: center;
  align-items: center;
  min-height: 100vh;
  background-color: #1a1a1a;
  color: #fff;
  padding: 2rem;
  text-align: center;
}

.error-container {
  max-width: 800px;
  width: 100%;
}

h1 {
  font-size: 2.5rem;
  margin-bottom: 1rem;
  color: #8a2be2;
}

p {
  color: #ccc;
  font-size: 1.1rem;
  margin-bottom: 2rem;
}

.cat-wrapper {
  margin-bottom: 2.5rem;
  border-radius: 12px;
  overflow: hidden;
  box-shadow: 0 10px 30px rgba(0,0,0,0.5);
  display: inline-block;
}

.cat-image {
  display: block;
  max-width: 100%;
  height: auto;
}

.home-btn {
  display: inline-block;
  background-color: #8a2be2;
  color: #fff;
  padding: 0.8rem 1.5rem;
  border-radius: 8px;
  text-decoration: none;
  font-weight: bold;
  transition: background-color 0.2s, transform 0.2s;
}

.home-btn:hover {
  background-color: #9d4edd;
  transform: translateY(-2px);
}
</style>
