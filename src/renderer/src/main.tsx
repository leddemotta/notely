import './styles/globals.css'

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { resolveTheme } from '@shared/utils/theme'
import { applyAppearance, applyResolvedTheme, systemPrefersDark } from '@/lib/theme'
import { useSettingsStore } from '@/stores/settings-store'
import App from './App'

// Dropping a file outside a drop zone would otherwise navigate the window to it.
window.addEventListener('dragover', (event) => event.preventDefault())
window.addEventListener('drop', (event) => event.preventDefault())

async function bootstrap(): Promise<void> {
  // Load persisted preferences before the first paint so the theme never flashes.
  await useSettingsStore.getState().load()
  const { appearance } = useSettingsStore.getState().settings
  applyResolvedTheme(resolveTheme(appearance.theme, systemPrefersDark()))
  applyAppearance(appearance)

  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>
  )
}

void bootstrap()
