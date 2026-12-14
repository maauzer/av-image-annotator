import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { cpSync } from 'node:fs'

export default defineConfig({
  base: './',
  plugins: [
    react(),
    {
      name: 'local-pdf-assets',
      apply: 'build',
      writeBundle() {
        for (const dir of ['wasm', 'standard_fonts', 'cmaps', 'iccs']) {
          cpSync('node_modules/pdfjs-dist/' + dir, 'dist/pdf/' + dir, { recursive: true })
        }
      },
    },
  ],
  build: { target: 'es2022', chunkSizeWarningLimit: 700 },
})
