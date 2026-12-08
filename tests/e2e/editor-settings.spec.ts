import { _electron as electron, expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

/** Settings › Editor must change the open note right away (typography and spellcheck). */
test('applies the editor settings to the note editor', async () => {
  test.setTimeout(120_000)
  const userData = await fs.mkdtemp(join(tmpdir(), 'notely-editor-settings-'))
  const app = await electron.launch({
    args: [resolve('out/main/index.js')],
    env: { ...process.env, NOTELY_USER_DATA: userData, NODE_ENV: 'test' }
  })
  try {
    const page = await app.firstWindow()
    await page.getByRole('heading', { name: 'Today' }).waitFor()
    // A fresh profile opens the first-run tour.
    await page.getByRole('dialog', { name: 'Welcome to Notely' }).waitFor()
    await page.keyboard.press('Escape')

    await page.getByRole('link', { name: 'Projects', exact: true }).first().click()
    await page.getByRole('button', { name: 'New project' }).first().click()
    await page.getByLabel('Name').fill('Editor settings')
    await page.getByRole('button', { name: 'Create project' }).click()
    await page.getByRole('tab', { name: /Notes/ }).click()
    await page
      .getByRole('button', { name: /New note/ })
      .first()
      .click()
    const prose = page.locator('.milkdown .ProseMirror')
    await prose.click()
    await page.keyboard.type('Some text')
    const paragraph = prose.locator('p').first()
    await expect(paragraph).toHaveCSS('line-height', '25.6px')

    await page.getByRole('link', { name: 'Settings', exact: true }).first().click()
    await page.getByText('Editor', { exact: true }).first().click()
    // Typing goes through values that are out of range ("1" before "18") without losing them.
    const size = page.getByLabel('Font size', { exact: true }).last()
    await size.click()
    await size.press('Control+a')
    await size.pressSequentially('18', { delay: 30 })
    const lineHeight = page.getByLabel('Line height', { exact: true }).last()
    await lineHeight.click()
    await lineHeight.press('Control+a')
    await lineHeight.pressSequentially('2.2', { delay: 30 })
    await lineHeight.press('Enter')
    await page.getByRole('combobox', { name: 'Font family' }).click()
    await page.getByRole('option', { name: 'Cascadia Code' }).click()
    await page.getByRole('switch', { name: 'Spellcheck' }).click()

    await page.goBack()
    await page.goBack()
    await expect(paragraph).toHaveCSS('font-size', '18px')
    await expect(paragraph).toHaveCSS('line-height', '39.6px')
    await expect(paragraph).toHaveCSS('font-family', /Cascadia Code/)
    await expect(page.locator('[spellcheck="false"]').filter({ has: prose })).toHaveCount(1)
  } finally {
    await app.close()
    await fs.rm(userData, { recursive: true, force: true })
  }
})
