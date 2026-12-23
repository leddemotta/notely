import {
  _electron as electron,
  expect,
  test,
  type ElectronApplication,
  type Page
} from '@playwright/test'
import { spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { promises as fs } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

/**
 * Smoke tests against the built application (`electron-vite build` must run first; `pnpm test:e2e`
 * does that). Every run uses a fresh, isolated data directory through NOTELY_USER_DATA.
 */

let userData: string

/** Fixed id of the built-in General project (see src/shared/constants/projects.ts). */
const GENERAL_PROJECT_ID = '00000000-0000-4000-8000-000000000001'

/** Directories of the projects created by the tests, without the built-in General project. */
async function userProjectIds(): Promise<string[]> {
  const ids = await fs.readdir(join(userData, 'projects'))
  return ids.filter((id) => id !== GENERAL_PROJECT_ID)
}
/** Recovery key shown when the e2e vault is created (used by the recovery and reset tests). */
let recoveryKey = ''
let app: ElectronApplication
let page: Page
/** A private pipe, so the run never meets a real Notely serving AI agents. */
const mcpPipe = String.raw`\\.\pipe\notely-mcp-e2e-` + randomBytes(6).toString('hex')

async function launch(): Promise<void> {
  app = await electron.launch({
    args: [resolve('out/main/index.js')],
    env: {
      ...process.env,
      NOTELY_USER_DATA: userData,
      NODE_ENV: 'test',
      NOTELY_MCP_PIPE: mcpPipe,
      // Never the real %USERPROFILE%\.codex\config.toml.
      CODEX_HOME: join(userData, 'codex-home')
    }
  })
  page = await app.firstWindow()
  await page.waitForLoadState('domcontentloaded')
  await page.getByRole('heading', { name: 'Today' }).waitFor()
}

/** API keys live under Passwords, in their own tab. */
async function openApiKeys(): Promise<void> {
  await page.getByRole('link', { name: 'Passwords', exact: true }).first().click()
  await page.getByRole('tab', { name: 'API Keys' }).click()
}

/** A task card on the Daily Tasks board. */
const card = (text: string) => page.locator('[data-slot="task-card"]').filter({ hasText: text })

/** A column of the Daily Tasks board: To do (`todo`), Doing (`pending`) or Done (`completed`). */
const column = (status: 'todo' | 'pending' | 'completed') =>
  page.locator(`[data-slot="board-column"][data-status="${status}"]`)

/** Changes a card's status from its ⋯ menu. */
async function setCardStatus(text: string, status: 'To do' | 'Doing' | 'Done'): Promise<void> {
  await card(text).first().getByRole('button', { name: 'Task actions' }).click()
  await page.getByRole('menuitemradio', { name: status, exact: true }).click()
}

/** Deletes a card from its ⋯ menu. */
async function deleteCard(text: string): Promise<void> {
  await card(text).first().getByRole('button', { name: 'Task actions' }).click()
  await page.getByRole('menuitem', { name: 'Delete' }).click()
}

test.beforeAll(async () => {
  userData = await fs.mkdtemp(join(tmpdir(), 'notely-e2e-'))
  await launch()
})

test.afterAll(async () => {
  await app?.close()
  // NOTELY_E2E_KEEP=1 leaves the user-data folder behind so a failure can be inspected.
  if (!process.env.NOTELY_E2E_KEEP) await fs.rm(userData, { recursive: true, force: true })
  else console.log(`[e2e] user data kept at ${userData}`)
})

test('walks a new install through the guided tour once', async () => {
  const tour = page.locator('[data-slot="app-tour"]')
  await expect(page.getByRole('dialog', { name: 'Welcome to Notely' })).toBeVisible()
  await page.getByRole('button', { name: 'Show me around' }).click()
  await expect(page.getByRole('dialog', { name: 'Main areas' })).toBeVisible()
  await page.getByRole('button', { name: 'Next', exact: true }).click()
  await expect(page.getByRole('dialog', { name: 'Add a task' })).toBeVisible()
  await expect(page.getByText('Step 3 of 10')).toBeVisible()
  await page.keyboard.press('ArrowLeft')
  await expect(page.getByRole('dialog', { name: 'Main areas' })).toBeVisible()
  // Skipping ends the tour for good.
  await tour.getByRole('button', { name: 'Skip tour' }).click()
  await expect(tour).toBeHidden()
  await expect
    .poll(async () => {
      const raw = JSON.parse(await fs.readFile(join(userData, 'settings', 'settings.json'), 'utf8'))
      return raw.general.tourCompleted
    })
    .toBe(true)
  // It can be replayed from Settings › General.
  await page.getByRole('link', { name: 'Settings', exact: true }).first().click()
  await page.getByRole('button', { name: 'Start the tour' }).click()
  await expect(page.getByRole('dialog', { name: 'Welcome to Notely' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(tour).toBeHidden()
  await page.getByRole('link', { name: 'Daily Tasks', exact: true }).first().click()
  await page.getByRole('heading', { name: 'Today' }).waitFor()
})

test('starts on Daily Tasks with a hardened renderer', async () => {
  expect(page.url()).toMatch(/#\/tasks$/)
  await expect(page.getByRole('link', { name: 'Daily Tasks', exact: true }).first()).toBeVisible()
  // Node integration must be unavailable and the typed bridge present.
  const exposure = await page.evaluate(() => ({
    hasRequire: typeof (window as unknown as { require?: unknown }).require,
    hasProcess: typeof (window as unknown as { process?: unknown }).process,
    hasBridge: typeof (window as unknown as { notely?: unknown }).notely,
    hasIpcRenderer: typeof (window as unknown as { electron?: unknown }).electron
  }))
  expect(exposure).toEqual({
    hasRequire: 'undefined',
    hasProcess: 'undefined',
    hasBridge: 'object',
    hasIpcRenderer: 'undefined'
  })
})

test('creates the data directory structure and the SQLite database', async () => {
  const entries = await fs.readdir(userData)
  for (const dir of [
    'database',
    'projects',
    'vault',
    'bookmarks',
    'settings',
    'logs',
    'backups',
    'history',
    'templates'
  ]) {
    expect(entries).toContain(dir)
  }
  const dbStat = await fs.stat(join(userData, 'database', 'notely.sqlite'))
  expect(dbStat.size).toBeGreaterThan(0)
})

test('navigates through every main section', async () => {
  for (const [label, heading] of [
    ['Projects', 'Projects'],
    ['Bookmarks', 'Bookmarks'],
    ['Passwords', 'Passwords'],
    ['Settings', 'Settings']
  ] as const) {
    await page.getByRole('link', { name: label, exact: true }).first().click()
    await expect(page.getByRole('heading', { name: heading, level: 1 })).toBeVisible()
  }
  await openApiKeys()
  await expect(page.getByRole('heading', { name: 'API Keys', level: 1 })).toBeVisible()
  await expect(page.getByText('Create your vault')).toBeVisible()
})

test('opens the command palette with Ctrl+K', async () => {
  await page.getByRole('link', { name: 'Projects', exact: true }).first().click()
  await page.screenshot({ path: 'test-results/light-mode-projects.png' })
  await page.keyboard.press('Control+K')
  await page.screenshot({ path: 'test-results/command-palette.png' })
  const input = page.getByPlaceholder('Type a command or search…')
  await expect(input).toBeVisible()
  await input.fill('daily')
  await page.getByRole('option', { name: /Navigate to Daily Tasks/ }).click()
  await expect(page.getByRole('heading', { name: 'Today', level: 1 })).toBeVisible()
})

test('creates a project and a note whose Markdown file lands on disk', async () => {
  await page.getByRole('link', { name: 'Projects', exact: true }).first().click()
  await page.getByRole('button', { name: 'New project' }).first().click()
  await page.getByLabel('Name').fill('E2E Project')
  await page.getByRole('button', { name: 'Create project' }).click()
  await expect(page.getByRole('heading', { name: 'E2E Project', level: 1 })).toBeVisible()
  // The project opens straight on its Notes tab, below the About band; empty links are hidden.
  await expect(page.getByRole('tab', { name: /Notes/ })).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByRole('button', { name: /^Website:/ })).toHaveCount(0)
  await expect(page.getByRole('button', { name: /^Repository:/ })).toHaveCount(0)
  await page.getByRole('button', { name: 'New note' }).first().click()
  const editor = page.locator('.milkdown .ProseMirror')
  await editor.click()
  await page.keyboard.type('# From e2e\n\nWritten by autosave.')

  const projectsDir = join(userData, 'projects')
  // The built-in General project has its own directory; the test looks at the created one.
  const projectIds = await userProjectIds()
  expect(projectIds).toHaveLength(1)
  const noteFiles = await fs.readdir(join(projectsDir, projectIds[0], 'notes'))
  expect(noteFiles).toEqual(['Untitled.md'])
  const noteFile = join(projectsDir, projectIds[0], 'notes', 'Untitled.md')
  // Autosave is debounced; wait for the file to contain the typed text.
  await expect
    .poll(() => fs.readFile(noteFile, 'utf8').catch(() => ''), { timeout: 15000 })
    .toContain('Written by autosave.')
  expect(await fs.readFile(noteFile, 'utf8')).toContain('# From e2e')

  // Rename through the tree and check the file follows the title.
  await page.getByRole('listitem').filter({ hasText: 'Untitled' }).first().dblclick()
  await page.keyboard.press('Control+A')
  await page.keyboard.type('Renamed note')
  await page.keyboard.press('Enter')
  await expect
    .poll(() => fs.readdir(join(projectsDir, projectIds[0], 'notes')))
    .toEqual(['Renamed note.md'])

  // The note actions menu opens with its Export group.
  await page.getByRole('button', { name: 'Actions', exact: true }).last().click()
  await expect(page.getByRole('group', { name: 'Export' })).toBeVisible()
  await page.keyboard.press('Escape')
})

test('embeds a YouTube video in a note as a click-to-load card', async () => {
  // Continues on the note of the previous test.
  const editor = page.locator('.milkdown .ProseMirror')
  await editor.click()
  await page.keyboard.press('Control+End')
  await page.getByRole('button', { name: 'Video', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Insert video' })
  await dialog.getByLabel('YouTube or Vimeo link').fill('https://example.com/clip')
  await expect(dialog.getByText('Paste a YouTube or Vimeo video link.')).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Insert link' })).toBeDisabled()
  await dialog.getByLabel('YouTube or Vimeo link').fill('https://youtu.be/dQw4w9WgXcQ')
  await dialog.getByRole('button', { name: 'Insert link' }).click()

  // Nothing is loaded from the provider until the card is clicked (this test never clicks it).
  const block = editor.locator('figure.notely-video[data-kind="web"]')
  await expect(block.getByRole('button', { name: 'Load the YouTube video' })).toBeVisible()
  await expect(block.locator('iframe')).toHaveCount(0)

  const [projectId] = await userProjectIds()
  const noteFile = join(userData, 'projects', projectId, 'notes', 'Renamed note.md')
  await expect
    .poll(() => fs.readFile(noteFile, 'utf8').catch(() => ''), { timeout: 15000 })
    .toContain('![](https://www.youtube.com/watch?v=dQw4w9WgXcQ)')
})

test('adds a daily task that survives a restart and can be completed', async () => {
  await page.getByRole('link', { name: 'Daily Tasks', exact: true }).first().click()
  const input = page.getByPlaceholder(/Add a task/)
  await input.fill('Persisted task')
  await input.press('Enter')
  // New tasks start in To do.
  await expect(column('todo').getByText('Persisted task')).toBeVisible()
  await setCardStatus('Persisted task', 'Done')
  await expect(column('completed').getByText('Persisted task')).toBeVisible()
  await expect(page.getByText(/1 of 1 done/)).toBeVisible()

  await app.close()
  await launch()
  await expect(column('completed').getByText('Persisted task')).toBeVisible()
  await expect(page.getByText(/1 of 1 done/)).toBeVisible()
})

test('moves tasks between the board columns by menu and by drag and drop', async () => {
  await page.getByRole('link', { name: 'Daily Tasks', exact: true }).first().click()
  const input = page.getByPlaceholder(/Add a task/)
  await input.fill('Board first')
  await input.press('Enter')
  await input.fill('Board second')
  await input.press('Enter')
  await expect(column('todo').getByText('Board second')).toBeVisible()

  // Done from the menu: the card is faded and struck through in the Done column.
  await setCardStatus('Board first', 'Done')
  await expect(column('completed').getByText('Board first')).toBeVisible()
  await expect(column('pending').getByText('Board first')).toHaveCount(0)
  await expect(column('completed').getByText('Board first')).toHaveCSS(
    'text-decoration-line',
    'line-through'
  )

  // Dragging a card onto another column changes its status.
  const source = await card('Board second').boundingBox()
  const target = await column('completed').boundingBox()
  if (!source || !target) throw new Error('board not laid out')
  await page.mouse.move(source.x + 40, source.y + source.height / 2)
  await page.mouse.down()
  await page.mouse.move(source.x + 60, source.y + source.height / 2 + 10, { steps: 5 })
  await page.mouse.move(target.x + target.width / 2, target.y + target.height / 2, { steps: 15 })
  await page.mouse.up()
  await expect(column('completed').getByText('Board second')).toBeVisible()

  // Back to Doing, then the cards are deleted from their menus.
  await setCardStatus('Board first', 'Doing')
  await expect(column('pending').getByText('Board first')).toBeVisible()
  for (const name of ['Board first', 'Board second']) {
    await deleteCard(name)
    await expect(card(name)).toHaveCount(0)
  }
})

test('opens, edits and deletes a daily task from its card', async () => {
  await page.getByRole('link', { name: 'Daily Tasks', exact: true }).first().click()
  const input = page.getByPlaceholder(/Add a task/)
  await input.fill('Task to delete')
  await input.press('Enter')
  const item = card('Task to delete')
  await expect(item).toBeVisible()
  // A click on the card opens the task; the pencil opens the edit dialog.
  await item.getByText('Task to delete').click()
  // The view dialog is titled with the task itself.
  await expect(page.getByRole('dialog', { name: 'Task to delete' })).toBeVisible()
  await page.keyboard.press('Escape')
  await item.hover()
  await item.getByRole('button', { name: 'Edit task' }).click()
  await expect(page.getByRole('dialog', { name: 'Edit task' })).toBeVisible()
  await page.keyboard.press('Escape')
  await deleteCard('Task to delete')
  await expect(item).toHaveCount(0)
  // Earlier tests may still show their own "Task deleted" toasts.
  await expect(page.getByText('Task deleted').last()).toBeVisible()
})

test('tags a task, attaches a pasted image and filters the board by tag', async () => {
  await page.getByRole('link', { name: 'Daily Tasks', exact: true }).first().click()
  const input = page.getByPlaceholder(/Add a task/)
  await input.fill('Task with tag and image')
  await input.press('Enter')
  const item = card('Task with tag and image')
  await expect(item).toBeVisible()
  await item.hover()
  await item.getByRole('button', { name: 'Edit task' }).click()
  const dialog = page.getByRole('dialog', { name: 'Edit task' })
  await expect(dialog).toBeVisible()

  // A new tag is created from the picker.
  await dialog.getByRole('button', { name: 'Add tag' }).click()
  await page.getByPlaceholder('Search or create a tag…').fill('E2E Urgent')
  await page.getByRole('option', { name: /Create “E2E Urgent”/ }).click()
  await page.keyboard.press('Escape')
  await expect(dialog.locator('[data-slot="tag-chip"]', { hasText: 'E2E Urgent' })).toBeVisible()

  // An image pasted anywhere in the dialog is attached right away.
  await dialog.getByLabel('Title').click()
  await page.evaluate(() => {
    const png = Uint8Array.from(
      atob(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
      ),
      (char) => char.charCodeAt(0)
    )
    const data = new DataTransfer()
    data.items.add(new File([png], 'pasted.png', { type: 'image/png' }))
    document.activeElement?.dispatchEvent(
      new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true })
    )
  })
  await expect(dialog.getByRole('button', { name: 'View pasted.png' })).toBeVisible()
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(dialog).toBeHidden()

  // The card shows the tag and the image count; the file is in the data folder.
  await expect(item.locator('[data-slot="tag-chip"]', { hasText: 'E2E Urgent' })).toBeVisible()
  await expect(item.getByTitle('1 image(s)')).toBeVisible()
  const folders = await fs.readdir(join(userData, 'attachments', 'tasks'))
  expect(folders).toHaveLength(1)
  expect(await fs.readdir(join(userData, 'attachments', 'tasks', folders[0]))).toHaveLength(1)

  // Filtering by the tag keeps only the tagged card.
  await page.getByRole('button', { name: 'Tags', exact: true }).click()
  await page.getByRole('option', { name: 'E2E Urgent' }).click()
  await page.keyboard.press('Escape')
  await expect(item).toBeVisible()
  await expect(page.locator('[data-slot="task-card"]')).toHaveCount(1)
  await page.getByRole('button', { name: '1 tag(s)', exact: true }).click()
  await page.getByRole('option', { name: 'Clear tag filter' }).click()
  await page.keyboard.press('Escape')

  // Settings › Tags lists it with its usage.
  await page.getByRole('link', { name: 'Settings', exact: true }).first().click()
  await page.getByRole('link', { name: 'Tags', exact: true }).click()
  await expect(page.locator('[data-slot="tag-row"]', { hasText: '1 item(s)' })).toBeVisible()

  // The project name on a card opens the project.
  await page.getByRole('link', { name: 'Daily Tasks', exact: true }).first().click()
  await item.locator('[data-slot="task-project-link"]').click()
  await expect(page).toHaveURL(new RegExp(`/projects/${GENERAL_PROJECT_ID}`))
  await page.getByRole('link', { name: 'Daily Tasks', exact: true }).first().click()
  await deleteCard('Task with tag and image')
  await expect(item).toHaveCount(0)
})

/** A one-page PDF with a blue square (valid xref offsets, no fonts needed). */
function tinyPdf(): Buffer {
  const content = '0 0 1 rg 50 50 200 200 re f'
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 300] /Contents 4 0 R >>',
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`
  ]
  let body = '%PDF-1.4\n'
  const offsets: number[] = []
  objects.forEach((object, index) => {
    offsets.push(body.length)
    body += `${index + 1} 0 obj\n${object}\nendobj\n`
  })
  const xref = body.length
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`
  body += offsets.map((offset) => `${String(offset).padStart(10, '0')} 00000 n \n`).join('')
  body += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`
  return Buffer.from(body, 'latin1')
}

test('previews a linked PDF in the Media tab with pdf.js', async () => {
  const folder = await fs.mkdtemp(join(tmpdir(), 'notely-e2e-media-'))
  await fs.writeFile(join(folder, 'spec.pdf'), tinyPdf())
  // The native folder dialog is answered by the test.
  await app.evaluate(({ dialog }, picked) => {
    dialog.showOpenDialog = (async () => ({ canceled: false, filePaths: [picked] })) as never
  }, folder)
  await page.getByRole('link', { name: 'Projects', exact: true }).first().click()
  await page.getByRole('link', { name: 'General', exact: true }).first().click()
  await page.getByRole('tab', { name: /Media/ }).click()
  await page.getByRole('button', { name: 'Link folder' }).first().click()
  const tile = page.getByRole('button', { name: /^spec\.pdf,/ })
  await expect(tile).toBeVisible()
  // The first page becomes the thumbnail.
  await expect(tile.locator('img[src^="data:image/png"]')).toBeVisible({ timeout: 15000 })

  // A click opens the viewer with the rendered page.
  await tile.click()
  const viewer = page.locator('[data-slot="media-viewer"]')
  await expect(viewer.getByRole('heading', { name: 'spec.pdf' })).toBeVisible()
  await expect(viewer.locator('[data-slot="pdf-page"] canvas.block')).toBeVisible({
    timeout: 15000
  })
  // The viewer reaches over the title bar: it must not be part of the window drag region, or
  // Windows swallows clicks on its close button (Playwright clicks would not notice).
  expect(
    await viewer.evaluate((element) =>
      getComputedStyle(element).getPropertyValue('-webkit-app-region')
    )
  ).toBe('no-drag')
  // The close button (top right) closes the viewer.
  await viewer.getByRole('button', { name: 'Close' }).click()
  await expect(viewer).toBeHidden()
  await fs.rm(folder, { recursive: true, force: true }).catch(() => undefined)
})

test('reloads the board from the refresh button after an outside change', async () => {
  await page.getByRole('link', { name: 'Daily Tasks', exact: true }).first().click()
  await expect(page.getByRole('heading', { name: 'Today' })).toBeVisible()
  // Written straight through the API, the way a change from another window lands: the board
  // does not know about it until it reloads.
  await page.evaluate(async () => {
    const today = new Date()
    const day = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
    await (
      window as unknown as {
        notely: { tasks: { create: (input: unknown) => Promise<unknown> } }
      }
    ).notely.tasks.create({ title: 'Task from outside', scheduledDate: day, status: 'todo' })
  })
  const item = card('Task from outside')
  await expect(item).toHaveCount(0)
  await page.getByRole('button', { name: 'Refresh', exact: true }).click()
  await expect(item).toBeVisible()
  await expect(page.locator('[data-slot="tasks-refresh"]')).toHaveAttribute('aria-busy', 'false')
  await deleteCard('Task from outside')
  await expect(item).toHaveCount(0)
})

test('sends a task to Google Calendar with a chosen time range', async () => {
  // The browser is not opened: the link Notely would open is kept for the test.
  await app.evaluate(({ shell }) => {
    const opened: string[] = []
    ;(globalThis as { openedUrls?: string[] }).openedUrls = opened
    shell.openExternal = (async (url: string) => {
      opened.push(url)
    }) as typeof shell.openExternal
  })
  await page.getByRole('link', { name: 'Daily Tasks', exact: true }).first().click()
  const input = page.getByPlaceholder(/Add a task/)
  await input.fill('Calendar review')
  await input.press('Enter')
  const item = card('Calendar review')
  await expect(item).toBeVisible()
  await item.getByRole('button', { name: 'Task actions' }).click()
  await page.getByRole('menuitem', { name: 'Add to Google Calendar' }).click()

  const dialog = page.getByRole('dialog', { name: 'Add to Google Calendar' })
  await expect(dialog).toBeVisible()
  await dialog.getByLabel('Start').fill('14:00')
  await dialog.getByRole('button', { name: '30 min', exact: true }).click()
  await expect(dialog.getByLabel('End')).toHaveValue('14:30')
  await expect(dialog.getByRole('status')).toHaveText('Lasts 30 min')
  // Moving the start keeps the length.
  await dialog.getByLabel('Start').fill('15:00')
  await expect(dialog.getByLabel('End')).toHaveValue('15:30')
  await dialog.getByRole('button', { name: 'Open Google Calendar' }).click()
  await expect(dialog).toBeHidden()

  const urls = await app.evaluate(() => (globalThis as { openedUrls?: string[] }).openedUrls ?? [])
  expect(urls).toHaveLength(1)
  const url = new URL(urls[0])
  expect(url.hostname).toBe('calendar.google.com')
  expect(url.searchParams.get('text')).toBe('Calendar review')
  expect(url.searchParams.get('dates')).toMatch(/^\d{8}T150000\/\d{8}T153000$/)
  expect(url.searchParams.get('ctz')).toBeTruthy()
  await deleteCard('Calendar review')
  await expect(item).toHaveCount(0)
})

test('carries an unfinished task from a past day over to today', async () => {
  await page.getByRole('link', { name: 'Daily Tasks', exact: true }).first().click()
  await page.getByRole('button', { name: 'Previous day' }).click()
  const input = page.getByPlaceholder(/Add a task/)
  await input.fill('Unfinished yesterday')
  await input.press('Enter')
  await expect(page.getByText('Unfinished yesterday')).toBeVisible()
  // A completed task stays on its day, so that day is still listed under "Past days".
  await input.fill('Done yesterday')
  await input.press('Enter')
  await setCardStatus('Done yesterday', 'Done')
  await expect(column('completed').getByText('Done yesterday')).toBeVisible()

  await page.getByRole('button', { name: 'Today', exact: true }).click()
  await expect(page.getByText('Unfinished yesterday')).toBeVisible()
  await page.getByRole('button', { name: 'Previous day' }).click()
  await expect(page.getByText('Unfinished yesterday')).toHaveCount(0)
  await expect(page.getByText('Done yesterday')).toBeVisible()
  await page.getByRole('button', { name: 'Today', exact: true }).click()

  // The calendar drawer marks the days with tasks, lists past and upcoming days and opens the
  // chosen one on the board.
  await page.getByRole('button', { name: 'Calendar', exact: true }).click()
  const calendar = page.getByRole('dialog', { name: 'Calendar' })
  await expect(calendar).toBeVisible()
  await expect(calendar.getByRole('button', { name: /all 1 done/ })).toBeVisible()
  await expect(calendar.getByRole('region', { name: 'Upcoming' })).toBeVisible()
  await calendar.getByRole('region', { name: 'Past days' }).getByRole('button').first().click()
  await expect(calendar).toBeHidden()
  await expect(page.getByText('Done yesterday')).toBeVisible()
  await page.getByRole('button', { name: 'Today', exact: true }).click()
})

test('runs a quick task timer on top of its column', async () => {
  await page.getByRole('link', { name: 'Daily Tasks', exact: true }).first().click()
  const input = page.getByPlaceholder(/Add a task/)
  await input.fill('Regular doing')
  await input.press('Enter')
  await setCardStatus('Regular doing', 'Doing')
  await page.getByRole('button', { name: 'Quick task', exact: true }).click()
  await page.getByRole('menuitem', { name: 'Quick task · 15 min' }).click()
  await input.fill('Quick fifteen')
  await input.press('Enter')
  // A quick task starts in Doing, first in the column, with a running red timer.
  const quickCard = column('pending').locator('[data-slot="task-card"]').first()
  await expect(quickCard).toContainText('Quick fifteen')
  await expect(quickCard.getByRole('timer')).toHaveAccessibleName(/1[45]:\d\d left/)
  await quickCard.getByRole('button', { name: 'Pause timer' }).click()
  await expect(quickCard.getByRole('timer')).toHaveAccessibleName(/Paused/)
  await quickCard.getByRole('button', { name: 'Add one minute' }).click()
  await expect(quickCard.getByRole('timer')).toHaveAccessibleName(/Paused, 1[56]:\d\d left/)
  await quickCard.getByRole('button', { name: 'Resume timer' }).click()
  await expect(quickCard.getByRole('timer')).toHaveAccessibleName(/left/)
  await setCardStatus('Quick fifteen', 'Done')
  await expect(column('completed').getByText('Quick fifteen')).toBeVisible()
  await expect(page.getByRole('timer')).toHaveCount(0)
})

test('moves an exciting task to the top and a stuck one to the bottom of its column', async () => {
  await page.getByRole('link', { name: 'Daily Tasks', exact: true }).first().click()
  const input = page.getByPlaceholder(/Add a task/)
  for (const title of ['Mood thrilling', 'Mood waiting', 'Mood plain']) {
    await input.fill(title)
    await input.press('Enter')
    await expect(column('todo').getByText(title)).toBeVisible()
  }
  const setMood = async (text: string, mood: RegExp) => {
    await card(text).first().getByRole('button', { name: 'Task actions' }).click()
    await page.getByRole('menuitem', { name: 'Mood' }).click()
    await page.getByRole('menuitemradio', { name: mood }).click()
  }
  const cards = column('todo').locator('[data-slot="task-card"]')
  await setMood('Mood thrilling', /^Exciting/)
  await expect(cards.first()).toContainText('Mood thrilling')
  await expect(card('Mood thrilling').locator('[data-mood="excited"]')).toHaveAccessibleName(
    'Mood: Exciting'
  )
  await setMood('Mood waiting', /^Stuck/)
  await expect(cards.last()).toContainText('Mood waiting')
  // Clearing the mood puts the card back among the regular ones.
  await setMood('Mood thrilling', /^No mood/)
  await expect(card('Mood thrilling').locator('[data-slot="task-mood"]')).toHaveCount(0)
  for (const title of ['Mood thrilling', 'Mood waiting', 'Mood plain']) await deleteCard(title)
  await expect(page.getByText('Mood plain')).toHaveCount(0)
})

test('opens quick notes in a resizable drawer', async () => {
  await page.getByRole('link', { name: 'Daily Tasks', exact: true }).first().click()
  await page.getByRole('button', { name: /^Quick notes/ }).click()
  const drawer = page.getByRole('dialog', { name: 'Quick notes' })
  await expect(drawer).toBeVisible()
  const handle = drawer.getByRole('separator', { name: 'Resize quick notes' })
  const before = Number(await handle.getAttribute('aria-valuenow'))
  await handle.focus()
  await handle.press('ArrowLeft')
  await expect(handle).toHaveAttribute('aria-valuenow', String(before + 32))
  await page.keyboard.press('Escape')
  await expect(drawer).toBeHidden()
})

test('edits a quick note and saves a key from it to the vault', async () => {
  await page.getByRole('link', { name: 'Daily Tasks', exact: true }).first().click()
  await page.getByRole('button', { name: /^Quick notes/ }).click()
  const drawer = page.getByRole('dialog', { name: 'Quick notes' })
  await drawer.getByPlaceholder(/Jot a quick note/).fill('Draft to edit')
  await drawer.getByRole('button', { name: 'Add' }).click()
  const note = drawer.locator('[data-slot="quick-note-card"]')
  await expect(note.first().getByLabel('Quick note text')).toHaveValue('Draft to edit')

  // Edit in the dialog.
  await note.first().getByRole('button', { name: 'Edit quick note' }).click()
  const editor = page.getByRole('dialog', { name: 'Edit quick note' })
  await editor.getByRole('textbox').fill('Example service sk-test-4f9aQ2zT7bX1cV8nM3kL6pR0')
  await editor.getByRole('button', { name: 'Save' }).click()
  await expect(editor).toBeHidden()
  const text = note.first().getByLabel('Quick note text')
  await expect(text).toHaveValue('Example service sk-test-4f9aQ2zT7bX1cV8nM3kL6pR0')

  // Inline editing still works.
  await text.click()
  await text.press('End')
  await text.pressSequentially(' ')
  await expect(text).toHaveValue('Example service sk-test-4f9aQ2zT7bX1cV8nM3kL6pR0 ')

  await page.keyboard.press('Escape')
  await expect(drawer).toBeHidden()
})

test('writes a quick note in the floating window and the drawer shows it', async () => {
  await page.getByRole('link', { name: 'Daily Tasks', exact: true }).first().click()
  await page.getByRole('button', { name: /^Quick notes/ }).click()
  const drawer = page.getByRole('dialog', { name: 'Quick notes' })
  const [floating] = await Promise.all([
    app.waitForEvent('window'),
    drawer.getByRole('button', { name: 'Open in a floating window' }).click()
  ])
  await floating.waitForLoadState('domcontentloaded')
  await expect(floating.getByRole('heading', { name: 'Quick note' })).toBeVisible()
  const pin = floating.getByRole('button', { name: 'Stop keeping on top' })
  await expect(pin).toHaveAttribute('aria-pressed', 'true')
  const box = floating.getByPlaceholder(/Jot a quick note/)
  await box.fill('Written beside another app')
  await box.press('Control+Enter')
  await expect(box).toHaveValue('')
  // The main window reloads its list when another window changes the quick notes.
  await expect(
    drawer.locator('[data-slot="quick-note-card"]').first().getByLabel('Quick note text')
  ).toHaveValue('Written beside another app')
  await floating.getByRole('button', { name: 'Close' }).click()
  await expect.poll(() => app.windows().length).toBe(1)
  // Later tests expect the note written in the drawer to be the newest one.
  const cards = drawer.locator('[data-slot="quick-note-card"]')
  const total = await cards.count()
  await cards.first().getByRole('button', { name: 'Delete' }).click()
  await expect(cards).toHaveCount(total - 1)
  await page.keyboard.press('Escape')
  await expect(drawer).toBeHidden()
})

test('moves the cards a column shows to the next day from the column menu', async () => {
  await page.getByRole('link', { name: 'Daily Tasks', exact: true }).first().click()
  const input = page.getByPlaceholder(/Add a task/)
  for (const title of ['Column move one', 'Column move two', 'Column stays']) {
    await input.fill(title)
    await input.press('Enter')
    await expect(column('todo').getByText(title)).toBeVisible()
  }
  // With a filter on, only the cards it shows move, and the menu says so.
  const search = page.getByPlaceholder('Search tasks')
  await search.fill('Column move')
  await expect(column('todo').locator('[data-slot="task-card"]')).toHaveCount(2)
  await page.getByRole('button', { name: 'To do column actions' }).click()
  await expect(page.getByText('Move the 2 task(s) of this column to')).toBeVisible()
  await expect(page.getByText('Only the tasks the filters show are moved.')).toBeVisible()
  await page.getByRole('menuitem', { name: /^Next day/ }).click()
  await expect(column('todo').locator('[data-slot="task-card"]')).toHaveCount(0)
  await search.fill('')
  await expect(card('Column stays')).toBeVisible()
  await expect(card('Column move one')).toHaveCount(0)

  await page.getByRole('button', { name: 'Next day' }).click()
  // Still "To do", now on the next day.
  await expect(column('todo').getByText('Column move one')).toBeVisible()
  await expect(column('todo').getByText('Column move two')).toBeVisible()
  await page.getByRole('button', { name: 'Today', exact: true }).click()

  // The day actions live in the columns: priority order in Doing, clearing in Done.
  await page.getByRole('button', { name: 'Doing column actions' }).click()
  await expect(page.getByRole('menuitem', { name: 'Apply priority order' })).toBeVisible()
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Done column actions' }).click()
  await expect(page.getByRole('menuitem', { name: /Clear completed/ })).toBeVisible()
  await page.keyboard.press('Escape')
})

test('writes dates in the format chosen in Settings and picks them in the calendar', async () => {
  const pad = (value: number) => String(value).padStart(2, '0')
  const inDays = (days: number) => {
    const date = new Date()
    date.setDate(date.getDate() + days)
    return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()}`
  }
  await page.getByRole('link', { name: 'Settings', exact: true }).first().click()
  await page.getByRole('combobox', { name: 'Date format' }).click()
  await page.getByRole('option', { name: /^DD\/MM\/YYYY/ }).click()
  await expect(page.getByText(`Today: ${inDays(0)}`)).toBeVisible()

  await page.getByRole('link', { name: 'Daily Tasks', exact: true }).first().click()
  const input = page.getByPlaceholder(/Add a task/)
  await input.fill('Date picker task')
  await input.press('Enter')
  const item = card('Date picker task')
  await item.hover()
  await item.getByRole('button', { name: 'Edit task' }).click()
  const dialog = page.getByRole('dialog', { name: 'Edit task' })
  const dateButton = dialog.getByLabel('Date', { exact: true })
  await expect(dateButton).toHaveText(inDays(0))
  await dateButton.click()
  // The typed field uses the same format; a date that does not exist is refused.
  const typed = page.getByRole('textbox', { name: 'Type a date' })
  await expect(typed).toHaveValue(inDays(0))
  await typed.fill('31/02/2026')
  await typed.press('Enter')
  await expect(page.locator('[data-slot="date-panel"]').getByRole('alert')).toHaveText(
    'Not a valid date. Use DD/MM/YYYY.'
  )
  await typed.fill(inDays(2))
  await typed.press('Enter')
  await expect(dateButton).toHaveText(inDays(2))
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(item).toHaveCount(0)

  // Back to the automatic format so later checks see the language's dates.
  await page.getByRole('link', { name: 'Settings', exact: true }).first().click()
  await page.getByRole('combobox', { name: 'Date format' }).click()
  await page.getByRole('option', { name: /^Automatic/ }).click()
  await page.getByRole('link', { name: 'Daily Tasks', exact: true }).first().click()
})

test('opens the task actions from the row menu button', async () => {
  await page.getByRole('link', { name: 'Daily Tasks', exact: true }).first().click()
  const input = page.getByPlaceholder(/Add a task/)
  await input.fill('Task with menu')
  await input.press('Enter')
  const rows = page.getByRole('listitem').filter({ hasText: 'Task with menu' })
  await expect(rows).toHaveCount(1)
  await rows.first().getByRole('button', { name: 'Task actions' }).click()
  // Duplicate is a submenu: "Same day" copies right below, the other items copy to another day.
  await page.getByRole('menuitem', { name: 'Duplicate' }).click()
  await page.getByRole('menuitem', { name: 'Same day' }).click()
  await expect(rows).toHaveCount(2)
})

test('adds a bookmark without fetching metadata and keeps it after a restart', async () => {
  await page.getByRole('link', { name: 'Bookmarks', exact: true }).first().click()
  await page.getByRole('button', { name: 'Add bookmark' }).first().click()
  await page.getByRole('dialog').getByLabel('Address').fill('docs.example.org/guide')
  await page.getByRole('dialog').getByLabel('Title', { exact: true }).fill('Example guide')
  await page
    .getByRole('dialog')
    .getByRole('checkbox', { name: 'Fetch title, description and icon from the website' })
    .click()
  await page.getByRole('dialog').getByRole('button', { name: 'Add', exact: true }).click()
  await expect(page.getByText('Example guide', { exact: true })).toBeVisible()

  // Every row has an Edit button; the dialog opens with the saved values.
  await page.getByRole('button', { name: 'Edit', exact: true }).first().click()
  const titleField = page.getByRole('dialog').getByLabel('Title', { exact: true })
  await expect(titleField).toHaveValue('Example guide')
  await titleField.fill('Example guide (edited)')
  await page.getByRole('dialog').getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByText('Example guide (edited)')).toBeVisible()

  await app.close()
  await launch()
  await page.getByRole('link', { name: 'Bookmarks', exact: true }).first().click()
  await expect(page.getByText('Example guide (edited)')).toBeVisible()
  await expect(page.getByText('docs.example.org')).toBeVisible()
})

test('creates the vault, stores an encrypted API key and unlocks it after a restart', async () => {
  const master = 'e2e master password 42'
  const secret = 'sk_test_e2e_fictional_000'
  await openApiKeys()
  const masterField = page.getByLabel('Master password', { exact: true })
  await masterField.fill(master)
  // Every password field has an eye toggle to see what was typed.
  await expect(masterField).toHaveAttribute('type', 'password')
  await page.getByRole('button', { name: 'Show' }).first().click()
  await expect(masterField).toHaveAttribute('type', 'text')
  await page.getByRole('button', { name: 'Hide' }).first().click()
  await expect(masterField).toHaveAttribute('type', 'password')
  await page.getByLabel('Confirm password').fill(master)
  await page.getByRole('button', { name: 'Create vault' }).click()

  // A new vault shows its recovery key once; it can only be closed after confirming it is saved.
  const recoveryDialog = page.getByRole('dialog', { name: 'Save your recovery key' })
  await expect(recoveryDialog).toBeVisible({ timeout: 15000 })
  const keyOutput = recoveryDialog.getByLabel('Recovery key', { exact: true })
  await expect(keyOutput).toHaveText(/^([0-9A-Z]{4}-){7}[0-9A-Z]{4}$/, { timeout: 15000 })
  recoveryKey = (await keyOutput.textContent()) ?? ''
  const done = recoveryDialog.getByRole('button', { name: 'Done' })
  await expect(done).toBeDisabled()
  await recoveryDialog
    .getByRole('checkbox', { name: 'I saved the recovery key somewhere safe' })
    .click()
  await done.click()
  await expect(recoveryDialog).toHaveCount(0)
  await expect(page.getByText('No API keys yet')).toBeVisible({ timeout: 15000 })

  await page.getByRole('button', { name: 'Add API key' }).first().click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Name').fill('Example sandbox')
  await dialog.getByLabel('Secret').fill(secret)
  await dialog.getByRole('button', { name: 'Add', exact: true }).click()
  await expect(page.getByRole('cell', { name: /Example sandbox/ })).toBeVisible()
  await expect(page.getByText(secret)).toHaveCount(0)
  await page.getByRole('button', { name: 'Reveal API key' }).click()
  await expect(page.getByText(secret)).toBeVisible()

  // The project's Credentials tab lists only entries assigned to it; adding there preselects it.
  await page.getByRole('link', { name: 'Projects', exact: true }).first().click()
  await page.getByText('E2E Project').first().click()
  await page.getByRole('tab', { name: /Credentials/ }).click()
  await expect(page.getByText('No credentials linked to this project')).toBeVisible()
  await page.getByRole('button', { name: 'Add password' }).click()
  const passwordDialog = page.getByRole('dialog')
  await passwordDialog.getByLabel('Name').fill('Staging admin')
  await passwordDialog.getByLabel('Password', { exact: true }).fill('fictional-pass-000')
  await passwordDialog.getByRole('button', { name: 'Add', exact: true }).click()
  await expect(page.getByText('Staging admin')).toBeVisible()
  await expect(page.getByText('Example sandbox')).toHaveCount(0)
  await expect(page.getByRole('tab', { name: /Credentials/ })).toContainText('1')
  await openApiKeys()

  const vaultDir = join(userData, 'vault')
  for (const file of ['keyring.enc', 'credentials.enc']) {
    const content = await fs.readFile(join(vaultDir, file), 'utf8')
    expect(content).not.toContain(secret)
    expect(content).not.toContain('Example sandbox')
    expect(content).not.toContain(master)
  }

  await app.close()
  await launch()
  await openApiKeys()
  // Locked, the list still shows the names (device-bound index) but no secret or description.
  await expect(page.getByRole('cell', { name: /Example sandbox/ })).toBeVisible({ timeout: 15000 })
  await expect(page.getByText(secret)).toHaveCount(0)
  await page.getByRole('button', { name: 'Reveal API key' }).click()
  const unlockDialog = page.getByRole('dialog')
  await expect(unlockDialog.getByText('Vault is locked')).toBeVisible()
  await unlockDialog.getByLabel('Master password').fill('not the password')
  await unlockDialog.getByRole('button', { name: 'Unlock', exact: true }).click()
  await expect(page.getByText('Wrong master password.')).toBeVisible({ timeout: 15000 })
  // The typed value stays in the field so it can be checked and corrected.
  await expect(unlockDialog.getByLabel('Master password')).toHaveValue('not the password')
  await unlockDialog.getByLabel('Master password').fill(master)
  await unlockDialog.getByRole('button', { name: 'Unlock', exact: true }).click()
  await expect(unlockDialog).toHaveCount(0, { timeout: 15000 })
  await page.getByRole('button', { name: 'Reveal API key' }).click()
  await expect(page.getByText(secret)).toBeVisible()

  await page.keyboard.press('Control+Shift+L')
  await expect(page.getByText(secret)).toHaveCount(0)
  await page.getByRole('button', { name: 'Unlock vault' }).click()
  await expect(page.getByRole('dialog').getByText('Vault is locked')).toBeVisible()

  // Forgotten master password: the recovery key sets a new one and keeps every credential.
  await page.getByRole('button', { name: 'Forgot your master password?' }).click()
  await page.getByLabel('Recovery key', { exact: true }).fill(recoveryKey.toLowerCase())
  await page.getByLabel('New master password').fill('e2e recovered password 43')
  await page.getByLabel('Confirm password').fill('e2e recovered password 43')
  await page.getByRole('button', { name: 'Recover vault' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0, { timeout: 15000 })
  await expect(page.getByRole('button', { name: 'Lock', exact: true })).toBeVisible()
  await page.keyboard.press('Control+Shift+L')
  await expect(page.getByRole('button', { name: 'Unlock vault' })).toBeVisible()
})

test('saves an API key written in a quick note to the vault and takes it out of the note', async () => {
  const key = 'sk-test-4f9aQ2zT7bX1cV8nM3kL6pR0'
  await page.getByRole('link', { name: 'Daily Tasks', exact: true }).first().click()
  await page.getByRole('button', { name: /^Quick notes/ }).click()
  const drawer = page.getByRole('dialog', { name: 'Quick notes' })
  const note = drawer.locator('[data-slot="quick-note-card"]').first()
  await expect(note.getByLabel('Quick note text')).toHaveValue(new RegExp(key))

  // The vault is locked: the unlock dialog comes first, then the prefilled API key form.
  await note.getByRole('button', { name: 'Save to vault' }).click()
  await page.getByRole('menuitem', { name: 'As an API key' }).click()
  const unlockDialog = page.getByRole('dialog').filter({ hasText: 'Vault is locked' })
  await unlockDialog.getByLabel('Master password').fill('e2e recovered password 43')
  await unlockDialog.getByRole('button', { name: 'Unlock', exact: true }).click()
  const form = page.getByRole('dialog', { name: 'Add API key' })
  await expect(form).toBeVisible({ timeout: 15000 })
  await expect(form.getByLabel('Name')).toHaveValue('Example service')
  await expect(form.getByLabel('Secret')).toHaveValue(key)
  await form.getByRole('button', { name: 'Add', exact: true }).click()
  await expect(form).toBeHidden()

  // The secret leaves the quick note (the database copy too); Undo is offered in the toast.
  await expect(note.getByLabel('Quick note text')).toHaveValue(
    'Example service [saved in the vault: Example service] '
  )
  await page.keyboard.press('Escape')
  await expect(drawer).toBeHidden()
  await openApiKeys()
  await expect(page.getByRole('cell', { name: /Example service/ })).toBeVisible()
  await page.keyboard.press('Control+Shift+L')
  await expect(page.getByRole('button', { name: 'Unlock vault' })).toBeVisible()
})

test('finds notes and projects through the global search in the command palette', async () => {
  await page.getByRole('link', { name: 'Daily Tasks', exact: true }).first().click()
  await page.keyboard.press('Control+K')
  const input = page.getByPlaceholder('Type a command or search…')
  await input.fill('autosave')
  await expect(page.getByRole('option', { name: /Renamed note/ })).toBeVisible()
  await input.fill('E2E Proj')
  await page
    .getByRole('option', { name: /E2E Project/ })
    .first()
    .click()
  await expect(page.getByRole('heading', { name: 'E2E Project', level: 1 })).toBeVisible()
})

test('creates a note from a built-in template with its placeholders filled', async () => {
  await page.getByRole('tab', { name: /Notes/ }).click()
  await page.getByRole('button', { name: 'New note from template' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: /Meeting notes/ }).click()
  await dialog.getByLabel('Note title').fill('Kickoff meeting')
  await dialog.getByRole('button', { name: 'Create note' }).click()
  const projectsDir = join(userData, 'projects')
  const [projectId] = await userProjectIds()
  const file = join(projectsDir, projectId, 'notes', 'Kickoff meeting.md')
  await expect
    .poll(() => fs.readFile(file, 'utf8').catch(() => ''), { timeout: 10000 })
    .toContain('# Kickoff meeting')
  const content = await fs.readFile(file, 'utf8')
  expect(content).toContain('**Project:** E2E Project')
  expect(content).not.toContain('{{')
})

test('creates a full backup from Settings', async () => {
  await page.getByRole('link', { name: 'Settings', exact: true }).first().click()
  await page.getByText('Backup', { exact: true }).first().click()
  await page.getByRole('button', { name: 'Create backup' }).click()
  await expect(page.getByText(/Backup created/)).toBeVisible({ timeout: 20000 })
  const backups = await fs.readdir(join(userData, 'backups'))
  expect(backups.some((name) => /^notely-backup-\d{8}-\d{6}\.zip$/.test(name))).toBe(true)
})

test('lets an AI agent add a task through the MCP bridge and the board shows it', async () => {
  await page.getByRole('link', { name: 'Settings', exact: true }).first().click()
  await page.getByText('AI agents', { exact: true }).first().click()
  await page.getByRole('switch', { name: 'Allow AI agents (MCP)' }).click()
  await expect(page.getByText('On · 0 connected')).toBeVisible({ timeout: 10000 })
  // The token is never shown; the Copy button puts it on the clipboard from the main process.
  await page.getByRole('button', { name: 'Copy' }).first().click()
  await expect(page.getByText('Access token copied')).toBeVisible()
  const token = await app.evaluate(({ clipboard }) => clipboard.readText())
  expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/)
  await expect(page.locator('[data-slot="mcp-settings"]')).not.toContainText(token)

  await page.getByRole('link', { name: 'Daily Tasks', exact: true }).first().click()
  const output = await new Promise<string>((resolveRun, reject) => {
    const child = spawn(process.execPath, [resolve('resources/mcp/notely-mcp.cjs')], {
      env: { ...process.env, NOTELY_MCP_PIPE: mcpPipe, NOTELY_MCP_TOKEN: token }
    })
    let stdout = ''
    child.stdout.setEncoding('utf8')
    child.stdout.on('data', (chunk: string) => {
      stdout += chunk
      if (stdout.split('\n').filter(Boolean).length >= 2) child.stdin.end()
    })
    child.on('exit', () => resolveRun(stdout))
    child.on('error', reject)
    const send = (message: unknown) => child.stdin.write(`${JSON.stringify(message)}\n`)
    send({
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'e2e' } }
    })
    send({
      jsonrpc: '2.0',
      id: 2,
      method: 'tools/call',
      params: { name: 'create_task', arguments: { title: 'Task from an agent' } }
    })
  })
  expect(output).toContain('Task from an agent')
  await expect(column('todo').getByText('Task from an agent')).toBeVisible({ timeout: 10000 })
  await deleteCard('Task from an agent')
  await page.getByRole('link', { name: 'Settings', exact: true }).first().click()
  await page.getByText('AI agents', { exact: true }).first().click()
  await page.getByRole('switch', { name: 'Allow AI agents (MCP)' }).click()
  await expect(page.getByText('Off', { exact: true })).toBeVisible()
})

test('closing the window keeps Notely running in the tray, off the taskbar', async () => {
  const state = await app.evaluate(async ({ BrowserWindow }) => {
    const window = BrowserWindow.getAllWindows()[0]
    window.close()
    await new Promise((resolveWait) => setTimeout(resolveWait, 300))
    const hidden = !window.isDestroyed() && !window.isVisible()
    window.show()
    return { hidden, windows: BrowserWindow.getAllWindows().length }
  })
  expect(state).toEqual({ hidden: true, windows: 1 })
  await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible()
})

test('deletes a project with notes while the file watcher is running', async () => {
  const projectsDir = join(userData, 'projects')
  const [projectId] = await userProjectIds()
  await page.getByRole('link', { name: 'Projects', exact: true }).first().click()
  // Projects are shown as a list (the grid view is switched off).
  await expect(page.getByRole('button', { name: 'Grid view' })).toHaveCount(0)
  const row = page.getByRole('main').getByRole('listitem').filter({ hasText: 'E2E Project' })
  await row.first().getByRole('button', { name: 'Actions' }).click()
  await page.getByRole('menuitem', { name: 'Delete' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete project' }).click()
  // The confirmation dialog closes as soon as the user confirms.
  await expect(page.getByRole('alertdialog')).toHaveCount(0)
  await expect(page.getByText('Project "E2E Project" deleted')).toBeVisible()
  await expect.poll(() => fs.readdir(projectsDir)).not.toContain(projectId)
  const trashed = await fs.readdir(join(userData, 'trash', 'projects'))
  expect(trashed.some((name) => name.startsWith(projectId))).toBe(true)
})

test('switches to dark mode and persists it across restarts', async () => {
  await page.getByRole('link', { name: 'Settings', exact: true }).first().click()
  await page.getByRole('link', { name: 'Appearance' }).click()
  await page.getByRole('button', { name: 'Dark', exact: true }).click()
  await expect
    .poll(() => page.evaluate(() => document.documentElement.classList.contains('dark')))
    .toBe(true)

  // Wait for the atomic write of settings.json, then restart.
  await expect
    .poll(async () => {
      const raw = await fs
        .readFile(join(userData, 'settings', 'settings.json'), 'utf8')
        .catch(() => '{}')
      return (JSON.parse(raw) as { appearance?: { theme?: string } }).appearance?.theme
    })
    .toBe('dark')

  await app.close()
  await launch()
  expect(await page.evaluate(() => document.documentElement.classList.contains('dark'))).toBe(true)
  await page.screenshot({ path: 'test-results/dark-mode.png' })
})

test('creates a project with a custom color shown on its tasks', async () => {
  await page.getByRole('link', { name: 'Projects', exact: true }).first().click()
  await page.getByRole('button', { name: 'New project' }).first().click()
  await page.getByLabel('Name').fill('Custom Color Project')
  const hex = page.getByLabel('Hex color')
  await hex.fill('#12ab34')
  await expect(page.getByLabel('Custom color')).toHaveValue('#12ab34')
  await page.getByRole('button', { name: 'Create project' }).click()
  await expect(page.getByRole('heading', { name: 'Custom Color Project', level: 1 })).toBeVisible()

  await page.getByRole('link', { name: 'Daily Tasks', exact: true }).first().click()
  const input = page.getByPlaceholder(/Add a task/)
  await input.fill('Colored task')
  await input.press('Enter')
  const row = card('Colored task')
  await row.getByRole('button', { name: 'Task actions' }).click()
  await page.getByRole('menuitem', { name: 'Project' }).click()
  await page.getByRole('menuitemradio', { name: 'Custom Color Project' }).click()
  await expect(row.getByText('Custom Color Project')).toBeVisible()
  // Without a logo the card shows a square in the project colour with its initial.
  const mark = row.locator('[data-slot="project-mark"]')
  await expect(mark).toHaveText('C')
  await expect(mark).toHaveCSS('background-color', 'rgb(18, 171, 52)')
})

test('switches the sidebar favorites between the list and the grid', async () => {
  await page.getByRole('link', { name: 'Projects', exact: true }).first().click()
  await page.getByRole('button', { name: 'New project' }).first().click()
  await page.getByLabel('Name').fill('Starred Project')
  await page.getByRole('button', { name: 'Create project' }).click()
  await expect(page.getByRole('heading', { name: 'Starred Project', level: 1 })).toBeVisible()
  await page.getByRole('button', { name: 'Add to favorites' }).click()

  const sidebar = page.locator('[data-sidebar="sidebar"]')
  const favorite = sidebar.getByRole('link', { name: /Starred Project/ })
  await expect(favorite).toContainText('No open tasks · 0 notes')

  await sidebar.getByRole('button', { name: 'Show favorites as a grid' }).click()
  await expect(favorite).toHaveAccessibleName('Starred Project')
  await expect(favorite).not.toContainText('No open tasks')
  await expect(sidebar.getByText('Open:')).toBeVisible()

  await sidebar.getByRole('button', { name: 'Show favorites as a list' }).click()
  await expect(favorite).toContainText('No open tasks · 0 notes')
})

test('adds a project task in "To do", shows it on the board and moves it to "Doing"', async () => {
  await page.getByRole('link', { name: 'Projects', exact: true }).first().click()
  await page.getByRole('button', { name: 'New project' }).first().click()
  await page.getByLabel('Name').fill('Backlog Project')
  await page.getByRole('button', { name: 'Create project' }).click()
  await expect(page.getByRole('heading', { name: 'Backlog Project', level: 1 })).toBeVisible()
  await page.getByRole('tab', { name: /Tasks/ }).click()
  const quickAdd = page.getByPlaceholder(/Add a task for this project/)
  await quickAdd.fill('Someday task')
  await quickAdd.press('Enter')
  await expect(page.getByRole('tab', { name: /Tasks/ })).toContainText('1')

  // A new task starts in "To do".
  const row = page.getByRole('listitem').filter({ hasText: 'Someday task' })
  const todoSection = page.getByRole('region', { name: /To do/ })
  await expect(todoSection.getByText('Someday task')).toBeVisible()

  // On Daily Tasks the "To do" of every project for today is the To do column.
  await page.getByRole('link', { name: 'Daily Tasks', exact: true }).first().click()
  await expect(page.getByRole('heading', { name: 'Today' })).toBeVisible()
  await expect(column('todo').getByText('Someday task')).toBeVisible()
  await expect(column('pending').getByText('Someday task')).toHaveCount(0)

  await page.goBack()
  await expect(page.getByRole('tab', { name: /Tasks/ })).toHaveAttribute('aria-selected', 'true')
  // The project page reloads its tasks on return, which can close a menu opened too early.
  await expect(async () => {
    await page.keyboard.press('Escape')
    await row.getByRole('button', { name: 'Task actions' }).click()
    await page.getByRole('menuitem', { name: 'Status' }).click({ timeout: 2000 })
    await page.getByRole('menuitemradio', { name: 'Doing' }).click({ timeout: 2000 })
  }).toPass({ timeout: 15000 })
  await expect(page.getByRole('region', { name: /Doing/ }).getByText('Someday task')).toBeVisible()
  await page.getByRole('link', { name: 'Daily Tasks', exact: true }).first().click()
  await expect(column('pending').getByText('Someday task')).toBeVisible()
  await expect(column('todo').getByText('Someday task')).toHaveCount(0)

  // "Add to To do" creates a backlog task straight from the board.
  await column('todo').getByRole('button', { name: 'Add to To do' }).click()
  const addTodo = column('todo').getByRole('textbox', { name: 'Add to To do' })
  await addTodo.fill('Board backlog idea')
  await addTodo.press('Enter')
  await expect(column('todo').getByText('Board backlog idea')).toBeVisible()
})

test('erases a vault whose master password is forgotten and starts over', async () => {
  await openApiKeys()
  await page.getByRole('button', { name: 'Unlock vault' }).click({ timeout: 15000 })
  await expect(page.getByRole('dialog').getByText('Vault is locked')).toBeVisible()
  await page.getByRole('button', { name: 'Forgot your master password?' }).click()
  await page.getByRole('button', { name: "I don't have the recovery key" }).click()
  const erase = page.getByRole('button', { name: 'Erase vault' })
  await expect(erase).toBeDisabled()
  await page.getByLabel('Type ERASE to confirm').fill('erase')
  await erase.click()
  await expect(page.getByText('Create your vault')).toBeVisible({ timeout: 15000 })
  const files = await fs.readdir(join(userData, 'vault'))
  expect(files.some((file) => /^reset-\d+\.notelyvault$/.test(file))).toBe(true)
  expect(files).not.toContain('keyring.enc')
})
