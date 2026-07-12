import { readonly, ref } from 'vue'

const isOnline = ref(typeof navigator === 'undefined' ? true : navigator.onLine)
const updateAvailable = ref(false)
const updating = ref(false)

let initialized = false
let registration = null

async function checkForUpdate() {
  if (!isOnline.value) return

  try {
    const response = await fetch('/version.json', { cache: 'no-store' })
    if (!response.ok) return

    const { version } = await response.json()
    if (version && version !== __APP_VERSION__) updateAvailable.value = true
  } catch {
    // A failed check is equivalent to being temporarily offline.
  }

  registration?.update().catch(() => {})
}

export async function initializePwaStatus() {
  if (initialized || typeof window === 'undefined') return
  initialized = true

  window.addEventListener('online', () => {
    isOnline.value = true
    checkForUpdate()
  })
  window.addEventListener('offline', () => {
    isOnline.value = false
  })
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') checkForUpdate()
  })

  if ('serviceWorker' in navigator) {
    try {
      registration = await navigator.serviceWorker.register('/sw.js')

      if (registration.waiting && navigator.serviceWorker.controller) {
        updateAvailable.value = true
      }

      registration.addEventListener('updatefound', () => {
        const worker = registration.installing
        worker?.addEventListener('statechange', () => {
          if (worker.state === 'installed' && navigator.serviceWorker.controller) {
            updateAvailable.value = true
          }
        })
      })
    } catch (error) {
      console.warn('Service worker registration failed:', error)
    }
  }

  checkForUpdate()
  window.setInterval(checkForUpdate, 5 * 60 * 1000)
}

async function applyUpdate() {
  if (updating.value) return
  updating.value = true

  if (registration?.waiting) {
    const reload = () => window.location.reload()
    navigator.serviceWorker.addEventListener('controllerchange', reload, { once: true })
    registration.waiting.postMessage({ type: 'SKIP_WAITING' })
    window.setTimeout(reload, 1500)
    return
  }

  window.location.reload()
}

export function usePwaStatus() {
  initializePwaStatus()

  return {
    isOnline: readonly(isOnline),
    updateAvailable: readonly(updateAvailable),
    updating: readonly(updating),
    applyUpdate,
  }
}
