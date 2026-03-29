import { createApp } from 'vue'
import { createRouter, createWebHistory } from 'vue-router'
import './style.css'
import App from './App.vue'
import MainLayout from './components/MainLayout.vue'
import AdminDashboard from './components/AdminDashboard.vue'
import TosPage from './components/TosPage.vue'
import ReviewPage from './components/ReviewPage.vue'

const routes = [
    { path: '/', component: MainLayout },
    { path: '/admin', component: AdminDashboard },
    { path: '/tos', component: TosPage },
    { path: '/review', component: ReviewPage },
]

const router = createRouter({
    history: createWebHistory(),
    routes,
})

createApp(App).use(router).mount('#app')
