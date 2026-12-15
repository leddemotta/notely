import { useEffect, useState } from 'react'
import { CopyIcon, KeyRoundIcon, RefreshCwIcon, ShieldCheckIcon } from 'lucide-react'
import { toast } from 'sonner'
import type { McpCopyKind, McpState } from '@shared/schemas/mcp'
import {
  agyCommand,
  antigravityConfig,
  claudeCodeCommand,
  claudeDesktopConfig,
  MASKED_TOKEN
} from '@shared/utils/mcp-config'
import {
  AlertDialog,
  AlertDialogBody,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle
} from '@/components/ui/alert-dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { useT } from '@/i18n'
import { notely } from '@/lib/notely-api'
import { useSettingsStore } from '@/stores/settings-store'

/** Mirrors the main-process MCP state (status only: the token never reaches the renderer). */
function useMcpState(): McpState | null {
  const [state, setState] = useState<McpState | null>(null)
  useEffect(() => {
    let active = true
    void notely.mcp
      .getState()
      .then((next) => active && setState(next))
      .catch(() => undefined)
    const unsubscribe = notely.mcp.onStateChanged((next) => setState(next))
    return () => {
      active = false
      unsubscribe()
    }
  }, [])
  return state
}

function Snippet({
  title,
  hint,
  text,
  copyLabel,
  onCopy
}: {
  title: string
  hint: string
  text: string
  copyLabel: string
  onCopy: () => void
}) {
  return (
    <div className="flex flex-col gap-2 py-3">
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="text-sm font-medium">{title}</div>
          <div className="text-muted-foreground text-xs">{hint}</div>
        </div>
        <Button variant="outline" size="sm" onClick={onCopy}>
          <CopyIcon />
          {copyLabel}
        </Button>
      </div>
      <pre className="bg-muted/50 overflow-x-auto rounded-md border p-3 font-mono text-xs [overflow-wrap:anywhere] whitespace-pre-wrap select-text">
        {text}
      </pre>
    </div>
  )
}

/** Settings › AI agents: the local MCP endpoint for Claude Code, Claude Desktop and others. */
export function AiAgentsSection(): React.JSX.Element {
  const t = useT()
  const state = useMcpState()
  const enabled = useSettingsStore((store) => store.settings.mcp.enabled)
  const update = useSettingsStore((store) => store.update)
  const [confirmRegenerate, setConfirmRegenerate] = useState(false)

  const copy = async (kind: McpCopyKind) => {
    try {
      await notely.mcp.copy(kind)
      toast.success(kind === 'token' ? t('mcp.tokenCopied') : t('mcp.configCopied'))
    } catch {
      toast.error(t('mcp.copyFailed'))
    }
  }

  const regenerate = async () => {
    setConfirmRegenerate(false)
    try {
      await notely.mcp.regenerateToken()
      toast.success(t('mcp.tokenRegenerated'))
    } catch {
      toast.error(t('mcp.copyFailed'))
    }
  }

  const statusBadge = (() => {
    if (!state || !enabled) return <Badge variant="outline">{t('mcp.statusOff')}</Badge>
    if (state.status === 'listening') {
      return <Badge>{t('mcp.statusListening', { count: state.clients })}</Badge>
    }
    if (state.status === 'error') return <Badge variant="destructive">{t('mcp.statusError')}</Badge>
    return <Badge variant="secondary">{t('mcp.statusStarting')}</Badge>
  })()

  const bridgePath = state?.bridgePath ?? ''

  return (
    <div data-slot="mcp-settings">
      <div className="mb-6">
        <div className="divide-y rounded-lg border px-4">
          <div className="flex items-center justify-between gap-6 py-3">
            <div className="min-w-0">
              <div className="text-sm font-medium">{t('mcp.enable')}</div>
              <div className="text-muted-foreground text-xs">{t('mcp.enableHint')}</div>
            </div>
            <div className="flex shrink-0 items-center gap-3">
              {statusBadge}
              <Switch
                aria-label={t('mcp.enable')}
                checked={enabled}
                disabled={state !== null && !state.protectionAvailable}
                onCheckedChange={(value) =>
                  void update({ mcp: { enabled: value } }).catch(() =>
                    toast.error(t('settings.saveFailed'))
                  )
                }
              />
            </div>
          </div>
          {state && !state.protectionAvailable && (
            <p className="text-destructive py-3 text-xs">{t('mcp.protectionUnavailable')}</p>
          )}
          {enabled && state?.status === 'error' && state.error && (
            <p className="text-destructive py-3 text-xs">{state.error}</p>
          )}
          <div className="text-muted-foreground flex items-start gap-2 py-3 text-xs">
            <ShieldCheckIcon className="mt-0.5 size-4 shrink-0" />
            <span>{t('mcp.scope')}</span>
          </div>
        </div>
      </div>

      {enabled && state?.hasToken && (
        <div className="mb-6">
          <h3 className="text-muted-foreground mb-1 text-xs font-medium uppercase">
            {t('mcp.connectTitle')}
          </h3>
          <div className="divide-y rounded-lg border px-4">
            <div className="flex items-center justify-between gap-6 py-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-sm font-medium">
                  <KeyRoundIcon className="text-muted-foreground size-4" />
                  {t('mcp.token')}
                  <span className="text-muted-foreground font-mono">{MASKED_TOKEN}</span>
                </div>
                <div className="text-muted-foreground text-xs">{t('mcp.tokenHint')}</div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <Button variant="outline" size="sm" onClick={() => void copy('token')}>
                  <CopyIcon />
                  {t('common.copy')}
                </Button>
                <Button variant="outline" size="sm" onClick={() => setConfirmRegenerate(true)}>
                  <RefreshCwIcon />
                  {t('mcp.regenerate')}
                </Button>
              </div>
            </div>
            <Snippet
              title={t('mcp.claudeCode')}
              hint={t('mcp.claudeCodeHint')}
              text={claudeCodeCommand(MASKED_TOKEN, bridgePath)}
              copyLabel={t('common.copy')}
              onCopy={() => void copy('claude-code')}
            />
            <Snippet
              title={t('mcp.claudeDesktop')}
              hint={t('mcp.claudeDesktopHint')}
              text={claudeDesktopConfig(MASKED_TOKEN, bridgePath)}
              copyLabel={t('common.copy')}
              onCopy={() => void copy('claude-desktop')}
            />
            <Snippet
              title={t('mcp.agy')}
              hint={t('mcp.agyHint')}
              text={agyCommand(MASKED_TOKEN, bridgePath)}
              copyLabel={t('common.copy')}
              onCopy={() => void copy('agy')}
            />
            <Snippet
              title={t('mcp.antigravity')}
              hint={t('mcp.antigravityHint')}
              text={antigravityConfig(MASKED_TOKEN, bridgePath)}
              copyLabel={t('common.copy')}
              onCopy={() => void copy('antigravity')}
            />
            <p className="text-muted-foreground py-3 text-xs [overflow-wrap:anywhere]">
              {t('mcp.nodeRequired', { path: bridgePath })}
            </p>
          </div>
        </div>
      )}

      <AlertDialog open={confirmRegenerate} onOpenChange={setConfirmRegenerate}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('mcp.regenerateTitle')}</AlertDialogTitle>
          </AlertDialogHeader>
          <AlertDialogBody>
            <AlertDialogDescription>{t('mcp.regenerateDescription')}</AlertDialogDescription>
          </AlertDialogBody>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
            <Button variant="destructive" onClick={() => void regenerate()}>
              {t('mcp.regenerate')}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
