import { useCallback, useEffect, useState } from 'react'
import {
  ExternalLinkIcon,
  GlobeIcon,
  MonitorIcon,
  TriangleAlertIcon,
  WandSparklesIcon
} from 'lucide-react'
import { toast } from 'sonner'
import type { CodexConfigState, CodexStatus, McpCopyKind, McpState } from '@shared/schemas/mcp'
import {
  codexCommand,
  codexConfigToml,
  MASKED_TOKEN,
  TUNNEL_ID_PATTERN,
  TUNNEL_ID_PLACEHOLDER,
  tunnelSetup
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
import { Input } from '@/components/ui/input'
import { useT, type MessageKey } from '@/i18n'
import { notely } from '@/lib/notely-api'
import { TestButton, TestResultLine } from './mcp-connection-test'
import { connectedOf, useConnectionTest } from './mcp-hooks'
import { ConnectionLine, Snippet } from './mcp-snippet'

const CODEX_DOCS = 'https://developers.openai.com/codex/mcp/'
const TUNNEL_DOCS = 'https://developers.openai.com/api/docs/guides/secure-mcp-tunnels'

const STATE_KEYS: Record<CodexConfigState, MessageKey> = {
  'no-file': 'mcp.codexStateNoFile',
  missing: 'mcp.codexStateMissing',
  configured: 'mcp.codexStateConfigured',
  outdated: 'mcp.codexStateOutdated',
  unsupported: 'mcp.codexStateUnsupported',
  unreadable: 'mcp.codexStateUnreadable'
}

function DocsLink({ url, label }: { url: string; label: string }) {
  const t = useT()
  return (
    <Button
      variant="link"
      size="xs"
      className="h-auto px-0"
      onClick={() =>
        void notely.shell.openExternal(url).catch(() => toast.error(t('common.linkFailed')))
      }
    >
      {label}
      <ExternalLinkIcon />
    </Button>
  )
}

/** Settings › AI agents › ChatGPT / Codex: Codex CLI, IDE and ChatGPT desktop share config.toml. */
export function OpenAiPanel({
  state,
  bridgePath,
  copy
}: {
  state: McpState | null
  bridgePath: string
  copy: (kind: McpCopyKind) => Promise<void>
}): React.JSX.Element {
  const t = useT()
  const [status, setStatus] = useState<CodexStatus | null>(null)
  const [confirm, setConfirm] = useState(false)
  const [configuring, setConfiguring] = useState(false)
  const [tunnelId, setTunnelId] = useState('')
  const test = useConnectionTest('codex')
  const clients = connectedOf(state, 'openai')
  const desktopClients = clients.filter((client) => client.kind === 'codex')
  const webClients = clients.filter((client) => client.kind === 'chatgpt')
  const tunnelValid = TUNNEL_ID_PATTERN.test(tunnelId.trim())

  const refresh = useCallback(() => {
    void notely.mcp
      .codexStatus()
      .then(setStatus)
      .catch(() => setStatus(null))
  }, [])

  // The file can change outside Notely (codex mcp add, by hand): re-read it on every token change.
  useEffect(refresh, [refresh, state?.hasToken])

  const configure = async () => {
    setConfirm(false)
    setConfiguring(true)
    try {
      const outcome = await notely.mcp.configureCodex()
      setStatus(outcome.status)
      if (!outcome.changed) toast.success(t('mcp.codexUnchanged'))
      else if (outcome.backupPath) {
        toast.success(t('mcp.codexConfigured'), {
          description: t('mcp.codexBackup', { path: outcome.backupPath })
        })
      } else toast.success(t('mcp.codexConfigured'))
    } catch (error) {
      toast.error(t('mcp.codexConfigureFailed'), {
        description: error instanceof Error ? error.message : undefined
      })
      refresh()
    } finally {
      setConfiguring(false)
    }
  }

  const copyTunnel = async () => {
    try {
      await notely.mcp.copyTunnel({ tunnelId: tunnelId.trim() })
      toast.success(t('mcp.configCopied'))
    } catch {
      toast.error(t('mcp.copyFailed'))
    }
  }

  const configPath = status?.configPath ?? '%USERPROFILE%\\.codex\\config.toml'
  const canConfigure =
    status !== null && status.state !== 'unsupported' && status.state !== 'unreadable'

  return (
    <div className="flex flex-col gap-4" data-slot="mcp-openai">
      <div className="divide-y rounded-lg border px-4">
        <div className="flex items-center justify-between gap-6 py-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-sm font-medium">
              {t('mcp.codexTitle')}
              {status && (
                <Badge variant={status.state === 'configured' ? 'default' : 'outline'}>
                  {status.state === 'configured'
                    ? t('mcp.codexBadgeConfigured')
                    : t('mcp.codexBadgeNotConfigured')}
                </Badge>
              )}
            </div>
            <div className="text-muted-foreground text-xs [overflow-wrap:anywhere] select-text">
              {configPath}
            </div>
            {status && (
              <div className="text-muted-foreground mt-1 text-xs">
                {t(STATE_KEYS[status.state])}
              </div>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Button
              size="sm"
              disabled={!canConfigure || configuring || status?.state === 'configured'}
              onClick={() => setConfirm(true)}
            >
              <WandSparklesIcon />
              {t('mcp.codexConfigure')}
            </Button>
            <TestButton running={test.running} onClick={() => void test.run()} />
          </div>
        </div>
        <TestResultLine result={test.result} />
        <ConnectionLine clients={desktopClients} />
        <Snippet
          title={t('mcp.codexCli')}
          hint={t('mcp.codexCliHint')}
          text={codexCommand(MASKED_TOKEN, bridgePath)}
          copyLabel={t('common.copy')}
          onCopy={() => void copy('codex').then(refresh)}
        />
        <Snippet
          title={t('mcp.codexToml')}
          hint={t('mcp.codexTomlHint', { path: configPath })}
          text={codexConfigToml(MASKED_TOKEN, bridgePath)}
          copyLabel={t('mcp.copyConfiguration')}
          onCopy={() => void copy('codex-toml')}
        />
        <div className="flex items-start gap-2 py-3">
          <MonitorIcon className="text-muted-foreground mt-0.5 size-4 shrink-0" />
          <div className="min-w-0">
            <div className="text-sm font-medium">{t('mcp.chatgptDesktop')}</div>
            <div className="text-muted-foreground text-xs">{t('mcp.chatgptDesktopHint')}</div>
            <DocsLink url={CODEX_DOCS} label={t('mcp.openDocs')} />
          </div>
        </div>
      </div>

      <div className="divide-y rounded-lg border px-4" data-slot="mcp-chatgpt-web">
        <div className="flex items-start justify-between gap-6 py-3">
          <div className="flex min-w-0 items-start gap-2">
            <GlobeIcon className="text-muted-foreground mt-0.5 size-4 shrink-0" />
            <div className="min-w-0">
              <div className="text-sm font-medium">{t('mcp.chatgptWeb')}</div>
              <div className="text-muted-foreground text-xs">{t('mcp.chatgptWebHint')}</div>
            </div>
          </div>
          <Badge variant="outline" className="shrink-0">
            {t('mcp.chatgptWebBadge')}
          </Badge>
        </div>
        <div className="text-muted-foreground py-3 text-xs">
          <p>{t('mcp.tunnelRequirements')}</p>
          <DocsLink url={TUNNEL_DOCS} label={t('mcp.tunnelDocs')} />
        </div>
        <div className="flex items-start gap-2 py-3 text-xs text-amber-700 dark:text-amber-400">
          <TriangleAlertIcon className="mt-0.5 size-4 shrink-0" />
          <span>{t('mcp.tunnelWarning')}</span>
        </div>
        <div className="flex flex-col gap-2 py-3">
          <label htmlFor="mcp-tunnel-id" className="text-sm font-medium">
            {t('mcp.tunnelId')}
          </label>
          <div className="flex items-center gap-2">
            <Input
              id="mcp-tunnel-id"
              value={tunnelId}
              placeholder="tunnel_0123456789abcdef…"
              spellCheck={false}
              aria-invalid={tunnelId.trim().length > 0 && !tunnelValid}
              onChange={(event) => setTunnelId(event.target.value)}
              className="h-8 font-mono text-xs"
            />
          </div>
          {tunnelId.trim().length > 0 && !tunnelValid && (
            <p className="text-destructive text-xs">{t('mcp.tunnelIdInvalid')}</p>
          )}
        </div>
        <Snippet
          title={t('mcp.tunnelSetup')}
          hint={t('mcp.tunnelHint')}
          text={tunnelSetup(
            MASKED_TOKEN,
            bridgePath,
            tunnelValid ? tunnelId.trim() : TUNNEL_ID_PLACEHOLDER
          )}
          copyLabel={t('common.copy')}
          onCopy={() => {
            if (tunnelValid) void copyTunnel()
            else toast.error(t('mcp.tunnelIdInvalid'))
          }}
        />
        <ConnectionLine clients={webClients} idle={t('mcp.tunnelStatus')} />
      </div>

      <AlertDialog open={confirm} onOpenChange={setConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('mcp.codexConfigureTitle')}</AlertDialogTitle>
          </AlertDialogHeader>
          <AlertDialogBody>
            <AlertDialogDescription className="[overflow-wrap:anywhere]">
              {t('mcp.codexConfigureDescription', { path: configPath })}
            </AlertDialogDescription>
          </AlertDialogBody>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
            <Button onClick={() => void configure()}>{t('mcp.codexConfigure')}</Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
