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

test('the first-run tour has no serious accessibility violations', async () => {
  const tour = page.getByRole('dialog', { name: 'Welcome to Notely' })
  await expect(tour).toBeVisible()
  expect(await audit('tour-welcome')).toEqual([])
  await tour.getByRole('button', { name: 'Show me around' }).click()
  await expect(page.locator('[data-slot="app-tour"] [data-step="nav"]')).toBeVisible()
  expect(await audit('tour-step')).toEqual([])
  await page.keyboard.press('Escape')
  await expect(page.locator('[data-slot="app-tour"]')).toBeHidden()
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
      'project-notes',
      async () => {
        await page.getByRole('link', { name: 'Projects', exact: true }).first().click()
        await page.getByText('A11y Project').first().click()
      }
    ],
    ['project-media', () => page.getByRole('tab', { name: /Media/ }).click()],
    ['project-credentials', () => page.getByRole('tab', { name: /Credentials/ }).click()],
    ['bookmarks', () => page.getByRole('link', { name: 'Bookmarks', exact: true }).first().click()],
    [
      'vault-setup',
      async () => {
        await page.getByRole('link', { name: 'Passwords', exact: true }).first().click()
        await page.getByRole('tab', { name: 'API Keys' }).click()
      }
    ],
    ['settings', () => page.getByRole('link', { name: 'Settings', exact: true }).first().click()],
    ['settings-security', () => page.getByText('Security', { exact: true }).first().click()],
    ['settings-backup', () => page.getByText('Backup', { exact: true }).first().click()],
    [
      'settings-shortcuts',
      () => page.getByText('Keyboard Shortcuts', { exact: true }).first().click()
    ],
    ['settings-ai-agents', () => page.getByText('AI agents', { exact: true }).first().click()],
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

/** A note using every editor element, so their styles are audited in both themes. */
const RICH_NOTE = `# Heading 1

## Heading 2

Text with **bold**, *italic*, <u>underline</u>, ~~strike~~, <mark>highlight</mark>, x<sup>2</sup>, H<sub>2</sub>O, \`inline code\` and a [link](https://example.com).

Colors: <span style="color:#dc2626">red</span> <span style="color:#ea580c">orange</span> <span style="color:#ca8a04">yellow</span> <span style="color:#16a34a">green</span> <span style="color:#0284c7">blue</span> <span style="color:#7c3aed">violet</span> <span style="color:#db2777">pink</span> <span style="color:#64748b">slate</span>

Backgrounds: <span style="background-color:#fee2e2">red</span> <span style="background-color:#ffedd5">orange</span> <span style="background-color:#fef9c3">yellow</span> <span style="background-color:#dcfce7">green</span> <span style="background-color:#e0f2fe">blue</span> <span style="background-color:#ede9fe">violet</span> <span style="background-color:#fce7f3">pink</span> <span style="background-color:#e2e8f0">slate</span>

- Bullet
  - Nested

1. First
2. Second

- [ ] Open task
- [x] Done task

> Quote

\`\`\`ts
const answer: number = 42 // comment
\`\`\`

| Name | Value |
| ---- | ----- |
| A    | 1     |

---

End.
`

test('a note with every editor element has no serious accessibility violations', async () => {
  test.setTimeout(60_000)
  const url = await page.evaluate(async (content) => {
    const api = (
      window as unknown as {
        notely: {
          projects: { create: (input: unknown) => Promise<{ id: string }> }
          notes: { create: (input: unknown) => Promise<{ id: string }> }
        }
      }
    ).notely
    const project = await api.projects.create({ name: 'Rich note' })
    const note = await api.notes.create({ projectId: project.id, title: 'Rich', content })
    return `/projects/${project.id}/notes?note=${note.id}`
  }, RICH_NOTE)
  // Reload so the stores pick up the project created through the API.
  await page.evaluate((target) => (window.location.hash = `#${target}`), url)
  await page.reload()
  const editor = page.locator('.milkdown .ProseMirror.editor')
  await editor.getByText('End.').waitFor()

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
    // Select a word so the floating formatting toolbar is audited too.
    await editor.getByText('End.').dblclick()
    await page.locator('.milkdown-toolbar').waitFor()
    violations.push(...(await audit(`${theme}/rich-note`)))
    await page.screenshot({ path: `test-results/rich-note-${theme}.png`, fullPage: true })
  }
  if (violations.length > 0) console.log(violations.join('\n'))
  expect(violations).toEqual([])
})
