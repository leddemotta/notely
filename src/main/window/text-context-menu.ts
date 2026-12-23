import { Menu, type MenuItemConstructorOptions, type WebContents } from 'electron'
import type { Locale } from '@shared/schemas/settings'

/**
 * The native text menu (right-click on selected text or in a field). Electron has none by
 * default, so without it text could be selected but not copied with the mouse. It only opens when
 * the page did not show its own menu (Notely's context menus cancel the event first).
 */

type LabelKey = 'copy' | 'cut' | 'paste' | 'selectAll' | 'noSuggestions'

const LABELS: Record<Locale, Record<LabelKey, string>> = {
  en: {
    copy: 'Copy',
    cut: 'Cut',
    paste: 'Paste',
    selectAll: 'Select all',
    noSuggestions: 'No spelling suggestions'
  },
  'pt-BR': {
    copy: 'Copiar',
    cut: 'Recortar',
    paste: 'Colar',
    selectAll: 'Selecionar tudo',
    noSuggestions: 'Nenhuma sugestão de ortografia'
  }
}

export function attachTextContextMenu(contents: WebContents, locale: () => Locale): void {
  contents.on('context-menu', (_event, params) => {
    const labels = LABELS[locale()] ?? LABELS.en
    const hasSelection = params.selectionText.trim().length > 0
    const items: MenuItemConstructorOptions[] = []

    if (params.isEditable && params.misspelledWord) {
      const suggestions = params.dictionarySuggestions.slice(0, 5)
      if (suggestions.length === 0) items.push({ label: labels.noSuggestions, enabled: false })
      for (const suggestion of suggestions) {
        items.push({ label: suggestion, click: () => contents.replaceMisspelling(suggestion) })
      }
      items.push({ type: 'separator' })
    }
    if (params.isEditable) {
      items.push(
        { role: 'cut', label: labels.cut, enabled: params.editFlags.canCut && hasSelection },
        { role: 'copy', label: labels.copy, enabled: params.editFlags.canCopy && hasSelection },
        { role: 'paste', label: labels.paste, enabled: params.editFlags.canPaste },
        { type: 'separator' },
        { role: 'selectAll', label: labels.selectAll }
      )
    } else if (hasSelection) {
      items.push({ role: 'copy', label: labels.copy })
    } else {
      return
    }
    Menu.buildFromTemplate(items).popup()
  })
}
