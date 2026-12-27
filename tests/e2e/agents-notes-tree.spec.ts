import {
  _electron as electron,
  expect,
  test,
  type ElectronApplication,
  type Locator,
  type Page
} from '@playwright/test'
import { randomBytes } from 'node:crypto'
import { promises as fs } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const GENERAL_PROJECT_ID = '00000000-0000-4000-8000-000000000001'

/** A 1x1 PNG. */
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64'
)

/**
 * Each test gets a fresh Notely, a private MCP pipe and its own CODEX_HOME, so nothing here can
 * meet a real Notely or touch the real %USERPROFILE%\.codex\config.toml.
 */
async function withApp(
  run: (
    app: ElectronApplication,
    page: Page,
    dirs: { userData: string; codexHome: string }
  ) => Promise<void>
) {
  const userData = await fs.mkdtemp(join(tmpdir(), 'notely-e2e-agents-'))
  const codexHome = await fs.mkdtemp(join(tmpdir(), 'notely-e2e-codex-'))
  const app = await electron.launch({
    args: [resolve('out/main/index.js')],
    env: {
      ...process.env,
      NOTELY_USER_DATA: userData,
      NODE_ENV: 'test',
      CODEX_HOME: codexHome,
      NOTELY_MCP_PIPE: String.raw`\\.\pipe\notely-mcp-e2e-` + randomBytes(6).toString('hex')
    }
  })
  try {
    const page = await app.firstWindow()
    await page.getByRole('heading', { name: 'Today' }).waitFor()
    await page.getByRole('dialog', { name: 'Welcome to Notely' }).waitFor()
    await page.keyboard.press('Escape')
    await run(app, page, { userData, codexHome })
  } finally {
    await app.close()
    await fs.rm(userData, { recursive: true, force: true })
    await fs.rm(codexHome, { recursive: true, force: true })
  }
}

/** Pointer drag with small steps (dnd-kit starts after 5 px). */
async function drag(page: Page, source: Locator, target: Locator) {
  const from = (await source.boundingBox())!
  const to = (await target.boundingBox())!
  await page.mouse.move(from.x + 30, from.y + from.height / 2)
  await page.mouse.down()
  await page.mouse.move(from.x + 40, from.y + from.height / 2 + 10, { steps: 5 })
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 15 })
  await page.mouse.up()
}

test('sets up Codex from the ChatGPT / Codex tab and lists the tools', async () => {
  await withApp(async (_app, page, { codexHome }) => {
    const configPath = join(codexHome, 'config.toml')
    await fs.writeFile(
      configPath,
      '# mine\nmodel = "gpt-5"\n\n[mcp_servers.other]\ncommand = "x"\n'
    )

    await page.getByRole('link', { name: 'Settings', exact: true }).first().click()
    await page.getByText('AI agents', { exact: true }).first().click()
    await page.getByRole('switch', { name: 'Allow AI agents (MCP)' }).click()
    await expect(page.getByText('On · 0 connected')).toBeVisible({ timeout: 10000 })

    // One tab per family of apps; Claude is first and its setups are unchanged.
    await expect(page.getByRole('tab', { name: 'Claude' })).toHaveAttribute('aria-selected', 'true')
    await expect(page.getByText('Claude Desktop', { exact: true })).toBeVisible()
    await page.getByRole('tab', { name: 'ChatGPT / Codex' }).click()
    const openai = page.locator('[data-slot="mcp-openai"]')
    await expect(openai.getByText(configPath, { exact: true })).toBeVisible()
    await expect(openai.getByText('Not configured', { exact: true })).toBeVisible()
    await expect(openai.getByText('[mcp_servers.notely]').first()).toBeVisible()

    await openai.getByRole('button', { name: 'Configure automatically' }).click()
    await page
      .getByRole('alertdialog')
      .getByRole('button', { name: 'Configure automatically' })
      .click()
    await expect(page.getByText('Codex is set up')).toBeVisible()
    await expect(openai.getByText('Configured', { exact: true })).toBeVisible()
    const written = await fs.readFile(configPath, 'utf8')
    expect(
      written.startsWith('# mine\nmodel = "gpt-5"\n\n[mcp_servers.other]\ncommand = "x"\n')
    ).toBe(true)
    expect(written).toContain('[mcp_servers.notely]\ncommand = "node"')
    expect(written).toMatch(/NOTELY_MCP_TOKEN = "[A-Za-z0-9_-]{43}"/)
    const backups = (await fs.readdir(codexHome)).filter((name) =>
      name.startsWith('config.toml.notely-backup-')
    )
    expect(backups).toHaveLength(1)
    // The token stays out of the page.
    const token = /NOTELY_MCP_TOKEN = "([^"]+)"/.exec(written)![1]
    await expect(page.locator('[data-slot="mcp-settings"]')).not.toContainText(token)

    // The test runs the configured entry the way Codex would.
    await openai.getByRole('button', { name: 'Test connection' }).click()
    await expect(openai.getByText(/The connection works: Node v\d+/)).toBeVisible({
      timeout: 20000
    })

    // ChatGPT on the web is manual (Secure MCP Tunnel) and never shown as connected by guess.
    const web = page.locator('[data-slot="mcp-chatgpt-web"]')
    await expect(web.getByText('Manual · Secure MCP Tunnel')).toBeVisible()
    await expect(web.getByText(/Notely cannot see the tunnel itself/)).toBeVisible()
    await web.getByLabel('Tunnel ID').fill('not-a-tunnel')
    await expect(web.getByText(/Paste the tunnel ID/)).toBeVisible()

    // The tools, grouped in an accordion.
    const tools = page.locator('[data-slot="mcp-tools"]')
    await expect(tools.getByText(/Available tools \(\d+\)/)).toBeVisible()
    await expect(tools.getByText('create_task')).toHaveCount(0)
    await tools.getByRole('button', { name: /Tasks/ }).click()
    await expect(tools.getByText('create_task')).toBeVisible()
  })
})

test('renames with F2 and drags notes and folders into folders', async () => {
  await withApp(async (_app, page, { userData }) => {
    await page.evaluate(async (projectId) => {
      await window.notely.folders.create({ projectId, parentId: null, name: 'Alpha' })
      await window.notely.folders.create({ projectId, parentId: null, name: 'Beta' })
      await window.notely.notes.create({
        projectId,
        folderId: null,
        title: 'Loose',
        content: '# Loose\n'
      })
    }, GENERAL_PROJECT_ID)
    const notesDir = join(userData, 'projects', GENERAL_PROJECT_ID, 'notes')

    await page.getByRole('link', { name: 'Projects', exact: true }).first().click()
    await page.getByRole('link', { name: 'General', exact: true }).first().click()
    await page.getByRole('tab', { name: /Notes/ }).click()
    const note = (title: string) =>
      page.locator('[data-slot="note-row"]').filter({ hasText: title })
    const folder = (name: string) =>
      page.locator('[data-slot="folder-row"]').filter({ hasText: name })

    // F2 renames the note clicked last.
    await note('Loose').click()
    await page.keyboard.press('F2')
    await page.keyboard.press('Control+A')
    await page.keyboard.type('Renamed by F2')
    await page.keyboard.press('Enter')
    await expect.poll(() => fs.readdir(notesDir).catch(() => [])).toContain('Renamed by F2.md')

    // And the folder clicked last.
    await folder('Beta').click()
    await page.keyboard.press('F2')
    await page.keyboard.press('Control+A')
    await page.keyboard.type('Gamma')
    await page.keyboard.press('Enter')
    await expect.poll(() => fs.readdir(notesDir)).toContain('Gamma')

    // A note dropped on a folder moves into it.
    await drag(page, note('Renamed by F2'), folder('Alpha'))
    await expect
      .poll(() => fs.readdir(join(notesDir, 'Alpha')).catch(() => []))
      .toEqual(['Renamed by F2.md'])

    // A folder dropped on another folder moves inside it.
    await drag(page, folder('Gamma'), folder('Alpha'))
    await expect.poll(() => fs.readdir(join(notesDir, 'Alpha')).catch(() => [])).toContain('Gamma')
    expect(await fs.readdir(notesDir)).not.toContain('Gamma')

    // One button closes every folder, or opens them all (sub-folders too).
    const toggle = page.locator('[data-slot="note-tree-expand-toggle"]')
    if ((await toggle.getAttribute('aria-label')) === 'Collapse all folders') await toggle.click()
    await expect(toggle).toHaveAttribute('aria-label', 'Expand all folders')
    await expect(note('Renamed by F2')).toHaveCount(0)
    await expect(folder('Gamma')).toHaveCount(0)
    await page.evaluate(async (projectId) => {
      const tree = await window.notely.notes.tree({ projectId })
      const gamma = tree.folders.find((item) => item.name === 'Gamma')!
      await window.notely.notes.create({
        projectId,
        folderId: gamma.id,
        title: 'Deep note',
        content: 'x'
      })
    }, GENERAL_PROJECT_ID)
    await page.getByRole('tab', { name: /Tasks/ }).click()
    await page.getByRole('tab', { name: /Notes/ }).click()
    await toggle.click()
    await expect(toggle).toHaveAttribute('aria-label', 'Collapse all folders')
    await expect(note('Renamed by F2')).toBeVisible()
    await expect(folder('Gamma')).toBeVisible()
    await expect(note('Deep note')).toBeVisible()
    await toggle.click()
    await expect(note('Deep note')).toHaveCount(0)
    await expect(folder('Gamma')).toHaveCount(0)
  })
})

test('moves through media with the arrows on both sides and copies any text', async () => {
  await withApp(async (app, page) => {
    const root = await fs.mkdtemp(join(tmpdir(), 'notely-e2e-media-arrows-'))
    try {
      for (const name of ['one.png', 'two.png', 'three.png'])
        await fs.writeFile(join(root, name), PNG)
      await app.evaluate(
        ({ dialog }, picked) => {
          dialog.showOpenDialog = (async () => ({ canceled: false, filePaths: picked })) as never
        },
        [root]
      )
      // Page text can be selected (titles, labels…), not only fields.
      const heading = page.getByRole('heading', { name: 'Today' })
      expect(await heading.evaluate((element) => getComputedStyle(element).userSelect)).not.toBe(
        'none'
      )

      await page.getByRole('link', { name: 'Projects', exact: true }).first().click()
      await page.getByRole('link', { name: 'General', exact: true }).first().click()
      await page.getByRole('tab', { name: /Media/ }).click()
      await page.getByRole('button', { name: 'Link folder' }).first().click()
      const tiles = page.getByRole('button', { name: /^(one|two|three)\.png,/ })
      await expect(tiles).toHaveCount(3)
      // Tiles show a small thumbnail made by Windows, not the whole file.
      const thumbnail = tiles.first().locator('img')
      await expect(thumbnail).toHaveAttribute('src', /\?thumb=256&v=\d+$/)
      await expect
        .poll(() => thumbnail.evaluate((image: HTMLImageElement) => image.naturalWidth))
        .toBeGreaterThan(0)
      await tiles.first().click()
      const viewer = page.locator('[data-slot="media-viewer"]')
      await expect(viewer.getByText('1 of 3')).toBeVisible()
      await expect(viewer.locator('[data-slot="media-viewer-previous"]')).toHaveCount(0)
      await viewer.locator('[data-slot="media-viewer-next"]').click()
      await expect(viewer.getByText('2 of 3')).toBeVisible()
      // The images before and after the one shown are loaded ahead.
      const images = viewer.locator('[data-slot="media-viewer-image"]')
      await expect(images).toHaveCount(3)
      await expect(
        viewer.locator('[data-slot="media-viewer-image"][data-state="ready"]')
      ).toHaveCount(3)
      await expect(
        viewer.locator('[data-slot="media-viewer-image"][data-active="true"]')
      ).toHaveCount(1)
      await viewer.locator('[data-slot="media-viewer-previous"]').click()
      await expect(viewer.getByText('1 of 3')).toBeVisible()
      // Quick clicks in a row each count.
      const next = (await viewer.locator('[data-slot="media-viewer-next"]').boundingBox())!
      await page.mouse.click(next.x + next.width / 2, next.y + next.height / 2)
      await page.mouse.click(next.x + next.width / 2, next.y + next.height / 2)
      await expect(viewer.getByText('3 of 3')).toBeVisible()
      await expect(viewer.locator('[data-slot="media-viewer-next"]')).toHaveCount(0)

      // The file being viewed is renamed from the viewer (button or F2) and stays open.
      const before = (await viewer.getByRole('heading').first().textContent())!
      await viewer.getByRole('button', { name: 'Rename file (F2)' }).click()
      const rename = page.getByRole('dialog', { name: `Rename "${before}"` })
      await rename.getByLabel('Base name').fill('renamed in viewer')
      // Arrow keys move the caret in the field, not the viewer.
      await page.keyboard.press('ArrowLeft')
      await rename.getByRole('button', { name: 'Rename', exact: true }).click()
      await expect(viewer.getByRole('heading', { name: 'renamed in viewer.png' })).toBeVisible()
      await expect(viewer.getByText('3 of 3')).toBeVisible()
      expect(await fs.readdir(root)).toContain('renamed in viewer.png')
      expect(await fs.readdir(root)).not.toContain(before)
      await page.keyboard.press('F2')
      await expect(
        page.getByRole('dialog', { name: 'Rename "renamed in viewer.png"' })
      ).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(viewer.getByRole('heading', { name: 'renamed in viewer.png' })).toBeVisible()
    } finally {
      await fs.rm(root, { recursive: true, force: true })
    }
  })
})
