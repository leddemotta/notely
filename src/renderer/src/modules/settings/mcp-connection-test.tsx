import { ActivityIcon, CheckCircle2Icon, XCircleIcon } from 'lucide-react'
import type { McpTestResult } from '@shared/schemas/mcp'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import { useT, type MessageKey } from '@/i18n'

const RESULT_KEYS: Record<McpTestResult['code'], MessageKey> = {
  ok: 'mcp.testOk',
  'node-missing': 'mcp.testNodeMissing',
  'node-too-old': 'mcp.testNodeTooOld',
  'not-running': 'mcp.testNotRunning',
  busy: 'mcp.testBusy',
  'token-refused': 'mcp.testTokenRefused',
  'not-configured': 'mcp.testNotConfigured',
  timeout: 'mcp.testTimeout',
  failed: 'mcp.testFailed'
}

export function TestButton({
  running,
  onClick
}: {
  running: boolean
  onClick: () => void
}): React.JSX.Element {
  const t = useT()
  return (
    <Button variant="outline" size="sm" disabled={running} onClick={onClick}>
      {running ? <Spinner /> : <ActivityIcon />}
      {running ? t('mcp.testing') : t('mcp.testConnection')}
    </Button>
  )
}

export function TestResultLine({ result }: { result: McpTestResult | null }) {
  const t = useT()
  if (!result) return null
  return (
    <p
      role="status"
      data-slot="mcp-test-result"
      className={
        result.ok
          ? 'flex items-start gap-2 py-3 text-xs text-emerald-700 dark:text-emerald-400'
          : 'text-destructive flex items-start gap-2 py-3 text-xs'
      }
    >
      {result.ok ? (
        <CheckCircle2Icon className="mt-0.5 size-4 shrink-0" />
      ) : (
        <XCircleIcon className="mt-0.5 size-4 shrink-0" />
      )}
      <span>
        {t(RESULT_KEYS[result.code], {
          node: result.nodeVersion ?? '',
          count: result.toolCount,
          ms: result.durationMs
        })}
      </span>
    </p>
  )
}
