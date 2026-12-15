import { resolve } from 'node:path'
import { defineConfig, externalizeDepsPlugin } from 'electron-vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const sharedAlias = { '@shared': resolve('src/shared') }

export default defineConfig({
  main: {
    plugins: [externalizeDepsPlugin()],
    resolve: {
      alias: { ...sharedAlias, '@main': resolve('src/main') }
    }
  },
  preload: {
    // The preload runs sandboxed, so everything it needs (zod, shared contracts) is bundled.
    plugins: [externalizeDepsPlugin({ exclude: ['zod'] })],
    resolve: { alias: sharedAlias }
  },
  renderer: {
    resolve: {
      alias: { ...sharedAlias, '@': resolve('src/renderer/src') }
    },
    plugins: [
      react(),
      tailwindcss(),
      {
        // The dev server needs ws/http localhost for HMR; the packaged app must not allow them.
        name: 'notely-production-csp',
        apply: 'build',
        transformIndexHtml: (html: string) => {
          // notely-asset: stays: pdf.js reads linked PDFs with fetch.
          const dev = " connect-src 'self' notely-asset: ws://localhost:* http://localhost:*;"
          if (!html.includes(dev))
            throw new Error('index.html CSP changed: update notely-production-csp')
          return html.replace(dev, " connect-src 'self' notely-asset:;")
        }
      }
    ]
  }
})
