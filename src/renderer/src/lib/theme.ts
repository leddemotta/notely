import type { AppSettings } from '@shared/schemas/settings'
import type { ResolvedTheme } from '@shared/utils/theme'

const DARK_QUERY = '(prefers-color-scheme: dark)'

export function systemPrefersDark(): boolean {
  return typeof window !== 'undefined' && window.matchMedia(DARK_QUERY).matches
}

export function onSystemThemeChange(listener: (prefersDark: boolean) => void): () => void {
  const media = window.matchMedia(DARK_QUERY)
  const handler = (event: MediaQueryListEvent) => listener(event.matches)
  media.addEventListener('change', handler)
  return () => media.removeEventListener('change', handler)
}

/** Applies the resolved theme to the document. The `dark` class drives every shadcn token. */
export function applyResolvedTheme(theme: ResolvedTheme): void {
  const root = document.documentElement
  root.classList.toggle('dark', theme === 'dark')
  root.style.colorScheme = theme
  root.dataset.theme = theme
}

const FONT_SIZE_PX: Record<AppSettings['appearance']['fontSize'], string> = {
  small: '15px',
  default: '16px',
  large: '17px'
}

/** Applies interface-wide appearance preferences (font size, density). */
export function applyAppearance(appearance: AppSettings['appearance']): void {
  const root = document.documentElement
  root.style.fontSize = FONT_SIZE_PX[appearance.fontSize]
  root.dataset.density = appearance.density
}
