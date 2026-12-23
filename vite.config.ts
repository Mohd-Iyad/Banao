import { readdirSync } from 'node:fs'
import { defineConfig, runnerImport } from 'vite'
import preact from '@preact/preset-vite'
import { checkBuild } from './tools/check-build.ts'
import { offlineFiles } from './tools/offline-files.ts'

const check = checkBuild()
/** 3D models of parts that no lesson uses: a first visit does not wait for them */
async function laterModels() {
  const load = async <T>(file: string) => (await runnerImport<T>(file, { configFile: false, root: import.meta.dirname, logLevel: 'error' })).module
  const { LESSONS } = await load<typeof import('./src/lessons/data/index.ts')>('./src/lessons/data/index.ts'), { lessonParts } = await load<typeof import('./src/lessons/parts.ts')>('./src/lessons/parts.ts')
  const early = lessonParts(LESSONS)
  return readdirSync(new URL('public/models/', import.meta.url)).filter(f => !early.has(f.replace('.glb', ''))).map(f => `models/${f}`)
}

export default defineConfig({
  base: './',
  // The owner's live preview (port 4793) can run beside another server for this project
  cacheDir: process.argv.includes('4793') ? 'node_modules/.vite-preview' : 'node_modules/.vite',
  plugins: [preact(), offlineFiles(laterModels), check.page],
  worker: { format: 'es', plugins: () => [check.worker] },
  server: { host: '127.0.0.1', watch: { ignored: ['**/mockup/**', '**/public/compiler/**'] } },
  build: { target: 'es2022', chunkSizeWarningLimit: 900 },
})
