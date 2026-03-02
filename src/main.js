import { createApp } from 'vue'
import { createRouter, createWebHistory } from 'vue-router'
import './style.css'
import App from './App.vue'
import MainLayout from './components/MainLayout.vue'
import AdminDashboard from './components/AdminDashboard.vue'

const routes = [
    { path: '/', component: MainLayout },
    { path: '/admin', component: AdminDashboard }
]

const router = createRouter({
    history: createWebHistory(),
    routes,
})

createApp(App).use(router).mount('#app')
