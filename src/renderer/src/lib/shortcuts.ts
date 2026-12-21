import type { MessageKey } from '@/i18n/en'

export type ShortcutScope = 'global' | 'editor'

export type GlobalShortcutId =
  | 'command-palette'
  | 'new-note'
  | 'new-project'
  | 'new-task'
  | 'lock-vault'
  | 'settings'
  | 'global-search'

export interface ShortcutDefinition {
  id: string
  keys: string
  /** Message key of the action label. */
  action: MessageKey
  scope: ShortcutScope
  /** Global shortcuts can be rebound in Settings › Keyboard Shortcuts. */
  customizable: boolean
}

export const SHORTCUTS: ShortcutDefinition[] = [
  {
    id: 'command-palette',
    keys: 'Ctrl+K',
    action: 'shortcut.commandPalette',
    scope: 'global',
    customizable: true
  },
  {
    id: 'global-search',
    keys: 'Ctrl+Shift+F',
    action: 'shortcut.globalSearch',
    scope: 'global',
    customizable: true
  },
  {
    id: 'new-note',
    keys: 'Ctrl+N',
    action: 'shortcut.newNote',
    scope: 'global',
    customizable: true
  },
  {
    id: 'new-project',
    keys: 'Ctrl+Shift+N',
    action: 'shortcut.newProject',
    scope: 'global',
    customizable: true
  },
  {
    id: 'new-task',
    keys: 'Ctrl+Shift+T',
    action: 'shortcut.newTask',
    scope: 'global',
    customizable: true
  },
  {
    id: 'lock-vault',
    keys: 'Ctrl+Shift+L',
    action: 'shortcut.lockVault',
    scope: 'global',
    customizable: true
  },
  {
    id: 'settings',
    keys: 'Ctrl+,',
    action: 'shortcut.settings',
    scope: 'global',
    customizable: true
  },
  { id: 'save', keys: 'Ctrl+S', action: 'shortcut.save', scope: 'editor', customizable: false },
  { id: 'bold', keys: 'Ctrl+B', action: 'shortcut.bold', scope: 'editor', customizable: false },
  { id: 'italic', keys: 'Ctrl+I', action: 'shortcut.italic', scope: 'editor', customizable: false },
  {
    id: 'underline',
    keys: 'Ctrl+U',
    action: 'shortcut.underline',
    scope: 'editor',
    customizable: false
  },
  {
    id: 'clear-formatting',
    keys: 'Ctrl+\\',
    action: 'shortcut.clearFormatting',
    scope: 'editor',
    customizable: false
  },
  { id: 'undo', keys: 'Ctrl+Z', action: 'shortcut.undo', scope: 'editor', customizable: false },
  {
    id: 'redo',
    keys: 'Ctrl+Shift+Z',
    action: 'shortcut.redo',
    scope: 'editor',
    customizable: false
  },
  {
    id: 'zoom-in',
    keys: 'Ctrl+=',
    action: 'shortcut.zoomIn',
    scope: 'editor',
    customizable: false
  },
  {
    id: 'zoom-out',
    keys: 'Ctrl+-',
    action: 'shortcut.zoomOut',
    scope: 'editor',
    customizable: false
  },
  {
    id: 'zoom-reset',
    keys: 'Ctrl+0',
    action: 'shortcut.zoomReset',
    scope: 'editor',
    customizable: false
  }
]

/** Keys reserved by the editor or the OS that cannot be assigned to a global shortcut. */
export const RESERVED_KEYS = new Set(
  SHORTCUTS.filter((item) => item.scope === 'editor')
    .map((item) => item.keys)
    .concat(['Ctrl+C', 'Ctrl+V', 'Ctrl+X', 'Ctrl+A', 'Ctrl+Y', 'Alt+F4', 'Ctrl+W'])
)

/** Splits "Ctrl+Shift+N" into ["Ctrl", "Shift", "N"] for <Kbd> rendering. */
export function shortcutKeys(keys: string): string[] {
  return keys.split('+')
}

/** Effective keys for a shortcut, applying the user's custom bindings. */
export function resolveShortcut(id: string, bindings: Record<string, string>): string {
  return bindings[id] ?? SHORTCUTS.find((item) => item.id === id)?.keys ?? ''
}

export interface KeyCombo {
  key: string
  ctrl?: boolean
  shift?: boolean
  alt?: boolean
}

/** Parses "Ctrl+Shift+K" into a combo; returns null for an empty or malformed value. */
export function parseCombo(keys: string): KeyCombo | null {
  const parts = keys.split('+').filter((part) => part.length > 0)
  if (parts.length === 0) return null
  const key = parts[parts.length - 1]
  const modifiers = new Set(parts.slice(0, -1).map((part) => part.toLowerCase()))
  if (['ctrl', 'shift', 'alt'].includes(key.toLowerCase())) return null
  return {
    key,
    ctrl: modifiers.has('ctrl'),
    shift: modifiers.has('shift'),
    alt: modifiers.has('alt')
  }
}

const KEY_NAMES: Record<string, string> = { ' ': 'Space', Escape: 'Esc' }

/**
 * Turns a keydown event into a binding string ("Ctrl+Shift+K"). Returns null for lone modifiers or
 * combinations without Ctrl/Alt (plain letters would collide with typing).
 */
export function comboFromEvent(
  event: Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'shiftKey' | 'altKey'>
): string | null {
  if (['Control', 'Shift', 'Alt', 'Meta'].includes(event.key)) return null
  const ctrl = event.ctrlKey || event.metaKey
  if (!ctrl && !event.altKey) return null
  const key = KEY_NAMES[event.key] ?? (event.key.length === 1 ? event.key.toUpperCase() : event.key)
  return [ctrl && 'Ctrl', event.altKey && 'Alt', event.shiftKey && 'Shift', key]
    .filter(Boolean)
    .join('+')
}

export function matchesCombo(event: KeyboardEvent, combo: KeyCombo): boolean {
  const ctrl = event.ctrlKey || event.metaKey
  if (Boolean(combo.ctrl) !== ctrl) return false
  if (Boolean(combo.shift) !== event.shiftKey) return false
  if (Boolean(combo.alt) !== event.altKey) return false
  return event.key.toLowerCase() === combo.key.toLowerCase()
}

/** True when the event matches the effective binding of a shortcut. */
export function matchesShortcut(
  event: KeyboardEvent,
  id: string,
  bindings: Record<string, string>
): boolean {
  const combo = parseCombo(resolveShortcut(id, bindings))
  return combo !== null && matchesCombo(event, combo)
}
