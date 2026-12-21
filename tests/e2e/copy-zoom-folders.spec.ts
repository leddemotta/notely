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

/** A 1x1 PNG. */
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64'
)

/** Runs a test on its own fresh Notely, so the tests of this file do not depend on each other. */
async function withApp(run: (app: ElectronApplication, page: Page) => Promise<void>) {
  const userData = await fs.mkdtemp(join(tmpdir(), 'notely-e2e-extras-'))
  const app = await electron.launch({
    args: [resolve('out/main/index.js')],
    env: { ...process.env, NOTELY_USER_DATA: userData, NODE_ENV: 'test' }
  })
  try {
    const page = await app.firstWindow()
    await page.getByRole('heading', { name: 'Today' }).waitFor()
    await page.getByRole('dialog', { name: 'Welcome to Notely' }).waitFor()
    await page.keyboard.press('Escape')
    await run(app, page)
  } finally {
    await app.close()
    await fs.rm(userData, { recursive: true, force: true })
  }
}

test('copies a task title from its card and selects it in the task view', async () => {
  await withApp(async (_app, page) => {
    // What is copied is recorded: the real clipboard is shared with everything else running.
    await page.evaluate(() => {
      const copied: string[] = []
      Object.assign(window, { copied })
      navigator.clipboard.writeText = async (text) => void copied.push(text)
    })
    const copied = () => page.evaluate(() => (window as unknown as { copied: string[] }).copied)

    const input = page.getByPlaceholder(/Add a task/)
    await input.fill('Copy this title')
    await input.press('Enter')
    const card = page.locator('[data-slot="task-card"]').filter({ hasText: 'Copy this title' })
    await card.hover()
    await card.getByRole('button', { name: 'Copy title' }).click()
    await expect.poll(copied).toEqual(['Copy this title'])
    // The button does not open the task.
    await expect(page.getByRole('dialog')).toHaveCount(0)

    await card.getByRole('button', { name: 'Task actions' }).click()
    await page.getByRole('menuitem', { name: 'Copy title' }).click()
    await expect.poll(copied).toHaveLength(2)

    // In the task view the mouse selects the title, and the project chip without following it.
    const selectByDragging = async (target: ReturnType<Page['locator']>) => {
      const box = await target.boundingBox()
      if (!box) throw new Error('nothing to select')
      const y = box.y + box.height / 2
      await page.mouse.move(box.x + 1, y)
      await page.mouse.down()
      await page.mouse.move(box.x + box.width - 1, y, { steps: 8 })
      await page.mouse.up()
      return page.evaluate(() => window.getSelection()?.toString().trim() ?? '')
    }
    await card.getByText('Copy this title').click()
    const dialog = page.getByRole('dialog', { name: 'Copy this title' })
    await expect(dialog).toBeVisible()
    // The dialog zooms in while it opens.
    await page.waitForTimeout(300)
    const heading = dialog.getByRole('heading', { name: 'Copy this title' })
    expect(await selectByDragging(heading)).toContain('Copy this title')
    const chip = dialog.locator('[data-slot="task-view-meta"] a span').last()
    expect(await selectByDragging(chip)).toMatch(/^G?enera?l?$/)
    await expect(dialog).toBeVisible()
    await expect(page).not.toHaveURL(/projects/)
  })
})

test('zooms the note editor with buttons, keys and the wheel, and remembers it', async () => {
  await withApp(async (app, page) => {
    await page.getByRole('link', { name: 'Projects', exact: true }).first().click()
    await page.getByRole('link', { name: 'General', exact: true }).first().click()
    await page.getByRole('tab', { name: /Notes/ }).click()
    await page
      .getByRole('button', { name: /New note/ })
      .first()
      .click()
    const prose = page.locator('.milkdown .ProseMirror')
    await prose.click()
    await page.keyboard.type('Some text')
    const paragraph = prose.locator('p').first()
    await expect(paragraph).toHaveCSS('font-size', '16px')

    const zoom = page.getByRole('group', { name: 'Editor zoom' })
    await zoom.getByRole('button', { name: 'Zoom in' }).click()
    await expect(paragraph).toHaveCSS('font-size', '17.6px')
    await page.keyboard.press('Control+=')
    await expect(zoom).toContainText('120%')
    await page.keyboard.press('Control+Shift++')
    await expect(zoom).toContainText('130%')
    await page.keyboard.press('Control+-')
    await expect(zoom).toContainText('120%')
    await paragraph.hover()
    await page.keyboard.down('Control')
    await page.mouse.wheel(0, 100)
    await page.keyboard.up('Control')
    await expect(zoom).toContainText('110%')
    // Without Ctrl the wheel only scrolls.
    await page.mouse.wheel(0, 100)
    await expect(zoom).toContainText('110%')
    // Only the editor: the window itself keeps its size.
    expect(
      await app.evaluate(({ BrowserWindow }) =>
        BrowserWindow.getAllWindows().map((window) => window.webContents.getZoomFactor())
      )
    ).toEqual([1])

    // The Markdown source uses the same zoom, and so does the editor when it is opened again.
    await page.getByRole('button', { name: 'Markdown', exact: true }).click()
    await expect(page.locator('.notely-source .cm-editor')).toHaveCSS('font-size', '17.6px')
    await page.getByRole('link', { name: 'Daily Tasks', exact: true }).first().click()
    await page.goBack()
    await expect(zoom).toContainText('110%')
    await expect
      .poll(() => page.evaluate(async () => (await window.notely.settings.get()).editor.zoom))
      .toBe(110)
    await page.keyboard.press('Control+0')
    await expect(zoom).toContainText('100%')
  })
})

test('browses the media of one linked folder and its sub-folders', async () => {
  await withApp(async (app, page) => {
    const root = await fs.mkdtemp(join(tmpdir(), 'notely-e2e-folders-'))
    try {
      for (const path of ['Photos/a.png', 'Photos/Trip/b.png', 'Photos/Trip/Day 1/c.png']) {
        await fs.mkdir(join(root, path, '..'), { recursive: true })
        await fs.writeFile(join(root, path), PNG)
      }
      await fs.mkdir(join(root, 'Logos'))
      await fs.writeFile(join(root, 'Logos', 'd.png'), PNG)
      await app.evaluate(
        ({ dialog }, picked) => {
          dialog.showOpenDialog = (async () => ({ canceled: false, filePaths: picked })) as never
        },
        [join(root, 'Photos'), join(root, 'Logos')]
      )
      await page.getByRole('link', { name: 'Projects', exact: true }).first().click()
      await page.getByRole('link', { name: 'General', exact: true }).first().click()
      await page.getByRole('tab', { name: /Media/ }).click()
      await page.getByRole('button', { name: 'Link folder' }).first().click()

      const tiles = page.getByRole('button', { name: /^[a-d]\.png,/ })
      const all = page.getByRole('button', { name: /^All folders/, pressed: true })
      // Everything is shown until a folder is picked.
      await expect(tiles).toHaveCount(4)
      await expect(all).toBeVisible()

      await page.getByRole('button', { name: 'Show only Photos' }).click()
      await expect(tiles).toHaveCount(3)
      const subfolders = page.getByRole('group', { name: 'Sub-folders' })
      await subfolders.getByRole('button', { name: /^Trip/ }).click()
      await expect(tiles).toHaveCount(2)
      await subfolders.getByRole('button', { name: /^Day 1/ }).click()
      await expect(tiles).toHaveCount(1)
      await expect(subfolders).toHaveCount(0)

      // The path goes back one level or all the way.
      const path = page.getByRole('navigation', { name: 'Current folder' })
      await path.getByRole('button', { name: 'Trip' }).click()
      await expect(tiles).toHaveCount(2)
      await path.getByRole('button', { name: 'All folders' }).click()
      await expect(tiles).toHaveCount(4)
      await expect(all).toBeVisible()
    } finally {
      await fs.rm(root, { recursive: true, force: true })
    }
  })
})
