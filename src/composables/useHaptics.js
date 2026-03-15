/**
 * Haptic feedback composable using the Vibration API.
 * Silently no-ops on devices that don't support it.
 */
export function useHaptics() {
  function haptic(pattern = 10) {
    if ('vibrate' in navigator) {
      navigator.vibrate(pattern);
    }
  }

  // Slightly longer pulse for confirmations / successful actions
  function hapticConfirm() {
    haptic([10, 50, 10]);
  }

  // Short double-tap feel for errors
  function hapticError() {
    haptic([30, 40, 30]);
  }

  return { haptic, hapticConfirm, hapticError };
}
