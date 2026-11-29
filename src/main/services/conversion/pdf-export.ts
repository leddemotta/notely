import { promises as fs } from 'node:fs'
import { BrowserWindow } from 'electron'

const PRINT_STYLES = `
  :root { color-scheme: light; }
  body { font-family: 'Segoe UI', Inter, Arial, sans-serif; font-size: 11pt; line-height: 1.55; color: #111; max-width: 100%; margin: 0; }
  h1, h2, h3, h4, h5, h6 { line-height: 1.25; margin: 1.4em 0 0.5em; }
  h1 { font-size: 2em; } h2 { font-size: 1.5em; } h3 { font-size: 1.25em; }
  p { margin: 0 0 0.9em; }
  pre { background: #f4f4f5; padding: 0.75em; border-radius: 6px; overflow-wrap: anywhere; white-space: pre-wrap; font-size: 0.9em; }
  code { font-family: Consolas, 'Cascadia Code', monospace; font-size: 0.92em; }
  blockquote { border-left: 3px solid #cbd5e1; margin: 0 0 1em; padding: 0.1em 1em; color: #475569; }
  table { border-collapse: collapse; margin: 1em 0; width: 100%; }
  th, td { border: 1px solid #cbd5e1; padding: 0.4em 0.6em; vertical-align: top; }
  th { background: #f1f5f9; }
  img { max-width: 100%; height: auto; }
  hr { border: 0; border-top: 1px solid #cbd5e1; margin: 1.5em 0; }
  a { color: #0369a1; }
  .task-list-item { list-style: none; }
`

/**
 * Renders standalone HTML in a hidden window and prints it to PDF using Chromium.
 * This avoids requiring a LaTeX or wkhtmltopdf installation for Pandoc's PDF output.
 */
export async function htmlToPdf(html: string, outputPath: string): Promise<void> {
  const document = html.includes('</head>')
    ? html.replace('</head>', `<style>${PRINT_STYLES}</style></head>`)
    : `<!doctype html><html><head><meta charset="utf-8"><style>${PRINT_STYLES}</style></head><body>${html}</body></html>`

  const window = new BrowserWindow({
    show: false,
    width: 900,
    height: 1200,
    webPreferences: {
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      javascript: false,
      images: true
    }
  })
  try {
    // Prevent any navigation or resource loading beyond the generated document itself.
    window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
    window.webContents.on('will-navigate', (event) => event.preventDefault())
    await window.loadURL(
      `data:text/html;charset=utf-8;base64,${Buffer.from(document, 'utf8').toString('base64')}`
    )
    const pdf = await window.webContents.printToPDF({
      printBackground: true,
      pageSize: 'A4',
      margins: { top: 0.6, bottom: 0.6, left: 0.6, right: 0.6 },
      preferCSSPageSize: false
    })
    await fs.writeFile(outputPath, pdf)
  } finally {
    window.destroy()
  }
}
