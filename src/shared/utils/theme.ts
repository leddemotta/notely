import type { ThemeMode } from '../schemas/settings'

export type ResolvedTheme = 'light' | 'dark'

/** Resolves the configured theme mode to the theme that is actually rendered. */
export function resolveTheme(mode: ThemeMode, systemPrefersDark: boolean): ResolvedTheme {
  if (mode === 'system') return systemPrefersDark ? 'dark' : 'light'
  return mode
}

/** Colors used by the native window frame (title bar overlay and window background). */
export const THEME_FRAME_COLORS: Record<ResolvedTheme, { background: string; symbol: string }> = {
  // Must match --primary and --primary-foreground in src/renderer/src/styles/globals.css (sRGB hex).
  light: { background: '#0069a8', symbol: '#f0f9ff' },
  dark: { background: '#00598a', symbol: '#f0f9ff' }
}
