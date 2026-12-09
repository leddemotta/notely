import { Menu, Tray, nativeImage } from 'electron'
import type { Locale } from '@shared/schemas/settings'
import icon from '../../../resources/icon.png?asset'

export interface TrayActions {
  open: () => void
  newTask: () => void
  newQuickNote: () => void
  lockVault: () => void
  quit: () => void
}

type LabelKey =
  'open' | 'newTask' | 'newQuickNote' | 'lockVault' | 'quit' | 'hiddenTitle' | 'hiddenText'

const LABELS: Record<Locale, Record<LabelKey, string>> = {
  en: {
    open: 'Open Notely',
    newTask: 'New task',
    newQuickNote: 'New quick note',
    lockVault: 'Lock vault',
    quit: 'Quit Notely',
    hiddenTitle: 'Notely is still running',
    hiddenText: 'It is in the system tray. Click the icon to open it, or right-click to quit.'
  },
  'pt-BR': {
    open: 'Abrir o Notely',
    newTask: 'Nova tarefa',
    newQuickNote: 'Nova nota rápida',
    lockVault: 'Bloquear cofre',
    quit: 'Sair do Notely',
    hiddenTitle: 'O Notely continua aberto',
    hiddenText:
      'Ele está na bandeja do sistema. Clique no ícone para abrir ou use o botão direito para sair.'
  }
}

/** System tray icon, created only while "Minimize to system tray" is on. */
export class AppTray {
  private tray: Tray | null = null
  private hintShown = false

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
      this.tray.on('double-click', () => this.actions.open())
    }
    const labels = LABELS[locale]
    this.tray.setContextMenu(
      Menu.buildFromTemplate([
        { label: labels.open, click: () => this.actions.open() },
        { label: labels.newTask, click: () => this.actions.newTask() },
        { label: labels.newQuickNote, click: () => this.actions.newQuickNote() },
        { type: 'separator' },
        { label: labels.lockVault, click: () => this.actions.lockVault() },
        { type: 'separator' },
        { label: labels.quit, click: () => this.actions.quit() }
      ])
    )
  }

  /** Explains once per session that closing the window kept the app running in the tray. */
  notifyHidden(locale: Locale): void {
    if (!this.tray || this.hintShown) return
    this.hintShown = true
    const labels = LABELS[locale]
    this.tray.displayBalloon({
      iconType: 'info',
      title: labels.hiddenTitle,
      content: labels.hiddenText
    })
  }

  destroy(): void {
    this.tray?.destroy()
    this.tray = null
  }
}
