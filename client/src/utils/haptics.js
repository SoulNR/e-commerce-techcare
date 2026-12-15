/**
 * Safe cross-platform haptic feedback helper.
 * Triggers physical vibration on supported browsers (Android Chrome)
 * and silently no-ops on unsupported platforms (iOS Safari, desktop).
 */
const PATTERNS = {
  tap: 12,
  success: [14, 30, 22],
  error: [35, 30, 35]
};

export function triggerHaptic(type = 'tap') {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(PATTERNS[type] ?? PATTERNS.tap);
    }
  } catch {
    // Ignore environments that restrict Vibration API
  }
}
