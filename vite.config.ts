import { defineConfig } from 'vite'
import preact from '@preact/preset-vite'

export default defineConfig({
  base: './',
  plugins: [preact()],
  worker: { format: 'es' },
  server: { host: '127.0.0.1', watch: { ignored: ['**/mockup/**', '**/public/compiler/**'] } },
  build: { target: 'es2022', chunkSizeWarningLimit: 900 },
})
