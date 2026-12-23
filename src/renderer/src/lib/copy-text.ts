import { toast } from 'sonner'
import type { MessageKey, Translate } from '@/i18n'

/** Copies plain text and says so. Never use it for secrets: those are copied by the main process. */
export function copyText(t: Translate, text: string, message: MessageKey = 'common.copied'): void {
  void navigator.clipboard
    .writeText(text)
    .then(() => toast.success(t(message)))
    .catch(() => toast.error(t('common.clipboardUnavailable')))
}
