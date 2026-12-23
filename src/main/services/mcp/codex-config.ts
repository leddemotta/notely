import { promises as fs } from 'node:fs'
import { dirname, join } from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import { parse } from 'smol-toml'
import type { CodexConfigState, CodexConfigureResult, CodexStatus } from '@shared/schemas/mcp'
import { codexConfigToml, MCP_SERVER_NAME, MCP_TOKEN_ENV } from '@shared/utils/mcp-config'
import { writeFileAtomic } from '@main/utils/atomic-file'

/**
 * Notely's entry in OpenAI Codex's `config.toml` (`[mcp_servers.notely]`), which the Codex CLI,
 * the Codex IDE extension and the ChatGPT desktop app share. Writing it is opt-in (a button in
 * Settings), keeps every other line of the file as it was, and copies the old file first.
 *
 * The edit is textual, so comments and formatting survive, and it is checked by parsing: the file
 * must be valid TOML before, and after the edit everything except `mcp_servers.notely` must parse
 * to exactly the same values. Anything Notely cannot edit that way is left alone.
 */

export class CodexConfigError extends Error {
  constructor(
    readonly state: Extract<CodexConfigState, 'unsupported' | 'unreadable'>,
    message: string
  ) {
    super(message)
    this.name = 'CodexConfigError'
  }
}

/** `%CODEX_HOME%\config.toml` when set (as Codex resolves it), else `%USERPROFILE%\.codex\config.toml`. */
export function codexConfigPath(env: NodeJS.ProcessEnv, homeDir: string): string {
  const home = env.CODEX_HOME?.trim()
  return join(home ? home : join(homeDir, '.codex'), 'config.toml')
}

type TomlTable = Record<string, unknown>

function isTable(value: unknown): value is TomlTable {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function parseToml(text: string): TomlTable {
  try {
    return parse(text) as TomlTable
  } catch {
    throw new CodexConfigError('unreadable', 'config.toml is not valid TOML')
  }
}

function notelyEntry(doc: TomlTable): TomlTable | undefined {
  const servers = doc.mcp_servers
  if (!isTable(servers)) return undefined
  const entry = servers[MCP_SERVER_NAME]
  return isTable(entry) ? entry : undefined
}

/** The document without `mcp_servers.notely` (and without an `mcp_servers` table left empty by it). */
function withoutNotely(doc: TomlTable): TomlTable {
  const copy: TomlTable = { ...doc }
  if (isTable(copy.mcp_servers)) {
    const servers: TomlTable = { ...copy.mcp_servers }
    delete servers[MCP_SERVER_NAME]
    if (Object.keys(servers).length === 0) delete copy.mcp_servers
    else copy.mcp_servers = servers
  }
  return copy
}

export function inspectCodexConfig(
  text: string | null,
  expected: { token: string; bridgePath: string }
): CodexConfigState {
  if (text === null) return 'no-file'
  let doc: TomlTable
  try {
    doc = parseToml(text)
  } catch {
    return 'unreadable'
  }
  const entry = notelyEntry(doc)
  if (!entry) return 'missing'
  const env = isTable(entry.env) ? entry.env : {}
  const args = Array.isArray(entry.args) ? entry.args : []
  const current =
    entry.command === 'node' &&
    args.length === 1 &&
    args[0] === expected.bridgePath &&
    env[MCP_TOKEN_ENV] === expected.token &&
    entry.enabled !== false &&
    entry.url === undefined
  return current ? 'configured' : 'outdated'
}

/** The token written in Notely's entry, if any (used by the connection test, never sent out). */
export function configuredToken(text: string | null): string | null {
  if (text === null) return null
  try {
    const entry = notelyEntry(parseToml(text))
    const env = entry && isTable(entry.env) ? entry.env : {}
    const token = env[MCP_TOKEN_ENV]
    return typeof token === 'string' && token.length > 0 ? token : null
  } catch {
    return null
  }
}

// A table header line: `[a.b]` or `[[a.b]]`, optionally followed by a comment.
const HEADER = /^\s*\[\[?\s*([^[\]]+?)\s*\]\]?\s*(?:#.*)?$/
// Keys of Notely's own tables: `mcp_servers.notely` and `mcp_servers.notely.<sub>` (bare or quoted).
const NOTELY_KEY = new RegExp(
  String.raw`^mcp_servers\s*\.\s*(?:${MCP_SERVER_NAME}|"${MCP_SERVER_NAME}"|'${MCP_SERVER_NAME}')(?:\s*\..*)?$`
)

/** Line numbers that open a table, skipping lines inside multi-line strings. */
function headerLines(lines: string[]): Array<{ index: number; key: string }> {
  const headers: Array<{ index: number; key: string }> = []
  let openString: '"""' | "'''" | null = null
  lines.forEach((line, index) => {
    if (openString === null) {
      const match = HEADER.exec(line)
      if (match) {
        headers.push({ index, key: match[1] })
        return
      }
    }
    for (const delimiter of ['"""', "'''"] as const) {
      const count = line.split(delimiter).length - 1
      if (count % 2 === 1 && (openString === null || openString === delimiter)) {
        openString = openString === null ? delimiter : null
      }
    }
  })
  return headers
}

/**
 * Returns `text` with Notely's tables replaced by the current ones (appended at the end), or
 * throws `CodexConfigError` when that cannot be done without touching anything else.
 */
export function upsertCodexConfig(text: string, token: string, bridgePath: string): string {
  const before = parseToml(text)
  const newline = text.includes('\r\n') ? '\r\n' : '\n'
  const lines = text.split(/\r?\n/)
  const headers = headerLines(lines)
  const remove = new Set<number>()
  headers.forEach((header, position) => {
    if (!NOTELY_KEY.test(header.key)) return
    const end = headers[position + 1]?.index ?? lines.length
    for (let index = header.index; index < end; index += 1) remove.add(index)
  })
  if (notelyEntry(before) && remove.size === 0) {
    throw new CodexConfigError(
      'unsupported',
      'Notely is defined with dotted keys or an inline table in config.toml'
    )
  }
  const kept = lines.filter((_, index) => !remove.has(index))
  while (kept.length > 0 && kept[kept.length - 1].trim() === '') kept.pop()
  const block = codexConfigToml(token, bridgePath).split('\n')
  const next = [...kept, ...(kept.length > 0 ? [''] : []), ...block, ''].join(newline)

  const after = parseToml(next)
  const expected = { command: 'node', args: [bridgePath], env: { [MCP_TOKEN_ENV]: token } }
  if (
    !sameValues(withoutNotely(after), withoutNotely(before)) ||
    !sameValues(notelyEntry(after), expected)
  ) {
    throw new CodexConfigError('unsupported', 'config.toml could not be edited safely')
  }
  return next
}

/** Plain values with sorted keys (TOML tables are null-prototype objects; dates become strings). */
function plain(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(plain)
  if (value instanceof Date) return `date:${value.toISOString()}:${String(value)}`
  if (isTable(value)) {
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((key) => [key, plain(value[key])])
    )
  }
  return value
}

function sameValues(a: unknown, b: unknown): boolean {
  return isDeepStrictEqual(plain(a), plain(b))
}

/** `config.toml.notely-backup-YYYYMMDD-HHmmss` next to the file. */
export function backupPathFor(configPath: string, now: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0')
  const stamp =
    `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-` +
    `${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`
  return `${configPath}.notely-backup-${stamp}`
}

async function readOptional(path: string): Promise<string | null> {
  try {
    return await fs.readFile(path, 'utf8')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null
    throw error
  }
}

export class CodexConfigurator {
  constructor(
    readonly configPath: string,
    private readonly now: () => Date = () => new Date()
  ) {}

  read(): Promise<string | null> {
    return readOptional(this.configPath)
  }

  async status(expected: { token: string | null; bridgePath: string }): Promise<CodexStatus> {
    let state: CodexConfigState
    try {
      state = inspectCodexConfig(await this.read(), {
        token: expected.token ?? '',
        bridgePath: expected.bridgePath
      })
    } catch {
      state = 'unreadable'
    }
    return { state, configPath: this.configPath }
  }

  /** Adds or updates Notely's entry; the previous file is copied first. */
  async configure(token: string, bridgePath: string): Promise<CodexConfigureResult> {
    const text = await this.read()
    if (text !== null && inspectCodexConfig(text, { token, bridgePath }) === 'configured') {
      return {
        status: { state: 'configured', configPath: this.configPath },
        backupPath: null,
        changed: false
      }
    }
    const next = upsertCodexConfig(text ?? '', token, bridgePath)
    let backupPath: string | null = null
    if (text !== null) {
      backupPath = backupPathFor(this.configPath, this.now())
      await fs.copyFile(this.configPath, backupPath)
    } else {
      await fs.mkdir(dirname(this.configPath), { recursive: true })
    }
    await writeFileAtomic(this.configPath, next)
    return {
      status: await this.status({ token, bridgePath }),
      backupPath,
      changed: true
    }
  }
}
