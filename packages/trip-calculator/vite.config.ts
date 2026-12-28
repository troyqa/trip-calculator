import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import type { Plugin } from 'vite'
import { defineConfig } from 'vitest/config'

/** Складає sw.js зі списком файлів збірки, щоб додаток відкривався без інтернету. */
function serviceWorker(): Plugin {
  return {
    name: 'trip-service-worker',
    apply: 'build',
    generateBundle(_, bundle) {
      const files = Object.keys(bundle).filter(
        (f) => !f.endsWith('.map') && !/(greek|vietnamese|cyrillic-ext).*\.woff2$/.test(f) && !/\.woff$/.test(f),
      )
      const shell = ['./', './manifest.webmanifest', './icon.svg', './icon-192.png', ...files.filter((f) => f !== 'index.html').map((f) => `./${f}`)]
      const template = readFileSync(new URL('./src/sw.template.js', import.meta.url), 'utf8')
      const version = createHash('sha256').update(shell.join() + template).digest('hex').slice(0, 12)
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: template.replace('__VERSION__', version).replace('__SHELL__', JSON.stringify(shell)),
      })
    },
  }
}

export default defineConfig({
  // Відносні адреси працюють і в корені, і в /trip-calculator/ на GitHub Pages.
  base: './',
  plugins: [react(), serviceWorker()],
  test: { include: ['tests/unit/**/*.test.ts'] },
})
