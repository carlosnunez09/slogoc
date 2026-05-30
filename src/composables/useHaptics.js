/**
 * Haptic feedback composable using the Web Vibration API.
 * Works on Android Chrome/Firefox. iOS Safari does not support this API
 * and will silently no-op — there is no web API for haptics on iOS.
 *
 * Usage in any component:
 *   const { haptic, hapticConfirm, hapticError } = useHaptics();
 *   <button @click="haptic()">Tap</button>
 *
 * The `pattern` argument is either a number (single buzz in ms) or an array
 * of numbers alternating [buzz, pause, buzz, pause...] — see MDN's Vibration API.
 */
export function useHaptics() {
  // Single short buzz — used for everyday button taps / nav clicks.
  function haptic(pattern = 40) {
    if ('vibrate' in navigator) {
      navigator.vibrate(pattern);
    }
  }

  // Double-pulse for confirmations / successful actions
  // (e.g. commission submitted, review left).
  function hapticConfirm() {
    haptic([40, 60, 40]);
  }

  // Triple short buzz for errors
  // (e.g. validation failed, network error).
  function hapticError() {
    haptic([50, 40, 50, 40, 50]);
  }

  return { haptic, hapticConfirm, hapticError };
}
