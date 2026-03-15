/**
 * Haptic feedback composable using the Web Vibration API.
 * Works on Android Chrome/Firefox. iOS Safari does not support this API
 * and will silently no-op — there is no web API for haptics on iOS.
 */
export function useHaptics() {
  function haptic(pattern = 40) {
    if ('vibrate' in navigator) {
      navigator.vibrate(pattern);
    }
  }

  // Double-pulse for confirmations / successful actions
  function hapticConfirm() {
    haptic([40, 60, 40]);
  }

  // Triple short buzz for errors
  function hapticError() {
    haptic([50, 40, 50, 40, 50]);
  }

  return { haptic, hapticConfirm, hapticError };
}
