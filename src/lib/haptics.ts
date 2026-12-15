/**
 * Triggers a light tactile pulse on supported devices (Android Chrome/WebView).
 * Safely no-ops on platforms without the Vibration API (e.g. iOS Safari).
 */
export function haptic(durationMs = 8): void {
  if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
    try {
      navigator.vibrate(durationMs);
    } catch {
      // Ignore environments where vibrate throws or is blocked
    }
  }
}
