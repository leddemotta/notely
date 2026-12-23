import { useState } from 'react'
import type { McpState, McpTestResult, McpTestTarget } from '@shared/schemas/mcp'
import { mcpIntegrationOf, type McpIntegration } from '@shared/utils/mcp-config'
import { notely } from '@/lib/notely-api'

/** Runs the bridge like a client would (main process) and keeps the last result. */
export function useConnectionTest(target: McpTestTarget) {
  const [running, setRunning] = useState(false)
  const [result, setResult] = useState<McpTestResult | null>(null)
  const run = async () => {
    setRunning(true)
    try {
      setResult(await notely.mcp.testConnection(target))
    } catch {
      setResult({ ok: false, code: 'failed', nodeVersion: null, toolCount: 0, durationMs: 0 })
    } finally {
      setRunning(false)
    }
  }
  return { running, result, run }
}

/** Clients of one integration connected right now, by the name they sent (never guessed). */
export function connectedOf(
  state: McpState | null,
  integration: McpIntegration
): McpState['connectedClients'] {
  return (state?.connectedClients ?? []).filter(
    (client) => mcpIntegrationOf(client.kind) === integration
  )
}
