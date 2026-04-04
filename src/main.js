import { createApp } from 'vue'
import { createRouter, createWebHistory } from 'vue-router'
import './style.css'
import App from './App.vue'
import MainLayout from './components/MainLayout.vue'

const routes = [
    { path: '/', component: MainLayout },
    { path: '/admin', component: () => import('./components/AdminDashboard.vue') },
    { path: '/tos', component: () => import('./components/TosPage.vue') },
    { path: '/review', component: () => import('./components/ReviewPage.vue') },
]

const router = createRouter({
    history: createWebHistory(),
    routes,
})

createApp(App).use(router).mount('#app')
