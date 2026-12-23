import { CheckCircle2Icon, CircleDashedIcon, CopyIcon } from 'lucide-react'
import type { McpState } from '@shared/schemas/mcp'
import type { McpClientKind } from '@shared/utils/mcp-config'
import { Button } from '@/components/ui/button'
import { useT, type MessageKey } from '@/i18n'

/** A ready-to-paste setup (shown with a masked token; Copy puts the real one on the clipboard). */
export function Snippet({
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
}): React.JSX.Element {
  return (
    <div className="flex flex-col gap-2 py-3">
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="text-sm font-medium">{title}</div>
          <div className="text-muted-foreground text-xs">{hint}</div>
        </div>
        <Button variant="outline" size="sm" className="shrink-0" onClick={onCopy}>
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

const CLIENT_LABELS: Record<McpClientKind, MessageKey> = {
  'claude-code': 'mcp.claudeCode',
  'claude-desktop': 'mcp.claudeDesktop',
  antigravity: 'mcp.tabAntigravity',
  codex: 'mcp.clientCodex',
  chatgpt: 'mcp.clientChatgpt',
  test: 'mcp.clientOther',
  other: 'mcp.clientOther'
}

/** "Connected now: Codex (codex-mcp-client)" or "Not connected right now". */
export function ConnectionLine({
  clients,
  idle
}: {
  clients: McpState['connectedClients']
  idle?: string
}): React.JSX.Element {
  const t = useT()
  const names = clients.map((client) => `${t(CLIENT_LABELS[client.kind])} (${client.name})`)
  return (
    <div
      data-slot="mcp-connection-line"
      className="text-muted-foreground flex items-start gap-2 py-3 text-xs"
    >
      {clients.length > 0 ? (
        <CheckCircle2Icon className="mt-0.5 size-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
      ) : (
        <CircleDashedIcon className="mt-0.5 size-4 shrink-0" />
      )}
      <span>
        {clients.length > 0
          ? t('mcp.connectedNow', { names: names.join(', ') })
          : (idle ?? t('mcp.notConnectedNow'))}
      </span>
    </div>
  )
}
