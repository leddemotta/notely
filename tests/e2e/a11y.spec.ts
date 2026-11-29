import AxeBuilder from '@axe-core/playwright'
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
 * Automated accessibility audit (axe-core, WCAG 2.1 A/AA) of every main screen in light and dark
 * themes. Serious and critical violations fail the test.
 */

let userData: string
let app: ElectronApplication
let page: Page

test.beforeAll(async () => {
  userData = await fs.mkdtemp(join(tmpdir(), 'notely-a11y-'))
  app = await electron.launch({
    args: [resolve('out/main/index.js')],
    env: { ...process.env, NOTELY_USER_DATA: userData, NODE_ENV: 'test' }
  })
  page = await app.firstWindow()
  await page.getByRole('heading', { name: 'Today' }).waitFor()
})

test.afterAll(async () => {
  await app?.close()
  await fs.rm(userData, { recursive: true, force: true })
})

async function audit(name: string): Promise<string[]> {
  await page.waitForTimeout(300)
  // Legacy mode runs axe in the page itself (Electron cannot open the extra page axe uses).
  const result = await new AxeBuilder({ page })
    .setLegacyMode(true)
    // Toasts fade in/out; mid-animation opacity produces false contrast failures.
    .exclude('[data-sonner-toaster]')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze()
  return result.violations
    .filter((violation) => violation.impact === 'serious' || violation.impact === 'critical')
    .map(
      (violation) =>
        `[${name}] ${violation.id} (${violation.impact}): ${violation.help} — ${violation.nodes
          .slice(0, 3)
          .map((node) => node.target.join(' '))
          .join(' | ')}`
    )
}

test('main screens have no serious accessibility violations', async () => {
  test.setTimeout(120_000)
  // Some content so lists are rendered.
  await page.getByPlaceholder(/Add a task/).fill('Accessibility check')
  await page.keyboard.press('Enter')
  await page.getByRole('link', { name: 'Projects', exact: true }).first().click()
  await page.getByRole('button', { name: 'New project' }).first().click()
  await page.getByLabel('Name').fill('A11y Project')
  await page.getByRole('button', { name: 'Create project' }).click()
  await page.getByRole('heading', { name: 'A11y Project', level: 1 }).waitFor()

  const screens: Array<[string, () => Promise<void>]> = [
    ['tasks', () => page.getByRole('link', { name: 'Daily Tasks', exact: true }).first().click()],
    ['projects', () => page.getByRole('link', { name: 'Projects', exact: true }).first().click()],
    [
      'project-overview',
      async () => {
        await page.getByRole('link', { name: 'Projects', exact: true }).first().click()
        await page.getByText('A11y Project').first().click()
      }
    ],
    ['project-notes', () => page.getByRole('tab', { name: /Notes/ }).click()],
    ['bookmarks', () => page.getByRole('link', { name: 'Bookmarks', exact: true }).first().click()],
    [
      'vault-setup',
      () => page.getByRole('link', { name: 'API Keys', exact: true }).first().click()
    ],
    ['settings', () => page.getByRole('link', { name: 'Settings', exact: true }).first().click()],
    ['settings-security', () => page.getByText('Security', { exact: true }).first().click()],
    ['settings-backup', () => page.getByText('Backup', { exact: true }).first().click()],
    [
      'settings-shortcuts',
      () => page.getByText('Keyboard Shortcuts', { exact: true }).first().click()
    ],
    [
      'command-palette',
      async () => {
        await page.keyboard.press('Control+K')
        await page.getByPlaceholder('Type a command or search…').waitFor()
      }
    ]
  ]

  const violations: string[] = []
  for (const theme of ['light', 'dark'] as const) {
    await page.evaluate(
      (mode) =>
        (
          window as unknown as {
            notely: { settings: { update: (patch: unknown) => Promise<unknown> } }
          }
        ).notely.settings.update({ appearance: { theme: mode } }),
      theme
    )
    for (const [name, open] of screens) {
      await open()
      violations.push(...(await audit(`${theme}/${name}`)))
      if (name === 'command-palette') await page.keyboard.press('Escape')
    }
  }
  if (violations.length > 0) console.log(violations.join('\n'))
  expect(violations).toEqual([])
})
