import { Notification, nativeImage } from 'electron'
import type { Locale } from '@shared/schemas/settings'
import type { Task } from '@shared/schemas/tasks'
import icon from '../../../resources/icon.png?asset'
import { timerNotices } from './timer-notices'

/**
 * Shows a Windows notification when quick task timers run out, so the user hears about it while
 * Notely is minimized or hidden in the tray. Clicking it brings the window back.
 */
export class TimerNotifier {
  /** Shown notifications are kept referenced so their click handler survives garbage collection. */
  private readonly active = new Set<Notification>()

  constructor(private readonly onClick: () => void) {}

  notify(tasks: Pick<Task, 'title' | 'quickMinutes'>[], locale: Locale): void {
    if (tasks.length === 0 || !Notification.isSupported()) return
    const image = nativeImage.createFromPath(icon)
    for (const notice of timerNotices(tasks, locale)) {
      const notification = new Notification({ ...notice, icon: image, timeoutType: 'never' })
      const release = () => this.active.delete(notification)
      notification.on('click', () => {
        release()
        this.onClick()
      })
      notification.on('close', release)
      this.active.add(notification)
      notification.show()
    }
  }
}
