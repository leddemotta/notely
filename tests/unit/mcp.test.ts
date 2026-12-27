import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { promises as fs } from 'node:fs'
import { connect } from 'node:net'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { openDatabase, type DatabaseHandle } from '@main/database/client'
import { BookmarkRepository } from '@main/repositories/bookmark-repository'
import { FolderRepository } from '@main/repositories/folder-repository'
import { MediaRepository } from '@main/repositories/media-repository'
import { NoteRepository } from '@main/repositories/note-repository'
import { ProjectRepository } from '@main/repositories/project-repository'
import { QuickNoteRepository } from '@main/repositories/quick-note-repository'
import { TagRepository } from '@main/repositories/tag-repository'
import { TaskRepository } from '@main/repositories/task-repository'
import { BookmarkService } from '@main/services/bookmarks/bookmark-service'
import {
  clientProof,
  McpTokenStore,
  sameDigest,
  serverProof,
  type TokenProtector
} from '@main/services/mcp/mcp-auth'
import { McpPipeServer } from '@main/services/mcp/mcp-pipe-server'
import { McpSession, type JsonRpcResponse } from '@main/services/mcp/mcp-protocol'
import { MCP_TOOLS, type McpToolDeps } from '@main/services/mcp/mcp-tools'
import { MediaService } from '@main/services/media/media-service'
import { FolderService } from '@main/services/notes/folder-service'
import { NoteHistoryService } from '@main/services/notes/note-history-service'
import { NotePaths } from '@main/services/notes/note-paths'
import { NoteService } from '@main/services/notes/note-service'
import { ProjectService } from '@main/services/projects/project-service'
import { QuickNoteService } from '@main/services/quick-notes/quick-note-service'
import { SearchService } from '@main/services/search/search-service'
import { buildDataPaths, ensureDataDirectories } from '@main/services/storage/data-paths'
import { TagService } from '@main/services/tags/tag-service'
import { TaskService } from '@main/services/tasks/task-service'
import {
  agyCommand,
  antigravityConfig,
  claudeCodeCommand,
  claudeDesktopConfig,
  mcpPipeName
} from '@shared/utils/mcp-config'

const BRIDGE = resolve(__dirname, '../../resources/mcp/notely-mcp.cjs')

/** Reversible stand-in for DPAPI. */
const fakeProtector = (available = true): TokenProtector => ({
  isAvailable: () => available,
  encrypt: async (plain) => Buffer.from(`enc:${Buffer.from(plain).toString('base64')}`),
  decrypt: async (data) => {
    const text = data.toString()
    if (!text.startsWith('enc:')) throw new Error('bad data')
    return Buffer.from(text.slice(4), 'base64').toString()
  }
})

describe('MCP auth', () => {
  let dir: string
  beforeEach(async () => {
    dir = await fs.mkdtemp(join(tmpdir(), 'notely-mcp-auth-'))
  })
  afterEach(async () => {
    await fs.rm(dir, { recursive: true, force: true })
  })

  it('creates, persists and regenerates the token, encrypted at rest', async () => {
    const file = join(dir, 'settings', 'mcp-token.enc')
    const store = new McpTokenStore(file, fakeProtector())
    expect(await store.read()).toBeNull()
    const token = await store.ensure()
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect((await fs.readFile(file)).toString()).not.toContain(token)
    expect(await new McpTokenStore(file, fakeProtector()).read()).toBe(token)
    const next = await store.regenerate()
    expect(next).not.toBe(token)
    expect(await new McpTokenStore(file, fakeProtector()).read()).toBe(next)
  })

  it('refuses to create a token without data protection', async () => {
    const store = new McpTokenStore(join(dir, 'token.enc'), fakeProtector(false))
    await expect(store.ensure()).rejects.toThrow(/data protection/)
  })

  it('checks proofs in constant time and rejects malformed ones', () => {
    const proof = clientProof('secret-token', 'server-nonce', 'client-nonce')
    expect(sameDigest(proof, proof)).toBe(true)
    expect(sameDigest(proof, clientProof('other-token', 'server-nonce', 'client-nonce'))).toBe(
      false
    )
    expect(sameDigest(proof, serverProof('secret-token', 'server-nonce', 'client-nonce'))).toBe(
      false
    )
    expect(sameDigest(proof, 'not-hex')).toBe(false)
    expect(sameDigest(proof, 42)).toBe(false)
  })

  it('builds per-user pipe names and client setups', () => {
    expect(mcpPipeName('Ledde Motta')).toBe('\\\\.\\pipe\\notely-mcp-ledde_motta')
    expect(mcpPipeName('')).toBe('\\\\.\\pipe\\notely-mcp-user')
    const command = claudeCodeCommand('TOKEN', 'C:\\Notely\\resources\\mcp\\notely-mcp.cjs')
    expect(command).toMatch(/^claude mcp add notely --/)
    expect(command).toContain('--env NOTELY_MCP_TOKEN=TOKEN -- node "C:\\Notely')
    const desktop = JSON.parse(claudeDesktopConfig('TOKEN', 'C:\\x.cjs'))
    expect(desktop.mcpServers.notely).toEqual({
      command: 'node',
      args: ['C:\\x.cjs'],
      env: { NOTELY_MCP_TOKEN: 'TOKEN' }
    })
    // agy: flags, then the name, then the command after `--` (as `agy mcp add` documents).
    expect(agyCommand('TOKEN', 'C:\\Notely\\notely-mcp.cjs')).toBe(
      'agy mcp add -e NOTELY_MCP_TOKEN=TOKEN notely -- node "C:\\Notely\\notely-mcp.cjs"'
    )
    // Antigravity (IDE and agy) reads the same mcpServers format from its mcp_config.json.
    expect(JSON.parse(antigravityConfig('TOKEN', 'C:\\x.cjs'))).toEqual(desktop)
  })
})

describe('MCP tools and pipe', () => {
  let root: string
  let db: DatabaseHandle
  let deps: McpToolDeps
  let projects: ProjectService
  let folderService: FolderService
  let mediaService: MediaService
  let changes: Array<{ scope: string; projectId?: string | null; noteId?: string }>
  let session: McpSession
  let nextId = 1

  const call = async (name: string, args: Record<string, unknown> = {}) => {
    const reply = (await session.handle({
      jsonrpc: '2.0',
      id: nextId++,
      method: 'tools/call',
      params: { name, arguments: args }
    })) as JsonRpcResponse
    if (!('result' in reply)) throw new Error(`RPC error: ${JSON.stringify(reply)}`)
    const result = reply.result as { content: Array<{ text: string }>; isError?: boolean }
    const isError = result.isError === true
    const text = result.content[0].text
    return { isError, data: isError ? text : JSON.parse(text) }
  }

  beforeEach(async () => {
    root = await fs.mkdtemp(join(tmpdir(), 'notely-mcp-'))
    const paths = buildDataPaths(root)
    await ensureDataDirectories(paths)
    db = openDatabase({ path: ':memory:' })
    const notePaths = new NotePaths(paths)
    const projectRepo = new ProjectRepository(db.db)
    const folderRepo = new FolderRepository(db.db)
    const noteRepo = new NoteRepository(db.db)
    const history = new NoteHistoryService(noteRepo, notePaths)
    const folders = new FolderService(folderRepo, notePaths)
    folderService = folders
    const notes = new NoteService(noteRepo, folderRepo, folders, history, notePaths)
    projects = new ProjectService(projectRepo, noteRepo, notePaths)
    changes = []
    const tags = new TagService(new TagRepository(db.db))
    mediaService = new MediaService(new MediaRepository(db.db), projectRepo)
    deps = {
      projects,
      tasks: new TaskService(new TaskRepository(db.db), projectRepo, noteRepo, {
        tagIds: (ids) => tags.tagIdsFor('task', ids)
      }),
      notes,
      folders,
      quickNotes: new QuickNoteService(new QuickNoteRepository(db.db), projectRepo, notes),
      bookmarks: new BookmarkService(new BookmarkRepository(db.db), projectRepo, paths),
      search: new SearchService(db.db),
      tags,
      media: mediaService,
      onChange: (change) => changes.push(change),
      today: () => '2026-12-15'
    }
    await projects.ensureGeneral('General')
    session = new McpSession({ tools: MCP_TOOLS, deps, version: '9.9.9' })
  })

  afterEach(async () => {
    db.close()
    await fs.rm(root, { recursive: true, force: true })
  })

  it('negotiates the protocol and lists the tools, none for the vault', async () => {
    const init = (await session.handle({
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't' } }
    })) as { result: { protocolVersion: string; serverInfo: { version: string } } }
    expect(init.result.protocolVersion).toBe('2025-06-18')
    expect(init.result.serverInfo.version).toBe('9.9.9')
    expect(await session.handle({ jsonrpc: '2.0', method: 'notifications/initialized' })).toBeNull()
    const list = (await session.handle({ jsonrpc: '2.0', id: 2, method: 'tools/list' })) as {
      result: { tools: Array<{ name: string; inputSchema: { type: string } }> }
    }
    const names = list.result.tools.map((tool) => tool.name)
    expect(names).toContain('create_task')
    expect(names).toContain('update_note')
    expect(names.some((name) => /vault|password|secret|setting|backup/i.test(name))).toBe(false)
    expect(list.result.tools.every((tool) => tool.inputSchema.type === 'object')).toBe(true)
    const unknown = (await session.handle({ jsonrpc: '2.0', id: 3, method: 'nope' })) as {
      error: { code: number }
    }
    expect(unknown.error.code).toBe(-32601)
  })

  it('creates, updates, completes and deletes tasks through the services', async () => {
    const project = await projects.create({ name: 'Website' })
    const created = await call('create_task', {
      title: 'Write the brief',
      projectId: project.id,
      priority: 'high'
    })
    expect(created.isError).toBe(false)
    expect(created.data).toMatchObject({
      status: 'todo',
      scheduledDate: '2026-12-15',
      projectId: project.id
    })
    expect(changes).toContainEqual({ scope: 'tasks', projectId: project.id })

    const todo = await call('list_tasks', { date: '2026-12-15', status: 'todo' })
    expect(todo.data.map((task: { id: string }) => task.id)).toEqual([created.data.id])

    const moved = await call('update_task', { id: created.data.id, status: 'pending' })
    expect(moved.data.status).toBe('pending')
    expect(created.data.mood).toBeNull()
    const excited = await call('update_task', { id: created.data.id, mood: 'excited' })
    expect(excited.data.mood).toBe('excited')
    const badMood = await call('update_task', { id: created.data.id, mood: 'happy' })
    expect(badMood.isError).toBe(true)
    const today = await call('list_tasks')
    expect(today.data).toHaveLength(1)

    const done = await call('complete_task', { id: created.data.id })
    expect(done.data.status).toBe('completed')
    expect(done.data.completedAt).not.toBeNull()

    expect((await call('delete_task', { id: created.data.id })).data).toEqual({
      deleted: created.data.id
    })
    const missing = await call('get_project', { id: '11111111-1111-4111-8111-111111111111' })
    expect(missing.isError).toBe(true)
  })

  it('puts tags on tasks by name, creating the missing ones', async () => {
    const existing = await call('create_tag', { name: 'WordPress', color: 'blue' })
    expect(existing.data).toMatchObject({ name: 'WordPress', color: 'blue', usage: 0 })
    expect(changes).toContainEqual({ scope: 'tags' })

    const created = await call('create_task', {
      title: 'Update plugins',
      tags: ['wordpress', 'SEO', 'SEO']
    })
    expect(created.isError).toBe(false)
    expect([...created.data.tags].sort()).toEqual(['SEO', 'WordPress'])

    const tags = await call('list_tags')
    expect(tags.data.map((tag: { name: string }) => tag.name).sort()).toEqual(['SEO', 'WordPress'])
    expect(tags.data.find((tag: { name: string }) => tag.name === 'WordPress').usage).toBe(1)

    const retagged = await call('update_task', { id: created.data.id, tags: ['AWS'] })
    expect(retagged.data.tags).toEqual(['AWS'])
    expect(retagged.data.title).toBe('Update plugins')

    const renamed = await call('update_task', { id: created.data.id, title: 'Update WP plugins' })
    expect(renamed.data.tags).toEqual(['AWS'])
    const listed = await call('list_tasks', { date: '2026-12-15', status: 'todo' })
    expect(listed.data[0].tags).toEqual(['AWS'])

    const cleared = await call('update_task', { id: created.data.id, tags: [] })
    expect(cleared.data.tags).toEqual([])

    const bad = await call('update_task', { id: created.data.id, tags: ['a\nb'] })
    expect(bad.isError).toBe(true)
  })

  it('reports invalid arguments as tool errors', async () => {
    const result = await call('create_task', { title: '' })
    expect(result.isError).toBe(true)
    expect(result.data).toMatch(/^Invalid arguments: title/)
  })

  it('writes notes as Markdown files and appends without losing content', async () => {
    const project = await projects.create({ name: 'Docs' })
    const created = await call('create_note', {
      projectId: project.id,
      title: 'Plan',
      content: '# Plan\n\nFirst line'
    })
    expect(created.isError).toBe(false)
    const appended = await call('update_note', {
      id: created.data.id,
      content: '- second item',
      mode: 'append'
    })
    expect(appended.isError).toBe(false)
    const read = await call('read_note', { id: created.data.id })
    expect(read.data.content).toBe('# Plan\n\nFirst line\n\n- second item')
    const file = join(root, 'projects', project.id, 'notes', 'Plan.md')
    expect(await fs.readFile(file, 'utf8')).toBe(read.data.content)
    expect(changes).toContainEqual({
      scope: 'notes',
      projectId: project.id,
      noteId: created.data.id
    })
    const listed = await call('list_notes', { projectId: project.id })
    expect(listed.data.notes.map((note: { title: string }) => note.title)).toEqual(['Plan'])
    const found = await call('search', { query: 'second' })
    expect(found.data.notes.map((note: { id: string }) => note.id)).toContain(created.data.id)
  })

  it('renames folders, moving the directory and keeping the notes inside', async () => {
    const project = await projects.create({ name: 'Docs' })
    const folder = await folderService.create(project.id, null, 'Drafts')
    const sibling = await folderService.create(project.id, null, 'Archive')
    const note = await call('create_note', {
      projectId: project.id,
      title: 'Plan',
      content: 'Inside',
      folderId: folder.id
    })

    const renamed = await call('rename_folder', { id: folder.id, name: 'Specs' })
    expect(renamed).toMatchObject({
      isError: false,
      data: { id: folder.id, name: 'Specs', parentId: null, projectId: project.id }
    })
    const notesDir = join(root, 'projects', project.id, 'notes')
    expect(await fs.readFile(join(notesDir, 'Specs', 'Plan.md'), 'utf8')).toBe('Inside')
    await expect(fs.access(join(notesDir, 'Drafts'))).rejects.toThrow()
    expect((await call('read_note', { id: note.data.id })).data.content).toBe('Inside')
    expect(changes).toContainEqual({ scope: 'notes', projectId: project.id })

    const clash = await call('rename_folder', { id: folder.id, name: 'archive' })
    expect(clash.isError).toBe(true)
    expect(deps.folders.getDto(folder.id)?.name).toBe('Specs')
    expect(deps.folders.getDto(sibling.id)?.name).toBe('Archive')
    const missing = await call('rename_folder', {
      id: '00000000-0000-4000-8000-000000000000',
      name: 'X'
    })
    expect(missing).toMatchObject({ isError: true, data: expect.stringMatching(/not found/) })
  })

  it('lists linked media and renames files in place, keeping extensions', async () => {
    const project = await projects.create({ name: 'Shoot' })
    const linked = join(root, 'linked')
    await fs.mkdir(join(linked, 'raw'), { recursive: true })
    await fs.writeFile(join(linked, 'IMG_0001.jpg'), 'one')
    await fs.writeFile(join(linked, 'raw', 'IMG_0002.jpg'), 'two')
    await fs.writeFile(join(linked, 'raw', 'clip.mp4'), 'video')
    await fs.writeFile(join(linked, 'notes.txt.bak'), 'not media')
    const [source] = await mediaService.addSources(project.id, 'folder', [linked])

    const listed = await call('list_media', { projectId: project.id })
    expect(listed.isError).toBe(false)
    expect(listed.data.folders).toEqual([
      { sourceId: source.id, name: 'linked', kind: 'folder', available: true }
    ])
    expect(listed.data.total).toBe(3)
    expect(
      listed.data.files.map((file: { relativePath: string }) => file.relativePath).sort()
    ).toEqual(['IMG_0001.jpg', 'raw/IMG_0002.jpg', 'raw/clip.mp4'])
    // Nothing tells the agent where the folder is on disk.
    expect(JSON.stringify(listed.data)).not.toContain(root)
    const videos = await call('list_media', { projectId: project.id, type: 'video' })
    expect(videos.data.files.map((file: { name: string }) => file.name)).toEqual(['clip.mp4'])
    const found = await call('list_media', { projectId: project.id, query: 'img_0002' })
    expect(found.data.files).toHaveLength(1)

    const renamed = await call('rename_media', {
      files: [
        { sourceId: source.id, relativePath: 'IMG_0001.jpg', newName: 'beach.jpg' },
        { sourceId: source.id, relativePath: 'raw/IMG_0002.jpg', newName: 'sunset.png' },
        { sourceId: source.id, relativePath: 'raw/clip.mp4', newName: 'IMG_0002.mp4' },
        { sourceId: source.id, relativePath: '../outside.jpg', newName: 'x.jpg' },
        { sourceId: source.id, relativePath: 'raw/missing.jpg', newName: 'sub/y.jpg' }
      ]
    })
    expect(renamed.isError).toBe(false)
    expect(renamed.data.renamed).toBe(2)
    expect(
      renamed.data.failed.map((item: { relativePath: string; reason: string }) => [
        item.relativePath,
        item.reason
      ])
    ).toEqual([
      ['raw/IMG_0002.jpg', 'The new name must keep the file extension'],
      ['../outside.jpg', 'File not found (list_media gives the current names)'],
      ['raw/missing.jpg', 'The new name is not a valid Windows file name']
    ])
    expect((await fs.readdir(linked)).sort()).toEqual(['beach.jpg', 'notes.txt.bak', 'raw'])
    expect((await fs.readdir(join(linked, 'raw'))).sort()).toEqual(['IMG_0002.jpg', 'IMG_0002.mp4'])
    expect(await fs.readFile(join(linked, 'beach.jpg'), 'utf8')).toBe('one')
    expect(changes).toContainEqual({ scope: 'media', projectId: project.id })

    // An existing file is never overwritten.
    await fs.writeFile(join(linked, 'raw', 'other.jpg'), 'three')
    const exists = await call('rename_media', {
      files: [{ sourceId: source.id, relativePath: 'raw/other.jpg', newName: 'IMG_0002.jpg' }]
    })
    expect(exists.data).toMatchObject({
      renamed: 0,
      failed: [{ reason: 'A file with the new name already exists in that folder' }]
    })
    expect(await fs.readFile(join(linked, 'raw', 'IMG_0002.jpg'), 'utf8')).toBe('two')

    const unknown = await call('rename_media', {
      files: [
        {
          sourceId: '00000000-0000-4000-8000-000000000000',
          relativePath: 'a.jpg',
          newName: 'b.jpg'
        }
      ]
    })
    expect(unknown.data).toMatchObject({ renamed: 0, failed: [{ relativePath: 'a.jpg' }] })
  })

  it('creates quick notes and bookmarks without fetching the web', async () => {
    const quick = await call('create_quick_note', { content: 'Call the printer' })
    expect(quick.data.content).toBe('Call the printer')
    expect((await call('list_quick_notes')).data).toHaveLength(1)
    expect(changes).toContainEqual({ scope: 'quick-notes' })

    const link = await call('create_bookmark', { url: 'https://example.com/docs' })
    expect(link.isError).toBe(false)
    expect(link.data.title).toBe('example.com')
    const duplicate = await call('create_bookmark', { url: 'https://example.com/docs' })
    expect(duplicate.isError).toBe(true)
    expect((await call('list_bookmarks')).data).toHaveLength(1)
  })

  describe('named pipe', () => {
    let server: McpPipeServer
    let pipePath: string
    const token = randomBytes(32).toString('base64url')

    beforeEach(async () => {
      pipePath = `\\\\.\\pipe\\notely-mcp-test-${randomBytes(6).toString('hex')}`
      server = new McpPipeServer({
        pipePath,
        token: () => token,
        createSession: () => new McpSession({ tools: MCP_TOOLS, deps, version: '9.9.9' })
      })
      await server.start()
    })

    afterEach(async () => {
      await server.stop()
    })

    /** Runs the real bridge script with Node, sends the messages, returns the replies. */
    const runBridge = (env: Record<string, string>, messages: unknown[], expected: number) =>
      new Promise<{ replies: Array<Record<string, unknown>>; code: number | null; stderr: string }>(
        (resolveRun, reject) => {
          const child = spawn(process.execPath, [BRIDGE], {
            env: { ...process.env, NOTELY_MCP_PIPE: pipePath, ...env },
            stdio: ['pipe', 'pipe', 'pipe']
          })
          const replies: Array<Record<string, unknown>> = []
          let stdout = ''
          let stderr = ''
          const timer = setTimeout(() => {
            child.kill()
            reject(new Error(`Bridge timed out: ${stderr}`))
          }, 10_000)
          child.stdout.setEncoding('utf8')
          child.stdout.on('data', (chunk: string) => {
            stdout += chunk
            let index = stdout.indexOf('\n')
            while (index !== -1) {
              replies.push(JSON.parse(stdout.slice(0, index)))
              stdout = stdout.slice(index + 1)
              index = stdout.indexOf('\n')
            }
            if (replies.length >= expected) child.stdin.end()
          })
          child.stderr.on('data', (chunk: Buffer) => (stderr += chunk.toString()))
          child.on('exit', (code) => {
            clearTimeout(timer)
            resolveRun({ replies, code, stderr })
          })
          for (const message of messages) child.stdin.write(`${JSON.stringify(message)}\n`)
          if (expected === 0) setTimeout(() => child.stdin.end(), 2_000)
        }
      )

    it('serves MCP through the bridge after the token handshake', async () => {
      const { replies, stderr } = await runBridge(
        { NOTELY_MCP_TOKEN: token },
        [
          {
            jsonrpc: '2.0',
            id: 1,
            method: 'initialize',
            params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't' } }
          },
          { jsonrpc: '2.0', method: 'notifications/initialized' },
          { jsonrpc: '2.0', id: 2, method: 'tools/list' },
          {
            jsonrpc: '2.0',
            id: 3,
            method: 'tools/call',
            params: { name: 'create_task', arguments: { title: 'From the pipe' } }
          }
        ],
        3
      )
      expect(stderr).toBe('')
      expect(replies.map((reply) => reply.id)).toEqual([1, 2, 3])
      const created = replies[2].result as { content: Array<{ text: string }>; isError?: boolean }
      expect(created.isError).toBeUndefined()
      expect(JSON.parse(created.content[0].text).title).toBe('From the pipe')
      expect(deps.tasks.list({ date: '2026-12-15', status: 'todo', limit: 10 })).toHaveLength(1)
    })

    /** Starts the bridge and returns helpers to talk to it while it runs. */
    const startBridge = () => {
      const child = spawn(process.execPath, [BRIDGE], {
        env: {
          ...process.env,
          NOTELY_MCP_PIPE: pipePath,
          NOTELY_MCP_TOKEN: token,
          NOTELY_MCP_RETRY_MS: '100'
        },
        stdio: ['pipe', 'pipe', 'pipe']
      })
      const messages: Array<Record<string, unknown>> = []
      const waiters: Array<() => void> = []
      let stdout = ''
      child.stdout.setEncoding('utf8')
      child.stdout.on('data', (chunk: string) => {
        stdout += chunk
        let index = stdout.indexOf('\n')
        while (index !== -1) {
          messages.push(JSON.parse(stdout.slice(0, index)))
          stdout = stdout.slice(index + 1)
          index = stdout.indexOf('\n')
        }
        for (const wake of waiters.splice(0)) wake()
      })
      const send = (message: unknown) => child.stdin.write(`${JSON.stringify(message)}\n`)
      /** Resolves with the first message (old or new) matching the predicate. */
      const next = (match: (message: Record<string, unknown>) => boolean) =>
        new Promise<Record<string, unknown>>((resolveNext, reject) => {
          const timer = setTimeout(() => reject(new Error('No matching message')), 8_000)
          const check = () => {
            const index = messages.findIndex(match)
            if (index !== -1) {
              clearTimeout(timer)
              resolveNext(messages.splice(index, 1)[0])
            } else {
              waiters.push(check)
            }
          }
          check()
        })
      const request = (id: number, method: string, params?: unknown) => {
        send({ jsonrpc: '2.0', id, method, ...(params === undefined ? {} : { params }) })
        return next((message) => message.id === id)
      }
      const stop = () =>
        new Promise<number | null>((resolveStop) => {
          child.on('exit', (code) => resolveStop(code))
          child.stdin.end()
        })
      return { send, next, request, stop }
    }

    const initialize = {
      protocolVersion: '2025-06-18',
      capabilities: {},
      clientInfo: { name: 't' }
    }
    const toolNames = (reply: Record<string, unknown>) =>
      (reply.result as { tools: Array<{ name: string }> }).tools.map((tool) => tool.name)

    it('keeps serving when Notely is restarted', async () => {
      const bridge = startBridge()
      const init = await bridge.request(1, 'initialize', initialize)
      expect(init.result).toMatchObject({ capabilities: { tools: { listChanged: true } } })
      bridge.send({ jsonrpc: '2.0', method: 'notifications/initialized' })
      expect(toolNames(await bridge.request(2, 'tools/list'))).toContain('list_tags')

      await server.stop()
      await bridge.next((message) => message.method === 'notifications/tools/list_changed')
      const offline = await bridge.request(3, 'tools/call', { name: 'list_tags', arguments: {} })
      expect(offline.error).toMatchObject({ code: -32000 })
      expect(toolNames(await bridge.request(4, 'tools/list'))).toEqual([])

      await server.start()
      await bridge.next((message) => message.method === 'notifications/tools/list_changed')
      // Notely's new session got the replayed `initialize`, so tool calls work right away.
      const created = await bridge.request(5, 'tools/call', {
        name: 'create_task',
        arguments: { title: 'After the restart', tags: ['WordPress'] }
      })
      const result = created.result as { content: Array<{ text: string }>; isError?: boolean }
      expect(result.isError).toBeUndefined()
      expect(JSON.parse(result.content[0].text)).toMatchObject({
        title: 'After the restart',
        tags: ['WordPress']
      })
      expect(await bridge.stop()).toBe(0)
    })

    it('starts before Notely and picks it up once it opens', async () => {
      await server.stop()
      const bridge = startBridge()
      const init = await bridge.request(1, 'initialize', initialize)
      expect(init.result).toMatchObject({
        protocolVersion: '2025-06-18',
        capabilities: { tools: { listChanged: true } },
        serverInfo: { name: 'notely', version: 'offline' }
      })
      bridge.send({ jsonrpc: '2.0', method: 'notifications/initialized' })
      expect(toolNames(await bridge.request(2, 'tools/list'))).toEqual([])

      await server.start()
      await bridge.next((message) => message.method === 'notifications/tools/list_changed')
      expect(toolNames(await bridge.request(3, 'tools/list'))).toContain('create_task')
      expect(await bridge.stop()).toBe(0)
    })

    it('waits while every slot is taken and connects once one frees up', async () => {
      await server.stop()
      server = new McpPipeServer({
        pipePath,
        token: () => token,
        maxClients: 1,
        createSession: () => new McpSession({ tools: MCP_TOOLS, deps, version: '9.9.9' })
      })
      await server.start()

      const first = startBridge()
      await first.request(1, 'initialize', initialize)
      expect(server.clientCount).toBe(1)

      const second = startBridge()
      const init = await second.request(1, 'initialize', initialize)
      expect(init.result).toMatchObject({
        serverInfo: { version: 'offline' },
        instructions: expect.stringMatching(/too many AI agents connected \(limit 1\)/)
      })
      second.send({ jsonrpc: '2.0', method: 'notifications/initialized' })
      const refused = await second.request(2, 'tools/call', { name: 'list_tags', arguments: {} })
      expect(refused.error).toMatchObject({
        code: -32000,
        message: expect.stringMatching(/too many AI agents/)
      })

      expect(await first.stop()).toBe(0)
      await second.next((message) => message.method === 'notifications/tools/list_changed')
      expect(toolNames(await second.request(3, 'tools/list'))).toContain('create_task')
      expect(await second.stop()).toBe(0)
    })

    it('refuses a wrong token and never forwards messages', async () => {
      const { replies, code, stderr } = await runBridge(
        { NOTELY_MCP_TOKEN: 'wrong-token-wrong-token-wrong-token-xx' },
        [{ jsonrpc: '2.0', id: 1, method: 'tools/list' }],
        0
      )
      expect(replies).toEqual([])
      expect(code).toBe(1)
      expect(stderr).toMatch(/refused the access token/)
      expect(server.clientCount).toBe(0)
    })

    it('closes a raw connection that sends JSON-RPC before authenticating', async () => {
      const lines: string[] = []
      await new Promise<void>((resolveClose) => {
        const socket = connect(pipePath)
        socket.setEncoding('utf8')
        let buffer = ''
        socket.on('data', (chunk: string) => {
          buffer += chunk
          const parts = buffer.split('\n')
          buffer = parts.pop() ?? ''
          lines.push(...parts)
          if (lines.length === 1) {
            socket.write(`${JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' })}\n`)
          }
        })
        socket.on('close', () => resolveClose())
      })
      expect(JSON.parse(lines[0])).toMatchObject({ notely: 'mcp' })
      expect(lines.slice(1).map((line) => JSON.parse(line))).toEqual([{ ok: false }])
    })
  })
})
