import { defineConfig } from 'vite'
import preact from '@preact/preset-vite'
import { offlineFiles } from './tools/offline-files.ts'

export default defineConfig({
  base: './',
  // The owner's live preview (port 4793) can run beside another server for this project
  cacheDir: process.argv.includes('4793') ? 'node_modules/.vite-preview' : 'node_modules/.vite',
  plugins: [preact(), offlineFiles()],
  worker: { format: 'es' },
  server: { host: '127.0.0.1', watch: { ignored: ['**/mockup/**', '**/public/compiler/**'] } },
  build: { target: 'es2022', chunkSizeWarningLimit: 900 },
})
