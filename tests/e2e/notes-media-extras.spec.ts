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

const GENERAL_PROJECT_ID = '00000000-0000-4000-8000-000000000001'

/** A 1x1 PNG. */
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64'
)

/** Runs a test on its own fresh Notely, so the tests of this file do not depend on each other. */
async function withApp(run: (app: ElectronApplication, page: Page) => Promise<void>) {
  const userData = await fs.mkdtemp(join(tmpdir(), 'notely-e2e-notes-media-'))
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

/** What is copied is recorded: the real clipboard is shared with everything else running. */
async function recordClipboard(page: Page) {
  await page.evaluate(() => {
    const copied: string[] = []
    Object.assign(window, { copied })
    navigator.clipboard.writeText = async (text) => void copied.push(text)
  })
  return () => page.evaluate(() => (window as unknown as { copied: string[] }).copied)
}

test('copies a note as Markdown and sorts the notes of the sidebar', async () => {
  await withApp(async (_app, page) => {
    await page.evaluate(async (projectId) => {
      for (const [title, content] of [
        ['Bravo', '# Bravo\n\nSecond **note**.\n'],
        ['Alpha', '# Alpha\n\nFirst note.\n'],
        ['Charlie', '# Charlie\n\n- one\n- two\n']
      ])
        await window.notely.notes.create({ projectId, folderId: null, title, content })
    }, GENERAL_PROJECT_ID)
    const copied = await recordClipboard(page)

    await page.getByRole('link', { name: 'Projects', exact: true }).first().click()
    await page.getByRole('link', { name: 'General', exact: true }).first().click()
    await page.getByRole('tab', { name: /Notes/ }).click()
    const rows = page.locator('[data-slot="note-row"]')
    const order = () => rows.allInnerTexts().then((texts) => texts.map((text) => text.trim()))
    // Manual order is the creation order.
    await expect.poll(order).toEqual(['Bravo', 'Alpha', 'Charlie'])

    // From the editor header, the text as it is in the editor.
    await rows.filter({ hasText: 'Charlie' }).click()
    await page.getByRole('button', { name: 'Copy as Markdown' }).click()
    await expect.poll(copied).toHaveLength(1)
    expect((await copied())[0]).toContain('# Charlie')
    expect((await copied())[0]).toContain('two')
    // From the tree, the file as saved, without opening the note.
    await rows.filter({ hasText: 'Bravo' }).click({ button: 'right' })
    await page.getByRole('menuitem', { name: 'Copy as Markdown' }).click()
    await expect.poll(copied).toHaveLength(2)
    expect((await copied())[1]).toBe('# Bravo\n\nSecond **note**.\n')

    // Derived orders, remembered in the settings.
    const sortButton = page.getByRole('button', { name: 'Sort notes' })
    await sortButton.click()
    await page.getByRole('menuitemradio', { name: 'Title A–Z' }).click()
    await expect.poll(order).toEqual(['Alpha', 'Bravo', 'Charlie'])
    await sortButton.click()
    await page.getByRole('menuitemradio', { name: 'Title Z–A' }).click()
    await expect.poll(order).toEqual(['Charlie', 'Bravo', 'Alpha'])
    await expect
      .poll(() => page.evaluate(async () => (await window.notely.settings.get()).general.noteSort))
      .toBe('title-desc')

    // Back in the manual order, the menu moves a note, and so does dragging it.
    await sortButton.click()
    await page.getByRole('menuitemradio', { name: 'Manual order' }).click()
    await expect.poll(order).toEqual(['Bravo', 'Alpha', 'Charlie'])
    await rows.filter({ hasText: 'Bravo' }).click({ button: 'right' })
    await page.getByRole('menuitem', { name: 'Move down' }).click()
    await expect.poll(order).toEqual(['Alpha', 'Bravo', 'Charlie'])

    const from = await rows.filter({ hasText: 'Charlie' }).boundingBox()
    const to = await rows.filter({ hasText: 'Alpha' }).boundingBox()
    if (!from || !to) throw new Error('rows not visible')
    await page.mouse.move(from.x + 40, from.y + from.height / 2)
    await page.mouse.down()
    await page.mouse.move(from.x + 40, to.y + 2, { steps: 12 })
    await page.mouse.move(from.x + 40, to.y + 1, { steps: 2 })
    await page.mouse.up()
    await expect.poll(order).toEqual(['Charlie', 'Alpha', 'Bravo'])

    // The order is saved: it survives reloading the tree.
    await page.getByRole('link', { name: 'Daily Tasks', exact: true }).first().click()
    await page.goBack()
    await expect.poll(order).toEqual(['Charlie', 'Alpha', 'Bravo'])
  })
})

test('copies the path of a media file from the viewer and scrolls back to the top', async () => {
  await withApp(async (app, page) => {
    const root = await fs.mkdtemp(join(tmpdir(), 'notely-e2e-media-top-'))
    try {
      for (let index = 0; index < 60; index += 1)
        await fs.writeFile(join(root, `image-${String(index).padStart(2, '0')}.png`), PNG)
      await app.evaluate(
        ({ dialog }, picked) => {
          dialog.showOpenDialog = (async () => ({ canceled: false, filePaths: picked })) as never
        },
        [root]
      )
      const copied = await recordClipboard(page)
      await page.getByRole('link', { name: 'Projects', exact: true }).first().click()
      await page.getByRole('link', { name: 'General', exact: true }).first().click()
      await page.getByRole('tab', { name: /Media/ }).click()
      await page.getByRole('button', { name: 'Link folder' }).first().click()
      const first = page.getByRole('button', { name: /^image-00\.png,/ })
      await expect(first).toBeVisible()
      const toTop = page.getByRole('button', { name: 'Back to top' })
      await expect(toTop).toHaveCount(0)

      // Opening a file shows its path button next to "Show in folder".
      await first.click()
      const viewer = page.getByRole('dialog', { name: 'image-00.png' })
      await expect(viewer).toBeVisible()
      await viewer.getByRole('button', { name: 'Copy path' }).click()
      await expect.poll(copied).toEqual([join(root, 'image-00.png')])
      await page.keyboard.press('Escape')
      await expect(viewer).toHaveCount(0)

      // The back-to-top button shows once the list has scrolled down.
      await first.hover()
      await page.mouse.wheel(0, 2000)
      await expect(toTop).toBeVisible()
      await toTop.click()
      await expect(toTop).toHaveCount(0)
      // The tab's own scroll area is back at the top (newest files first, so no tile to check).
      await expect
        .poll(() =>
          first.evaluate((element) => {
            let node = element.parentElement
            while (node && getComputedStyle(node).overflowY !== 'auto') node = node.parentElement
            return node?.scrollTop ?? -1
          })
        )
        .toBe(0)
    } finally {
      await fs.rm(root, { recursive: true, force: true })
    }
  })
})
