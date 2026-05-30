// ─── App entry point ─────────────────────────────────────────────────────────
// Boots the Vue app, sets up the router, and mounts to #app in index.html.
// - MainLayout is eagerly imported because it's the landing page (`/`).
// - Everything else is lazy-loaded so the initial bundle stays small —
//   /admin, /tos, and /review only download their JS when visited.

import { createApp } from 'vue'
import { createRouter, createWebHistory } from 'vue-router'
import './style.css'
import App from './App.vue'
import MainLayout from './components/MainLayout.vue'

// Route table — see vue-router docs for shape.
// MainLayout handles the tabbed home page; the rest are top-level pages.
const routes = [
    { path: '/', component: MainLayout },
    { path: '/admin', component: () => import('./components/AdminDashboard.vue') },
    { path: '/tos', component: () => import('./components/TosPage.vue') },
    { path: '/review', component: () => import('./components/ReviewPage.vue') },
]

// createWebHistory = HTML5 history mode (real URLs, no #/ hashes).
// Hashes on the home page are reserved for tab switching (#gallery, #commissions...).
const router = createRouter({
    history: createWebHistory(),
    routes,
})

createApp(App).use(router).mount('#app')
