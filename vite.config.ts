import { readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { defineConfig, type Plugin, runnerImport } from 'vite'
import preact from '@preact/preset-vite'
import { checkBuild } from './tools/check-build.ts'
import { offlineFiles } from './tools/offline-files.ts'

const check = checkBuild()
let outDir = 'dist'
/** 3D models of parts that no lesson uses, and the blocks: a first visit does not wait for them */
async function laterFiles() {
  const load = async <T>(file: string) => (await runnerImport<T>(file, { configFile: false, root: import.meta.dirname, logLevel: 'error' })).module
  const { LESSONS } = await load<typeof import('./src/lessons/data/index.ts')>('./src/lessons/data/index.ts'), { lessonParts } = await load<typeof import('./src/lessons/parts.ts')>('./src/lessons/parts.ts')
  const early = lessonParts(LESSONS)
  const blocks = readdirSync(join(outDir, 'assets')).filter(f => /^BlocksView-[\w-]{8}\.(js|css)$/.test(f)).map(f => `assets/${f}`)
  return [...readdirSync(new URL('public/models/', import.meta.url)).filter(f => !early.has(f.replace('.glb', ''))).map(f => `models/${f}`), ...blocks]
}

/** On this computer the server of live classes runs inside Vite, with a stand-in for the database */
const classes: Plugin = { name: 'banao-classes', async configureServer(s) {
  const load = async <T>(file: string) => (await runnerImport<T>(file, { configFile: false, root: import.meta.dirname, logLevel: 'error' })).module
  let ready: Promise<(r: Request) => Promise<Response>> | null = null
  const start = async () => { const [{ serve }, { memory }] = await Promise.all([load<typeof import('./server/api.ts')>('./server/api.ts'), load<typeof import('./server/memory.ts')>('./server/memory.ts')]), db = memory(); return (r: Request) => serve(r, db) }
  s.middlewares.use('/api/banao', async (req, res) => {
    const parts: Buffer[] = []; for await (const p of req) parts.push(p as Buffer)
    const answer = await (await (ready ??= start()))(new Request(`http://${req.headers.host}/api/banao`, { method: req.method, headers: req.headers as Record<string, string>, ...(req.method === 'POST' && { body: Buffer.concat(parts) }) }))
    res.writeHead(answer.status, Object.fromEntries(answer.headers)).end(await answer.text())
  })
} }

export default defineConfig({
  base: './',
  // The owner's live preview (port 4793) can run beside another server for this project
  cacheDir: process.argv.includes('4793') ? 'node_modules/.vite-preview' : 'node_modules/.vite',
  plugins: [{ name: 'banao-out', configResolved(c) { outDir = resolve(c.root, c.build.outDir) } }, preact(), classes, offlineFiles(laterFiles), check.page],
  worker: { format: 'es', plugins: () => [check.worker] },
  server: { host: '127.0.0.1', watch: { ignored: ['**/mockup/**', '**/public/compiler/**', '**/public/esp/**'] } },
  build: { rolldownOptions: { input: ['index.html', 'certificate.html', 'phone.html'] }, target: 'es2022', chunkSizeWarningLimit: 900 },
})
