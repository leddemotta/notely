import { Menu, Tray, nativeImage } from 'electron'
import type { Locale } from '@shared/schemas/settings'
import icon from '../../../resources/icon.png?asset'

export interface TrayActions {
  open: () => void
  newTask: () => void
  lockVault: () => void
  quit: () => void
}

const LABELS: Record<Locale, Record<'open' | 'newTask' | 'lockVault' | 'quit', string>> = {
  en: { open: 'Open Notely', newTask: 'New task', lockVault: 'Lock vault', quit: 'Quit Notely' },
  'pt-BR': {
    open: 'Abrir o Notely',
    newTask: 'Nova tarefa',
    lockVault: 'Bloquear cofre',
    quit: 'Sair do Notely'
  }
}

/** System tray icon, created only while "Minimize to system tray" is on. */
export class AppTray {
  private tray: Tray | null = null

  constructor(private readonly actions: TrayActions) {}

  get active(): boolean {
    return this.tray !== null
  }

  sync(enabled: boolean, locale: Locale): void {
    if (!enabled) {
      this.destroy()
      return
    }
    if (!this.tray) {
      const image = nativeImage.createFromPath(icon).resize({ width: 16, height: 16 })
      this.tray = new Tray(image)
      this.tray.setToolTip('Notely')
      this.tray.on('click', () => this.actions.open())
    }
    const labels = LABELS[locale]
    this.tray.setContextMenu(
      Menu.buildFromTemplate([
        { label: labels.open, click: () => this.actions.open() },
        { label: labels.newTask, click: () => this.actions.newTask() },
        { type: 'separator' },
        { label: labels.lockVault, click: () => this.actions.lockVault() },
        { type: 'separator' },
        { label: labels.quit, click: () => this.actions.quit() }
      ])
    )
  }

  destroy(): void {
    this.tray?.destroy()
    this.tray = null
  }
}
