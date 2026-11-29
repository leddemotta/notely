import { CheckIcon, CloudOffIcon, LoaderCircleIcon, TriangleAlertIcon } from 'lucide-react'
import type { EditorMode } from '@shared/schemas/settings'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { useLocale, useT } from '@/i18n'
import { cn } from '@/lib/utils'
import type { SaveStatus } from '@/stores/notes-store'

interface EditorStatusBarProps {
  mode: EditorMode
  onModeChange: (mode: EditorMode) => void
  saveStatus: SaveStatus
  lastSavedAt: number | null
  words: number
  characters: number
}

export function EditorStatusBar({
  mode,
  onModeChange,
  saveStatus,
  lastSavedAt,
  words,
  characters
}: EditorStatusBarProps) {
  const t = useT()
  const locale = useLocale()
  const time = lastSavedAt
    ? new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' }).format(lastSavedAt)
    : null

  const status = (() => {
    switch (saveStatus) {
      case 'saving':
        return {
          icon: <LoaderCircleIcon className="size-3.5 animate-spin" />,
          text: t('editor.saveStatus.saving'),
          tone: ''
        }
      case 'saved':
        return {
          icon: <CheckIcon className="size-3.5" />,
          text: time ? `${t('editor.saveStatus.saved')} ${time}` : t('editor.saveStatus.saved'),
          tone: ''
        }
      case 'dirty':
        return { icon: null, text: t('editor.saveStatus.dirty'), tone: '' }
      case 'conflict':
        return {
          icon: <TriangleAlertIcon className="size-3.5" />,
          text: t('editor.saveStatus.conflict'),
          tone: 'text-destructive'
        }
      case 'error':
        return {
          icon: <CloudOffIcon className="size-3.5" />,
          text: t('editor.saveStatus.error'),
          tone: 'text-destructive'
        }
      default:
        return { icon: null, text: '', tone: '' }
    }
  })()

  return (
    <div className="text-muted-foreground bg-background flex h-8 shrink-0 items-center gap-3 border-t px-3 text-xs">
      <ToggleGroup
        value={[mode]}
        onValueChange={(value) => value[0] && onModeChange(value[0] as EditorMode)}
        variant="outline"
        size="sm"
        className="h-6"
      >
        <ToggleGroupItem value="visual" className="h-6 px-2 text-xs">
          {t('editor.modeVisual')}
        </ToggleGroupItem>
        <ToggleGroupItem value="split" className="h-6 px-2 text-xs">
          {t('editor.modeSplit')}
        </ToggleGroupItem>
        <ToggleGroupItem value="source" className="h-6 px-2 text-xs">
          {t('editor.modeSource')}
        </ToggleGroupItem>
      </ToggleGroup>
      <span className="flex-1" />
      <span className={cn('flex items-center gap-1', status.tone)}>
        {status.icon}
        {status.text}
      </span>
      <span className="tabular-nums">{t('editor.words', { count: words })}</span>
      <span className="tabular-nums">{t('editor.characters', { count: characters })}</span>
    </div>
  )
}
