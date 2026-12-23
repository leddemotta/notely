import { useEffect, useState } from 'react'
import { CopyIcon, KeyRoundIcon, RefreshCwIcon, ShieldCheckIcon } from 'lucide-react'
import type { McpIntegration } from '@shared/utils/mcp-config'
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
import { AntigravityLogo, ClaudeLogo, OpenAiLogo } from '@/components/shared/brand-logos'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useT } from '@/i18n'
import { notely } from '@/lib/notely-api'
import { useSettingsStore } from '@/stores/settings-store'
import { TestButton, TestResultLine } from './mcp-connection-test'
import { connectedOf, useConnectionTest } from './mcp-hooks'
import { OpenAiPanel } from './mcp-openai-panel'
import { ConnectionLine, Snippet } from './mcp-snippet'
import { McpToolsList } from './mcp-tools-list'

/** Live dot on a tab while one of its apps is connected. */
function LiveDot({ on }: { on: boolean }) {
  if (!on) return null
  return <span aria-hidden className="size-1.5 rounded-full bg-emerald-500" />
}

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

/**
 * Settings › AI agents: the local MCP endpoint, with one tab per family of apps (Claude,
 * Antigravity, ChatGPT / Codex) and the list of tools agents can call.
 */
export function AiAgentsSection(): React.JSX.Element {
  const t = useT()
  const state = useMcpState()
  const enabled = useSettingsStore((store) => store.settings.mcp.enabled)
  const update = useSettingsStore((store) => store.update)
  const [confirmRegenerate, setConfirmRegenerate] = useState(false)
  const [integration, setIntegration] = useState<McpIntegration>('claude')
  const test = useConnectionTest('bridge')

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
            <div className="flex items-center justify-between gap-6 py-3">
              <div className="min-w-0">
                <div className="text-sm font-medium">{t('mcp.testTitle')}</div>
                <div className="text-muted-foreground text-xs">{t('mcp.testHint')}</div>
              </div>
              <TestButton running={test.running} onClick={() => void test.run()} />
            </div>
            <TestResultLine result={test.result} />
          </div>

          <Tabs
            value={integration}
            onValueChange={(value) => setIntegration(value as McpIntegration)}
            className="mt-4"
          >
            {/* Same line tabs as inside a project (Notes, Tasks, Links…). */}
            <div className="border-b">
              <TabsList variant="line" aria-label={t('mcp.tabsLabel')}>
                <TabsTrigger value="claude">
                  <ClaudeLogo />
                  {t('mcp.tabClaude')}
                  <LiveDot on={connectedOf(state, 'claude').length > 0} />
                </TabsTrigger>
                <TabsTrigger value="antigravity">
                  <AntigravityLogo />
                  {t('mcp.tabAntigravity')}
                  <LiveDot on={connectedOf(state, 'antigravity').length > 0} />
                </TabsTrigger>
                <TabsTrigger value="openai">
                  <OpenAiLogo />
                  {t('mcp.tabOpenAi')}
                  <LiveDot on={connectedOf(state, 'openai').length > 0} />
                </TabsTrigger>
              </TabsList>
            </div>
            <TabsContent value="claude">
              <div className="divide-y rounded-lg border px-4">
                <ConnectionLine clients={connectedOf(state, 'claude')} />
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
              </div>
            </TabsContent>
            <TabsContent value="antigravity">
              <div className="divide-y rounded-lg border px-4">
                <ConnectionLine clients={connectedOf(state, 'antigravity')} />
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
              </div>
            </TabsContent>
            <TabsContent value="openai">
              <OpenAiPanel state={state} bridgePath={bridgePath} copy={copy} />
            </TabsContent>
          </Tabs>
          {connectedOf(state, 'other').length > 0 && (
            <ConnectionLine clients={connectedOf(state, 'other')} />
          )}
          <p className="text-muted-foreground py-3 text-xs [overflow-wrap:anywhere]">
            {t('mcp.nodeRequired', { path: bridgePath })}
          </p>
        </div>
      )}

      {enabled && state?.hasToken && <McpToolsList />}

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
