import { useEffect, useState } from 'react'
import {
  FolderOpenIcon,
  MonitorIcon,
  MoonIcon,
  RefreshCwIcon,
  SparklesIcon,
  SunIcon,
  TriangleAlertIcon
} from 'lucide-react'
import { toast } from 'sonner'
import type { StorageUsage } from '@shared/ipc/contracts'
import {
  LOCALES,
  VOICE_LANGUAGES,
  type Locale,
  type ThemeMode,
  type VoiceLanguage
} from '@shared/schemas/settings'
import {
  AUTO_DATE_FORMAT,
  DATE_FORMAT_PRESETS,
  formatWithPattern,
  isValidDatePattern
} from '@shared/utils/date-format'
import { APP_AUTHOR, APP_NAME } from '@shared/constants/app'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { Separator } from '@/components/ui/separator'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { useAppInfo } from '@/hooks/use-app-info'
import { useLocale, useT, type Translate } from '@/i18n'
import type { MessageKey } from '@/i18n/en'
import { formatBytes, formatShortDate, toIsoDay } from '@/lib/format'
import { isElectron, notely } from '@/lib/notely-api'
import { useSettingsStore } from '@/stores/settings-store'
import { useUiStore } from '@/stores/ui-store'
import { useVaultStore } from '@/stores/vault-store'
import { ChangeMasterPasswordDialog, PinDialog, VaultBackupButtons } from './vault-settings'
import { ShortcutSettings } from './shortcut-settings'
import { UpdateSettings } from './update-settings'
import { BackupActions, BackupLocationButtons, DataDirectoryButton } from './system-settings'
import { useBackupOverview } from '@/hooks/use-backup-overview'
import { cn } from '@/lib/utils'

/* ------------------------------------------------------------------ */
/* Building blocks                                                     */
/* ------------------------------------------------------------------ */

function SettingsRow({
  label,
  description,
  children,
  disabled,
  className
}: {
  label: string
  description?: string
  children: React.ReactNode
  disabled?: boolean
  className?: string
}) {
  return (
    <div
      data-slot="settings-row"
      role="group"
      aria-label={label}
      className={cn('flex items-center justify-between gap-6 py-3', className)}
    >
      <div className="min-w-0">
        <div className={cn('text-sm font-medium', disabled && 'text-muted-foreground')}>
          {label}
        </div>
        {description && (
          <div className="text-muted-foreground text-xs [overflow-wrap:anywhere]">
            {description}
          </div>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-2">{children}</div>
    </div>
  )
}

function SettingsGroup({ title, children }: { title?: string; children: React.ReactNode }) {
  return (
    <div data-slot="settings-group" className="mb-6">
      {title && (
        <h3 className="text-muted-foreground mb-1 text-xs font-medium uppercase">{title}</h3>
      )}
      <div data-slot="settings-group-body" className="divide-y rounded-lg border px-4">
        {children}
      </div>
    </div>
  )
}

function useUpdate(t: Translate) {
  const update = useSettingsStore((state) => state.update)
  return (patch: Parameters<typeof update>[0]) =>
    update(patch).catch(() => toast.error(t('settings.saveFailed')))
}

function SelectSetting<T extends string>({
  label,
  value,
  items,
  onChange,
  className
}: {
  label?: string
  value: T
  items: Array<{ value: T; label: string }>
  onChange: (value: T) => void
  className?: string
}) {
  return (
    <Select items={items} value={value} onValueChange={(next) => onChange(next as T)}>
      <SelectTrigger size="sm" className={cn('w-44', className)} aria-label={label}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {items.map((item) => (
          <SelectItem key={item.value} value={item.value}>
            {item.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

/**
 * Number field that keeps what is being typed (e.g. "1" on the way to "18") and saves as soon as
 * the value is valid; leaving the field puts back the nearest valid value.
 */
function NumberSetting({
  label,
  value,
  min,
  max,
  step = 1,
  onChange
}: {
  label?: string
  value: number
  min: number
  max: number
  step?: number
  onChange: (value: number) => void
}) {
  const [draft, setDraft] = useState(String(value))
  const [editing, setEditing] = useState(false)
  const valid = (next: number) => Number.isFinite(next) && next >= min && next <= max
  const shown = editing ? draft : String(value)
  return (
    <Input
      type="number"
      aria-label={label}
      aria-invalid={(editing && !valid(Number(draft))) || undefined}
      min={min}
      max={max}
      step={step}
      className="w-24"
      value={shown}
      onFocus={() => {
        setDraft(String(value))
        setEditing(true)
      }}
      onChange={(event) => {
        setDraft(event.target.value)
        const next = Number(event.target.value)
        if (event.target.value !== '' && valid(next) && next !== value) onChange(next)
      }}
      onBlur={() => {
        setEditing(false)
        const next = Number(draft)
        if (draft === '' || !Number.isFinite(next)) return
        const clamped = Math.min(max, Math.max(min, next))
        if (clamped !== value) onChange(clamped)
      }}
      onKeyDown={(event) => event.key === 'Enter' && event.currentTarget.blur()}
    />
  )
}

/* ------------------------------------------------------------------ */
/* Sections                                                            */
/* ------------------------------------------------------------------ */

export function GeneralSection() {
  const t = useT()
  const general = useSettingsStore((state) => state.settings.general)
  const setTourOpen = useUiStore((state) => state.setTourOpen)
  const update = useUpdate(t)
  const localeItems = LOCALES.map((value) => ({
    value,
    label: t(`language.${value}` as MessageKey)
  }))
  return (
    <SettingsGroup>
      <SettingsRow label={t('general.language')} description={t('general.languageHint')}>
        <SelectSetting<Locale>
          label={t('general.language')}
          value={general.language}
          items={localeItems}
          onChange={(language) => void update({ general: { language } })}
        />
      </SettingsRow>
      <SettingsRow label={t('general.voiceLanguage')} description={t('general.voiceLanguageHint')}>
        <SelectSetting<VoiceLanguage>
          label={t('general.voiceLanguage')}
          value={general.voiceLanguage}
          items={VOICE_LANGUAGES.map((value) => ({
            value,
            label: t(`voiceLanguage.${value}`)
          }))}
          className="w-56"
          onChange={(voiceLanguage) => void update({ general: { voiceLanguage } })}
        />
      </SettingsRow>
      <SettingsRow
        label={t('general.startWithWindows')}
        description={t('general.startWithWindowsHint')}
      >
        <Switch
          aria-label={t('general.startWithWindows')}
          checked={general.startWithWindows}
          onCheckedChange={(startWithWindows) => void update({ general: { startWithWindows } })}
        />
      </SettingsRow>
      <SettingsRow
        label={t('general.minimizeToTray')}
        description={t('general.minimizeToTrayHint')}
      >
        <Switch
          aria-label={t('general.minimizeToTray')}
          checked={general.minimizeToTray}
          onCheckedChange={(minimizeToTray) => void update({ general: { minimizeToTray } })}
        />
      </SettingsRow>
      <SettingsRow label={t('general.startupPage')}>
        <SelectSetting
          label={t('general.startupPage')}
          value={general.startupPage}
          items={[
            { value: 'tasks', label: t('nav.tasks') },
            { value: 'projects', label: t('nav.projects') },
            { value: 'bookmarks', label: t('nav.bookmarks') }
          ]}
          onChange={(startupPage) => void update({ general: { startupPage } })}
        />
      </SettingsRow>
      <DateFormatSetting />
      <SettingsRow
        label={t('general.timerNotifications')}
        description={t('general.timerNotificationsHint')}
      >
        <Switch
          aria-label={t('general.timerNotifications')}
          checked={general.timerNotifications}
          onCheckedChange={(timerNotifications) => void update({ general: { timerNotifications } })}
        />
      </SettingsRow>
      <SettingsRow label={t('general.tour')} description={t('general.tourHint')}>
        <Button variant="outline" size="sm" onClick={() => setTourOpen(true)}>
          <SparklesIcon />
          {t('general.tourStart')}
        </Button>
      </SettingsRow>
    </SettingsGroup>
  )
}

const CUSTOM_DATE_FORMAT = '__custom__'

/** Date format: automatic (by language), a preset or a custom token pattern, with a preview. */
function DateFormatSetting() {
  const t = useT()
  const locale = useLocale()
  const pattern = useSettingsStore((state) => state.settings.general.dateFormat)
  const update = useUpdate(t)
  const isPreset =
    pattern === AUTO_DATE_FORMAT || (DATE_FORMAT_PRESETS as readonly string[]).includes(pattern)
  const [customOpen, setCustomOpen] = useState(!isPreset)
  const [draft, setDraft] = useState(isPreset ? 'DD/MM/YYYY' : pattern)
  const now = new Date()
  const example = (value: string) =>
    value === AUTO_DATE_FORMAT
      ? formatShortDate(toIsoDay(now), locale)
      : formatWithPattern(now, value, locale)
  const draftValid = isValidDatePattern(draft)
  const items = [
    {
      value: AUTO_DATE_FORMAT,
      label: t('dateFormat.auto', { example: example(AUTO_DATE_FORMAT) })
    },
    ...DATE_FORMAT_PRESETS.map((value) => ({ value, label: `${value} · ${example(value)}` })),
    { value: CUSTOM_DATE_FORMAT, label: t('dateFormat.custom') }
  ]
  const saveDraft = () => {
    if (draftValid && draft !== pattern) void update({ general: { dateFormat: draft } })
  }

  return (
    <>
      <SettingsRow
        label={t('dateFormat.label')}
        description={t('dateFormat.hint', { example: example(pattern) })}
      >
        <SelectSetting
          label={t('dateFormat.label')}
          className="w-64"
          value={customOpen ? CUSTOM_DATE_FORMAT : pattern}
          items={items}
          onChange={(value) => {
            if (value === CUSTOM_DATE_FORMAT) {
              setCustomOpen(true)
              if (pattern !== AUTO_DATE_FORMAT) setDraft(pattern)
              return
            }
            setCustomOpen(false)
            void update({ general: { dateFormat: value } })
          }}
        />
      </SettingsRow>
      {customOpen && (
        <SettingsRow label={t('dateFormat.customLabel')} description={t('dateFormat.tokens')}>
          <div className="flex flex-col items-end gap-1">
            <Input
              aria-label={t('dateFormat.customLabel')}
              aria-invalid={!draftValid || undefined}
              value={draft}
              maxLength={40}
              onChange={(event) => setDraft(event.target.value)}
              onBlur={saveDraft}
              onKeyDown={(event) => event.key === 'Enter' && saveDraft()}
              className="h-8 w-64 font-mono text-sm"
            />
            <span
              className={cn('text-xs', draftValid ? 'text-muted-foreground' : 'text-destructive')}
              aria-live="polite"
            >
              {draftValid
                ? t('dateFormat.preview', { example: example(draft) })
                : t('dateFormat.invalid')}
            </span>
          </div>
        </SettingsRow>
      )}
    </>
  )
}

export function AppearanceSection() {
  const t = useT()
  const appearance = useSettingsStore((state) => state.settings.appearance)
  const update = useUpdate(t)
  const themes: Array<{ value: ThemeMode; label: string; icon: typeof SunIcon }> = [
    { value: 'light', label: t('theme.light'), icon: SunIcon },
    { value: 'dark', label: t('theme.dark'), icon: MoonIcon },
    { value: 'system', label: t('theme.system'), icon: MonitorIcon }
  ]
  return (
    <>
      <SettingsGroup title={t('appearance.themeGroup')}>
        <SettingsRow
          label={t('appearance.colorTheme')}
          description={t('appearance.colorThemeHint')}
        >
          <ToggleGroup
            value={[appearance.theme]}
            onValueChange={(value) =>
              value[0] && void update({ appearance: { theme: value[0] as ThemeMode } })
            }
            variant="outline"
            size="sm"
          >
            {themes.map((theme) => (
              <ToggleGroupItem key={theme.value} value={theme.value} aria-label={theme.label}>
                <theme.icon />
                {theme.label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </SettingsRow>
      </SettingsGroup>
      <SettingsGroup title={t('appearance.interface')}>
        <SettingsRow label={t('appearance.fontSize')}>
          <SelectSetting
            label={t('appearance.fontSize')}
            value={appearance.fontSize}
            items={[
              { value: 'small', label: t('fontSize.small') },
              { value: 'default', label: t('fontSize.default') },
              { value: 'large', label: t('fontSize.large') }
            ]}
            onChange={(fontSize) => void update({ appearance: { fontSize } })}
          />
        </SettingsRow>
        <SettingsRow label={t('appearance.density')} description={t('appearance.densityHint')}>
          <SelectSetting
            label={t('appearance.density')}
            value={appearance.density}
            items={[
              { value: 'comfortable', label: t('density.comfortable') },
              { value: 'compact', label: t('density.compact') }
            ]}
            onChange={(density) => void update({ appearance: { density } })}
          />
        </SettingsRow>
      </SettingsGroup>
      <SettingsGroup title={t('appearance.sidebar')}>
        <SettingsRow label={t('appearance.collapseSidebar')}>
          <Switch
            aria-label={t('appearance.collapseSidebar')}
            checked={appearance.sidebarCollapsed}
            onCheckedChange={(sidebarCollapsed) =>
              void update({ appearance: { sidebarCollapsed } })
            }
          />
        </SettingsRow>
        <SettingsRow label={t('appearance.showFavorites')}>
          <Switch
            aria-label={t('appearance.showFavorites')}
            checked={appearance.showFavoriteProjects}
            onCheckedChange={(showFavoriteProjects) =>
              void update({ appearance: { showFavoriteProjects } })
            }
          />
        </SettingsRow>
        <SettingsRow
          label={t('appearance.favoritesView')}
          description={t('appearance.favoritesViewHint')}
        >
          <SelectSetting
            label={t('appearance.favoritesView')}
            value={appearance.favoriteProjectsView}
            items={[
              { value: 'list', label: t('favoritesView.list') },
              { value: 'grid', label: t('favoritesView.grid') }
            ]}
            onChange={(favoriteProjectsView) =>
              void update({ appearance: { favoriteProjectsView } })
            }
          />
        </SettingsRow>
      </SettingsGroup>
    </>
  )
}

export function EditorSection() {
  const t = useT()
  const editor = useSettingsStore((state) => state.settings.editor)
  const update = useUpdate(t)
  return (
    <>
      <p className="text-muted-foreground mb-4 text-sm">{t('editor.note')}</p>
      <SettingsGroup title={t('editor.mode')}>
        <SettingsRow label={t('editor.defaultMode')}>
          <SelectSetting
            label={t('editor.defaultMode')}
            value={editor.defaultMode}
            items={[
              { value: 'visual', label: t('editor.visual') },
              { value: 'source', label: t('editor.source') },
              { value: 'split', label: t('editor.split') }
            ]}
            onChange={(defaultMode) => void update({ editor: { defaultMode } })}
          />
        </SettingsRow>
      </SettingsGroup>
      <SettingsGroup title={t('editor.typography')}>
        <SettingsRow label={t('editor.fontFamily')}>
          <SelectSetting
            label={t('editor.fontFamily')}
            value={editor.fontFamily}
            items={[
              { value: 'Inter Variable', label: 'Inter' },
              { value: 'Outfit Variable', label: 'Outfit' },
              { value: 'Segoe UI', label: 'Segoe UI' },
              { value: 'Cascadia Code', label: 'Cascadia Code' }
            ]}
            onChange={(fontFamily) => void update({ editor: { fontFamily } })}
          />
        </SettingsRow>
        <SettingsRow label={t('editor.fontSize')}>
          <NumberSetting
            label={t('editor.fontSize')}
            value={editor.fontSize}
            min={10}
            max={32}
            onChange={(fontSize) => void update({ editor: { fontSize } })}
          />
        </SettingsRow>
        <SettingsRow label={t('editor.lineHeight')}>
          <NumberSetting
            label={t('editor.lineHeight')}
            value={editor.lineHeight}
            min={1}
            max={3}
            step={0.1}
            onChange={(lineHeight) => void update({ editor: { lineHeight } })}
          />
        </SettingsRow>
      </SettingsGroup>
      <SettingsGroup title={t('editor.behaviour')}>
        <SettingsRow label={t('editor.autosaveInterval')}>
          <NumberSetting
            label={t('editor.autosaveInterval')}
            value={editor.autosaveIntervalMs}
            min={500}
            max={60000}
            step={100}
            onChange={(autosaveIntervalMs) => void update({ editor: { autosaveIntervalMs } })}
          />
        </SettingsRow>
        <SettingsRow label={t('editor.spellcheck')}>
          <Switch
            aria-label={t('editor.spellcheck')}
            checked={editor.spellcheck}
            onCheckedChange={(spellcheck) => void update({ editor: { spellcheck } })}
          />
        </SettingsRow>
        <SettingsRow label={t('editor.wordWrap')} description={t('editor.wordWrapHint')}>
          <Switch
            aria-label={t('editor.wordWrap')}
            checked={editor.wordWrap}
            onCheckedChange={(wordWrap) => void update({ editor: { wordWrap } })}
          />
        </SettingsRow>
        <SettingsRow label={t('editor.lineNumbers')} description={t('editor.lineNumbersHint')}>
          <Switch
            aria-label={t('editor.lineNumbers')}
            checked={editor.showLineNumbers}
            onCheckedChange={(showLineNumbers) => void update({ editor: { showLineNumbers } })}
          />
        </SettingsRow>
      </SettingsGroup>
    </>
  )
}

export function SecuritySection() {
  const t = useT()
  const security = useSettingsStore((state) => state.settings.security)
  const update = useUpdate(t)
  const vault = useVaultStore((state) => state.status)
  const applyVault = useVaultStore((state) => state.apply)
  const openRecoveryDialog = useVaultStore((state) => state.openRecoveryDialog)
  const [changingMaster, setChangingMaster] = useState(false)
  const [pinOpen, setPinOpen] = useState(false)
  return (
    <>
      <div className="mb-4 flex gap-2 rounded-md border border-amber-500/30 bg-amber-500/5 p-3 text-xs">
        <TriangleAlertIcon className="mt-0.5 size-3.5 shrink-0 text-amber-600" />
        <span>{t('security.notice')}</span>
      </div>
      <SettingsGroup title={t('security.masterPassword')}>
        <SettingsRow
          label={t('security.changeMaster')}
          description={vault.locked ? t('security.unlockFirst') : undefined}
          disabled={!vault.initialized || vault.locked}
        >
          <Button
            variant="outline"
            size="sm"
            disabled={!vault.initialized || vault.locked}
            onClick={() => setChangingMaster(true)}
          >
            {t('common.change')}
          </Button>
        </SettingsRow>
        <SettingsRow
          label={t('security.pin')}
          description={
            !vault.pinAvailable
              ? t('security.pinNotAvailable')
              : vault.pinEnabled
                ? t('security.pinOn')
                : t('security.pinHint')
          }
          disabled={!vault.pinAvailable || !vault.initialized}
        >
          {vault.pinEnabled ? (
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                void notely.vault
                  .disablePin()
                  .then((status) => {
                    applyVault(status)
                    toast.success(t('security.pinRemoved'))
                  })
                  .catch(() => toast.error(t('settings.saveFailed')))
              }
            >
              {t('security.removePin')}
            </Button>
          ) : (
            <Button
              variant="outline"
              size="sm"
              disabled={!vault.pinAvailable || !vault.initialized || vault.locked}
              onClick={() => setPinOpen(true)}
            >
              {t('common.configure')}
            </Button>
          )}
        </SettingsRow>
        <SettingsRow
          label={t('recovery.settingsTitle')}
          description={
            vault.locked
              ? t('security.unlockFirst')
              : vault.recoveryKeyEnabled
                ? t('recovery.settingsOn')
                : t('recovery.settingsOff')
          }
          disabled={!vault.initialized || vault.locked}
        >
          <Button
            variant="outline"
            size="sm"
            disabled={!vault.initialized || vault.locked}
            onClick={openRecoveryDialog}
          >
            {vault.recoveryKeyEnabled ? t('recovery.recreate') : t('recovery.create')}
          </Button>
        </SettingsRow>
        <SettingsRow label={t('security.backup')} description={t('security.backupHint')}>
          <VaultBackupButtons disabled={!vault.initialized || vault.locked} />
        </SettingsRow>
      </SettingsGroup>
      <ChangeMasterPasswordDialog open={changingMaster} onOpenChange={setChangingMaster} />
      <PinDialog open={pinOpen} onOpenChange={setPinOpen} />
      <SettingsGroup title={t('security.autoLock')}>
        <SettingsRow label={t('security.lockAfter')}>
          <NumberSetting
            label={t('security.lockAfter')}
            value={security.autoLockTimeoutMinutes}
            min={1}
            max={240}
            onChange={(autoLockTimeoutMinutes) =>
              void update({ security: { autoLockTimeoutMinutes } })
            }
          />
        </SettingsRow>
        <SettingsRow label={t('security.clipboard')} description={t('security.clipboardHint')}>
          <NumberSetting
            label={t('security.clipboard')}
            value={security.clipboardTimeoutSeconds}
            min={5}
            max={300}
            onChange={(clipboardTimeoutSeconds) =>
              void update({ security: { clipboardTimeoutSeconds } })
            }
          />
        </SettingsRow>
        <SettingsRow label={t('security.lockWindows')}>
          <Switch
            aria-label={t('security.lockWindows')}
            checked={security.lockOnWindowsLock}
            onCheckedChange={(lockOnWindowsLock) =>
              void update({ security: { lockOnWindowsLock } })
            }
          />
        </SettingsRow>
        <SettingsRow label={t('security.lockSuspend')}>
          <Switch
            aria-label={t('security.lockSuspend')}
            checked={security.lockOnSuspend}
            onCheckedChange={(lockOnSuspend) => void update({ security: { lockOnSuspend } })}
          />
        </SettingsRow>
        <SettingsRow label={t('security.lockMinimize')}>
          <Switch
            aria-label={t('security.lockMinimize')}
            checked={security.lockOnMinimize}
            onCheckedChange={(lockOnMinimize) => void update({ security: { lockOnMinimize } })}
          />
        </SettingsRow>
      </SettingsGroup>
    </>
  )
}

export function StorageSection() {
  const t = useT()
  const { info, loading, error, reload } = useAppInfo()
  const [usage, setUsage] = useState<StorageUsage | null>(null)
  const [usageError, setUsageError] = useState<string | null>(null)

  useEffect(() => {
    notely.storage
      .getUsage()
      .then(setUsage)
      .catch(() => setUsageError(t('storage.usageError')))
  }, [t])

  const databaseInfo = info
    ? t('storage.databaseInfo', {
        path: info.paths.database,
        version: info.versions.sqlite,
        journal: info.database.journalMode.toUpperCase(),
        count: info.database.appliedMigrations,
        fts: info.database.fts5 ? t('storage.ftsAvailable') : t('storage.ftsMissing')
      })
    : undefined

  return (
    <>
      <SettingsGroup title={t('storage.dataDirectory')}>
        <SettingsRow
          label={t('storage.current')}
          description={loading ? undefined : (error ?? info?.paths.dataRoot)}
        >
          <Button
            variant="outline"
            size="sm"
            disabled={!isElectron}
            onClick={() =>
              void notely.shell
                .openLocation('dataRoot')
                .catch(() => toast.error(t('storage.openFailed')))
            }
          >
            <FolderOpenIcon />
            {t('common.open')}
          </Button>
        </SettingsRow>
        <SettingsRow label={t('storage.change')} description={t('storage.changeHint')}>
          <DataDirectoryButton />
        </SettingsRow>
        <SettingsRow label={t('storage.database')} description={databaseInfo}>
          <Button variant="ghost" size="icon" aria-label={t('storage.refresh')} onClick={reload}>
            <RefreshCwIcon />
          </Button>
        </SettingsRow>
      </SettingsGroup>
      <SettingsGroup title={t('storage.usage')}>
        {usageError ? (
          <div className="text-destructive flex items-center gap-2 py-3 text-sm">
            <TriangleAlertIcon className="size-4" />
            {usageError}
          </div>
        ) : usage === null ? (
          <div className="flex flex-col gap-2 py-3">
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-4 w-1/3" />
          </div>
        ) : (
          <>
            <SettingsRow label={t('storage.total')} className="font-medium">
              {formatBytes(usage.totalBytes)}
            </SettingsRow>
            {usage.directories
              .filter((entry) => entry.key !== 'favicons')
              .map((entry) => (
                <SettingsRow key={entry.key} label={entry.key} description={entry.path}>
                  <span className="text-muted-foreground text-sm tabular-nums">
                    {formatBytes(entry.bytes)} · {t('storage.files', { count: entry.files })}
                  </span>
                </SettingsRow>
              ))}
          </>
        )}
      </SettingsGroup>
    </>
  )
}

export function BackupSection() {
  const t = useT()
  const backup = useSettingsStore((state) => state.settings.backup)
  const update = useUpdate(t)
  const { overview, reload } = useBackupOverview()
  return (
    <>
      <SettingsGroup title={t('backup.manual')}>
        <div className="flex flex-col gap-2 p-1">
          <p className="text-muted-foreground text-xs">{t('backup.createHint')}</p>
          <BackupActions overview={overview} reload={reload} />
        </div>
      </SettingsGroup>
      <SettingsGroup title={t('backup.automatic')}>
        <SettingsRow label={t('backup.automaticLabel')} description={t('backup.automaticHint')}>
          <Switch
            aria-label={t('backup.automaticLabel')}
            checked={backup.automaticBackup}
            onCheckedChange={(automaticBackup) => void update({ backup: { automaticBackup } })}
          />
        </SettingsRow>
        <SettingsRow label={t('backup.frequency')} disabled={!backup.automaticBackup}>
          <SelectSetting
            label={t('backup.frequency')}
            value={backup.frequency}
            items={[
              { value: 'daily', label: t('backup.daily') },
              { value: 'weekly', label: t('backup.weekly') },
              { value: 'monthly', label: t('backup.monthly') }
            ]}
            onChange={(frequency) => void update({ backup: { frequency } })}
          />
        </SettingsRow>
        <SettingsRow label={t('backup.retention')}>
          <NumberSetting
            label={t('backup.retention')}
            value={backup.retention}
            min={1}
            max={100}
            onChange={(retention) => void update({ backup: { retention } })}
          />
        </SettingsRow>
        <SettingsRow
          label={t('backup.location')}
          description={overview?.directory ?? backup.location ?? t('backup.locationDefault')}
        >
          <BackupLocationButtons
            custom={backup.location !== null}
            onChanged={() => void reload()}
          />
        </SettingsRow>
      </SettingsGroup>
    </>
  )
}

export function ShortcutsSection() {
  return <ShortcutSettings />
}

export function AboutSection() {
  const t = useT()
  const { info, loading } = useAppInfo()
  const reset = useSettingsStore((state) => state.reset)
  const row = (label: string, value?: string) => (
    <SettingsRow label={label}>
      {loading ? (
        <Skeleton className="h-4 w-24" />
      ) : (
        <span className="text-muted-foreground text-sm select-text">{value ?? '—'}</span>
      )}
    </SettingsRow>
  )
  return (
    <>
      <SettingsGroup>
        {row(t('about.application'), APP_NAME)}
        {row(t('about.version'), info?.version)}
        {row(t('about.author'), APP_AUTHOR)}
        {row(t('about.license'), t('about.licenseValue'))}
      </SettingsGroup>
      <SettingsGroup title={t('updates.title')}>
        <UpdateSettings />
      </SettingsGroup>
      <SettingsGroup title={t('about.runtime')}>
        {row('Electron', info?.versions.electron)}
        {row('Chromium', info?.versions.chrome)}
        {row('Node.js', info?.versions.node)}
        {row('SQLite', info?.versions.sqlite)}
        {row(
          t('about.platform'),
          info
            ? `${info.platform} ${info.arch}${info.isPackaged ? '' : ` ${t('about.development')}`}`
            : undefined
        )}
      </SettingsGroup>
      <SettingsGroup title={t('about.thirdParty')}>
        <div className="text-muted-foreground py-3 text-sm">{t('about.thirdPartyText')}</div>
      </SettingsGroup>
      <Separator className="my-4" />
      <SettingsRow label={t('about.reset')} description={t('about.resetHint')}>
        <Button
          variant="outline"
          size="sm"
          onClick={() =>
            void reset()
              .then(() => toast.success(t('about.resetDone')))
              .catch(() => toast.error(t('about.resetFailed')))
          }
        >
          {t('common.reset')}
        </Button>
      </SettingsRow>
    </>
  )
}
