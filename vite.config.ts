/// <reference types="vitest/config" />
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  // Relative base so the build works from any sub-path (e.g. GitHub Pages).
  base: './',
  plugins: [
    react(),
    {
      name: 'rhythm-offline',
      apply: 'build',
      writeBundle({ dir }) {
        if (!dir) return
        const files = readdirSync(dir, { recursive: true, withFileTypes: true })
          .filter((entry) => entry.isFile() && entry.name !== 'sw.js')
          .map((entry) => relative(dir, join(entry.parentPath, entry.name)).split(sep).join('/'))
          .sort()
        const template = readFileSync('scripts/service-worker.js', 'utf8')
        const hash = createHash('sha256').update(template)
        for (const file of files) hash.update(file).update(readFileSync(join(dir, file)))
        const worker = template
          .replace('__VERSION__', hash.digest('hex').slice(0, 16))
          .replace('/* __FILES__ */ []', JSON.stringify(files))
        writeFileSync(join(dir, 'sw.js'), worker)
      },
    },
  ],
  server: {
    // Reachable from a phone on the same Wi-Fi.
    host: true,
  },
  test: {
    include: ['src/**/*.test.ts'],
  },
})
