import type { ThemeMode } from '../schemas/settings'

export type ResolvedTheme = 'light' | 'dark'

/** Resolves the configured theme mode to the theme that is actually rendered. */
export function resolveTheme(mode: ThemeMode, systemPrefersDark: boolean): ResolvedTheme {
  if (mode === 'system') return systemPrefersDark ? 'dark' : 'light'
  return mode
}

/** Colors used by the native window frame (title bar overlay and window background). */
export const THEME_FRAME_COLORS: Record<ResolvedTheme, { background: string; symbol: string }> = {
  // Must match --background in src/renderer/src/styles/globals.css (converted to sRGB hex).
  light: { background: '#ffffff', symbol: '#090b0c' },
  dark: { background: '#090b0c', symbol: '#f9fbfb' }
}
