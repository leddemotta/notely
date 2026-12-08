import { DownloadIcon, RefreshCwIcon, RotateCwIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { Spinner } from '@/components/ui/spinner'
import { Switch } from '@/components/ui/switch'
import { useLocale, useT } from '@/i18n'
import { useSettingsStore } from '@/stores/settings-store'
import { useUpdatesStore } from '@/stores/updates-store'
import { formatDateTime } from '@/lib/format'

/** Settings › About › Updates: status, manual check, download and restart-to-install. */
export function UpdateSettings(): React.JSX.Element {
  const t = useT()
  const locale = useLocale()
  const datePattern = useSettingsStore((store) => store.settings.general.dateFormat)
  const state = useUpdatesStore((store) => store.state)
  const check = useUpdatesStore((store) => store.check)
  const download = useUpdatesStore((store) => store.download)
  const install = useUpdatesStore((store) => store.install)
  const autoCheck = useSettingsStore((store) => store.settings.updates.autoCheck)
  const update = useSettingsStore((store) => store.update)
  const unsupported = state.status === 'unsupported'
  const busy = state.status === 'checking' || state.status === 'downloading'
  const checkedAt = state.lastCheckedAt
    ? formatDateTime(state.lastCheckedAt, locale, datePattern)
    : null

  const statusText = (() => {
    switch (state.status) {
      case 'unsupported':
        return t('updates.unsupported')
      case 'checking':
        return t('updates.checking')
      case 'available':
        return t('updates.available', { version: state.availableVersion ?? '' })
      case 'not-available':
        return t('updates.upToDate')
      case 'downloading':
        return t('updates.downloading', { progress: state.progress ?? 0 })
      case 'downloaded':
        return t('updates.downloaded', { version: state.availableVersion ?? '' })
      case 'error':
        return t('updates.error', { message: state.error ?? '' })
      default:
        return t('updates.idle')
    }
  })()

  return (
    <div className="flex flex-col gap-3 py-3">
      <div className="flex items-center justify-between gap-6">
        <div className="min-w-0">
          <div className="text-sm font-medium">{statusText}</div>
          <div className="text-muted-foreground text-xs">
            {t('updates.current', { version: state.currentVersion })}
            {checkedAt ? ` · ${t('updates.lastChecked', { date: checkedAt })}` : ''}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {state.status === 'available' && (
            <Button size="sm" onClick={() => void download()}>
              <DownloadIcon />
              {t('updates.download')}
            </Button>
          )}
          {state.status === 'downloaded' && (
            <Button size="sm" onClick={() => void install()}>
              <RotateCwIcon />
              {t('updates.restart')}
            </Button>
          )}
          <Button
            variant="outline"
            size="sm"
            disabled={unsupported || busy || state.status === 'downloaded'}
            onClick={() => void check()}
          >
            {state.status === 'checking' ? <Spinner /> : <RefreshCwIcon />}
            {t('updates.check')}
          </Button>
        </div>
      </div>
      {state.status === 'downloading' && (
        <Progress value={state.progress ?? 0} aria-label={t('updates.downloadProgress')} />
      )}
      {state.releaseNotes && (state.status === 'available' || state.status === 'downloaded') && (
        <div className="bg-muted/40 max-h-40 overflow-y-auto rounded-md border p-3 text-xs whitespace-pre-wrap">
          {state.releaseNotes}
        </div>
      )}
      <div className="flex items-center justify-between gap-6 border-t pt-3">
        <div className="min-w-0">
          <div className="text-sm font-medium">{t('updates.autoCheck')}</div>
          <div className="text-muted-foreground text-xs">{t('updates.autoCheckHint')}</div>
        </div>
        <Switch
          aria-label={t('updates.autoCheck')}
          checked={autoCheck}
          disabled={unsupported}
          onCheckedChange={(value) => void update({ updates: { autoCheck: value } })}
        />
      </div>
    </div>
  )
}
