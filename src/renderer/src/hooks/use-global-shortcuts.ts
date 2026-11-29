import { useEffect } from 'react'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'
import { useT } from '@/i18n'
import { matchesShortcut, type GlobalShortcutId } from '@/lib/shortcuts'
import { createNoteInOpenProject } from '@/lib/notes-navigation'
import { useSettingsStore } from '@/stores/settings-store'
import { useUiStore } from '@/stores/ui-store'
import { useVaultStore } from '@/stores/vault-store'

/**
 * Application-wide shortcuts, using the user's custom bindings (Settings › Keyboard Shortcuts).
 * Editor shortcuts (Ctrl+B, Ctrl+I, ...) belong to the editor component and are not handled here.
 */
export function useGlobalShortcuts(): void {
  const navigate = useNavigate()
  const t = useT()
  const bindings = useSettingsStore((state) => state.settings.shortcuts.bindings)
  const toggleCommandPalette = useUiStore((state) => state.toggleCommandPalette)
  const setCommandPaletteOpen = useUiStore((state) => state.setCommandPaletteOpen)
  const setNewProjectOpen = useUiStore((state) => state.setNewProjectOpen)
  const lockVault = useVaultStore((state) => state.lock)
  const vaultLocked = useVaultStore((state) => state.locked)

  useEffect(() => {
    const actions: Record<GlobalShortcutId, () => void> = {
      'command-palette': toggleCommandPalette,
      'global-search': () => setCommandPaletteOpen(true),
      settings: () => navigate('/settings'),
      'lock-vault': () => {
        if (vaultLocked) toast.info(t('vault.alreadyLocked'))
        else {
          void lockVault()
          toast.success(t('vault.locked'))
        }
      },
      'new-project': () => setNewProjectOpen(true),
      'new-task': () => navigate('/tasks?focus=new'),
      'new-note': () =>
        createNoteInOpenProject(navigate, () => toast.info(t('notes.openProjectFirst')))
    }
    // More specific combos (with Shift) are checked before their plain counterparts.
    const order: GlobalShortcutId[] = [
      'command-palette',
      'global-search',
      'settings',
      'lock-vault',
      'new-project',
      'new-task',
      'new-note'
    ]
    const handler = (event: KeyboardEvent) => {
      if ((event.target as HTMLElement | null)?.closest?.('[data-shortcut-recorder]')) return
      for (const id of order) {
        if (matchesShortcut(event, id, bindings)) {
          event.preventDefault()
          actions[id]()
          return
        }
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [
    navigate,
    bindings,
    toggleCommandPalette,
    setCommandPaletteOpen,
    setNewProjectOpen,
    lockVault,
    vaultLocked,
    t
  ])
}
