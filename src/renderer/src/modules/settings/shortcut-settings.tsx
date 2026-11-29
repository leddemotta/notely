import { useState } from 'react'
import { RotateCcwIcon } from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Kbd, KbdGroup } from '@/components/ui/kbd'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from '@/components/ui/table'
import { useT } from '@/i18n'
import {
  RESERVED_KEYS,
  SHORTCUTS,
  comboFromEvent,
  resolveShortcut,
  shortcutKeys
} from '@/lib/shortcuts'
import { cn } from '@/lib/utils'
import { useSettingsStore } from '@/stores/settings-store'

/** Settings › Keyboard Shortcuts: rebind global shortcuts, editor ones are listed read-only. */
export function ShortcutSettings(): React.JSX.Element {
  const t = useT()
  const bindings = useSettingsStore((state) => state.settings.shortcuts.bindings)
  const update = useSettingsStore((state) => state.update)
  const [recording, setRecording] = useState<string | null>(null)

  const save = (next: Record<string, string>) =>
    update({ shortcuts: { bindings: next } }).catch(() => toast.error(t('settings.saveFailed')))

  const assign = (id: string, keys: string) => {
    if (RESERVED_KEYS.has(keys)) {
      toast.error(t('shortcuts.reserved', { keys }))
      return
    }
    const clash = SHORTCUTS.find(
      (item) =>
        item.id !== id && item.scope === 'global' && resolveShortcut(item.id, bindings) === keys
    )
    if (clash) {
      toast.error(t('shortcuts.conflict', { keys, action: t(clash.action) }))
      return
    }
    const defaults = SHORTCUTS.find((item) => item.id === id)?.keys
    const next = { ...bindings }
    if (keys === defaults) delete next[id]
    else next[id] = keys
    void save(next)
    toast.success(t('shortcuts.saved'))
  }

  const reset = (id: string) => {
    const next = { ...bindings }
    delete next[id]
    void save(next)
  }

  return (
    <>
      <div className="mb-3 flex items-center justify-between gap-4">
        <p className="text-muted-foreground text-sm">{t('shortcuts.note')}</p>
        <Button
          variant="outline"
          size="sm"
          disabled={Object.keys(bindings).length === 0}
          onClick={() => {
            void save({})
            toast.success(t('shortcuts.restored'))
          }}
        >
          {t('shortcuts.restore')}
        </Button>
      </div>
      <div className="rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t('shortcuts.action')}</TableHead>
              <TableHead>{t('shortcuts.scope')}</TableHead>
              <TableHead className="text-right">{t('shortcuts.shortcut')}</TableHead>
              <TableHead className="w-10" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {SHORTCUTS.map((shortcut) => {
              const keys = resolveShortcut(shortcut.id, bindings)
              const custom = bindings[shortcut.id] !== undefined
              const isRecording = recording === shortcut.id
              return (
                <TableRow key={shortcut.id}>
                  <TableCell>{t(shortcut.action)}</TableCell>
                  <TableCell>
                    <Badge variant="outline">{t(`scope.${shortcut.scope}`)}</Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    {shortcut.customizable ? (
                      <button
                        type="button"
                        data-shortcut-recorder
                        className={cn(
                          'hover:bg-accent focus-visible:ring-ring/50 inline-flex min-h-7 items-center rounded-md px-1.5 outline-none focus-visible:ring-2',
                          isRecording && 'ring-primary/60 ring-2'
                        )}
                        title={t('shortcuts.change', { action: t(shortcut.action) })}
                        onClick={() => setRecording(isRecording ? null : shortcut.id)}
                        onBlur={() => setRecording(null)}
                        onKeyDown={(event) => {
                          if (!isRecording) return
                          event.preventDefault()
                          event.stopPropagation()
                          if (event.key === 'Escape') {
                            setRecording(null)
                            return
                          }
                          const combo = comboFromEvent(event.nativeEvent)
                          if (!combo) return
                          setRecording(null)
                          assign(shortcut.id, combo)
                        }}
                      >
                        {isRecording ? (
                          <span className="text-muted-foreground text-xs">
                            {t('shortcuts.pressKeys')}
                          </span>
                        ) : (
                          <>
                            <KbdGroup>
                              {shortcutKeys(keys).map((key) => (
                                <Kbd key={key} className={cn(custom && 'text-primary')}>
                                  {key}
                                </Kbd>
                              ))}
                            </KbdGroup>
                            <span className="sr-only">
                              {t('shortcuts.change', { action: t(shortcut.action) })}
                            </span>
                          </>
                        )}
                      </button>
                    ) : (
                      <KbdGroup className="px-1.5">
                        {shortcutKeys(keys).map((key) => (
                          <Kbd key={key}>{key}</Kbd>
                        ))}
                      </KbdGroup>
                    )}
                  </TableCell>
                  <TableCell>
                    {custom && (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-7"
                        aria-label={t('shortcuts.resetOne')}
                        onClick={() => reset(shortcut.id)}
                      >
                        <RotateCcwIcon className="size-3.5" />
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      </div>
    </>
  )
}
