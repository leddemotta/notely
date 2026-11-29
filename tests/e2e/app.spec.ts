import {
  _electron as electron,
  expect,
  test,
  type ElectronApplication,
  type Page
} from '@playwright/test'
import { promises as fs } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

/**
 * Smoke tests against the built application (`electron-vite build` must run first; `pnpm test:e2e`
 * does that). Every run uses a fresh, isolated data directory through NOTELY_USER_DATA.
 */

let userData: string
let app: ElectronApplication
let page: Page

async function launch(): Promise<void> {
  app = await electron.launch({
    args: [resolve('out/main/index.js')],
    env: { ...process.env, NOTELY_USER_DATA: userData, NODE_ENV: 'test' }
  })
  page = await app.firstWindow()
  await page.waitForLoadState('domcontentloaded')
  await page.getByRole('heading', { name: 'Today' }).waitFor()
}

test.beforeAll(async () => {
  userData = await fs.mkdtemp(join(tmpdir(), 'notely-e2e-'))
  await launch()
})

test.afterAll(async () => {
  await app?.close()
  await fs.rm(userData, { recursive: true, force: true })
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
    ['API Keys', 'API Keys'],
    ['Passwords', 'Passwords'],
    ['Settings', 'Settings']
  ] as const) {
    await page.getByRole('link', { name: label, exact: true }).first().click()
    await expect(page.getByRole('heading', { name: heading, level: 1 })).toBeVisible()
  }
  await page.getByRole('link', { name: 'API Keys', exact: true }).click()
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
  await page.getByRole('tab', { name: /Notes/ }).click()
  await page.getByRole('button', { name: 'New note' }).first().click()
  const editor = page.locator('.milkdown .ProseMirror')
  await editor.click()
  await page.keyboard.type('# From e2e\n\nWritten by autosave.')

  const projectsDir = join(userData, 'projects')
  const projectIds = await fs.readdir(projectsDir)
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
})

test('adds a daily task that survives a restart and can be completed', async () => {
  await page.getByRole('link', { name: 'Daily Tasks', exact: true }).first().click()
  const input = page.getByPlaceholder(/Add a task/)
  await input.fill('Persisted task')
  await input.press('Enter')
  await expect(page.getByText('Persisted task')).toBeVisible()
  await page.getByRole('checkbox', { name: 'Mark as completed' }).first().click()
  await expect(page.getByText(/1 of 1 done/)).toBeVisible()

  await app.close()
  await launch()
  await expect(page.getByText('Persisted task')).toBeVisible()
  await expect(page.getByText(/1 of 1 done/)).toBeVisible()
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
  await expect(page.getByText('Example guide')).toBeVisible()

  await app.close()
  await launch()
  await page.getByRole('link', { name: 'Bookmarks', exact: true }).first().click()
  await expect(page.getByText('Example guide')).toBeVisible()
  await expect(page.getByText('docs.example.org')).toBeVisible()
})

test('creates the vault, stores an encrypted API key and unlocks it after a restart', async () => {
  const master = 'e2e master password 42'
  const secret = 'sk_test_e2e_fictional_000'
  await page.getByRole('link', { name: 'API Keys', exact: true }).first().click()
  await page.getByLabel('Master password', { exact: true }).fill(master)
  await page.getByLabel('Confirm password').fill(master)
  await page.getByRole('button', { name: 'Create vault' }).click()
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

  const vaultDir = join(userData, 'vault')
  for (const file of ['keyring.enc', 'credentials.enc']) {
    const content = await fs.readFile(join(vaultDir, file), 'utf8')
    expect(content).not.toContain(secret)
    expect(content).not.toContain('Example sandbox')
    expect(content).not.toContain(master)
  }

  await app.close()
  await launch()
  await page.getByRole('link', { name: 'API Keys', exact: true }).first().click()
  await expect(page.getByText('Vault is locked')).toBeVisible()
  await page.getByLabel('Master password').fill('not the password')
  await page.getByRole('button', { name: 'Unlock' }).click()
  await expect(page.getByText('Wrong master password.')).toBeVisible({ timeout: 15000 })
  await page.getByLabel('Master password').fill(master)
  await page.getByRole('button', { name: 'Unlock' }).click()
  await expect(page.getByRole('cell', { name: /Example sandbox/ })).toBeVisible({ timeout: 15000 })

  await page.keyboard.press('Control+Shift+L')
  await expect(page.getByText('Vault is locked')).toBeVisible()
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
  const [projectId] = await fs.readdir(projectsDir)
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
  const [projectId] = await fs.readdir(projectsDir)
  await page.getByRole('link', { name: 'Projects', exact: true }).first().click()
  const card = page.locator('[data-slot="card"]').filter({ hasText: 'E2E Project' }).first()
  await card.getByRole('button', { name: 'Actions' }).click()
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
