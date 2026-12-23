import { mkdirSync, copyFileSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { extname, join, resolve } from 'node:path'
import preact from '@preact/preset-vite'
import type { Browser, BrowserContext, Page } from 'playwright-core'
import { build } from 'vite'
import { afterAll, afterEach, beforeAll, beforeEach, expect, it } from 'vitest'
import { offlineFiles } from '../../tools/offline-files'
import { edge, HERE, ready, SCRATCH, TOP, work } from './browser'

const TYPES: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm', '.json': 'application/json' }
/** A plain web server whose site can be replaced, broken or switched off */
class Site {
  root = ''; broken = ''; portal = false; slow = 0; asked: string[] = []; port = 0; server!: Server
  async on() {
    this.server = createServer(async (q, r) => {
      const path = decodeURIComponent(new URL(q.url!, 'http://x').pathname).slice(1) || 'index.html'; this.asked.push(path)
      if (this.slow) await new Promise(done => setTimeout(done, this.slow))
      if (this.portal) return r.writeHead(200, { 'content-type': 'text/html' }).end('<html><head></head>Please sign in to the campus Wi-Fi</html>')
      if (this.broken && path.includes(this.broken)) return r.writeHead(500).end()
      try { const b = readFileSync(join(this.root, path)); r.writeHead(200, { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream', 'cache-control': 'no-cache' }).end(b) } catch { r.writeHead(404).end() }
    })
    await new Promise<void>(done => this.server.listen(this.port, '127.0.0.1', done)); this.port = (this.server.address() as AddressInfo).port
  }
  off() { this.server.closeAllConnections(); return new Promise(done => this.server.close(done)) }
  get url() { return `http://127.0.0.1:${this.port}/` }
}
const make = (name: string, publicDir: string, v = name) => build({
  configFile: false, root: resolve(HERE, 'page'), base: './', publicDir, logLevel: 'error', plugins: [preact(), offlineFiles()], worker: { format: 'es' },
  define: { 'import.meta.env.VITE_V': JSON.stringify(v) }, build: { outDir: resolve(SCRATCH, name), emptyOutDir: true, target: 'es2022' },
}).then(() => resolve(SCRATCH, name))
const small = (v: string) => { const d = resolve(SCRATCH, `public-${v}`); mkdirSync(join(d, 'compiler'), { recursive: true }); copyFileSync(resolve(TOP, 'public/sw.js'), join(d, 'sw.js')); writeFileSync(join(d, 'plain.txt'), v); writeFileSync(join(d, 'compiler/tool.txt'), 'same'); return d }

let browser: Browser, full: string, a: string, b: string, site: Site, context: BrowserContext, page: Page
beforeAll(async () => { process.env.NODE_ENV = 'production'; [browser, full, a, b] = await Promise.all([edge(), make('full', resolve(TOP, 'public')), make('A', small('A')), make('B', small('B'))]) }, 120000)
afterAll(() => browser?.close())
beforeEach(async () => { site = new Site(); site.root = a; await site.on(); context = await browser.newContext(); page = await context.newPage() })
afterEach(async () => { await context.close(); await site.off().catch(() => {}) })

const askReady = async (p: Page, button = 'Prepare this computer') => { await p.getByRole('button', { name: button }).click(); return p.locator('.save-good, .save-dialog .save-bad') }
const openPrepare = async (p: Page) => { await p.getByRole('button', { name: 'File', exact: true }).click(); await p.getByRole('menuitem', { name: /Prepare/ }).click() }
const plain = (p: Page) => p.evaluate(() => fetch('./plain.txt').then(r => r.text()))
const version = (p: Page) => p.evaluate(() => (window as any).V)
/** Until the files of the first visit are stored */
const until = (p: Page, f: () => Promise<boolean>) => expect.poll(() => p.evaluate(f), { timeout: 20000 }).toBe(true)
const settled = (p: Page) => until(p, async () => !!navigator.serviceWorker.controller && (await (await caches.open('banao-files')).keys()).some(k => k.url.includes('compiler/tool')))

it('with the network cut: the page opens, works, and every compiler file loads', async () => {
  site.root = full; await ready(page, site.url); await openPrepare(page)
  const said = await askReady(page); await said.waitFor({ timeout: 60000 }); expect(await said.textContent()).toContain('This computer is ready to work without internet')
  await page.close(); await site.off()
  const later = await context.newPage(), start = Date.now(); await ready(later, site.url); console.log(`offline start: ${Date.now() - start} ms`)
  await expect(later.evaluate(() => fetch('./not-there.txt'))).rejects.toThrow() // the network really is off
  const files = JSON.parse(/const FILES = (\[.*\])/.exec(readFileSync(join(full, 'sw.js'), 'utf8'))![1]) as [string, number][]
  const tools = files.filter(f => f[0].startsWith('compiler/')); expect(tools.length).toBeGreaterThan(10)
  for (const [path, size] of files) expect(await later.evaluate(p => fetch(p).then(async r => r.ok ? (await r.arrayBuffer()).byteLength : -1), path), path).toBe(size)
  expect(await later.evaluate(() => WebAssembly.compileStreaming(fetch('./compiler/v1/cc1plus.wasm')).then(m => WebAssembly.Module.exports(m).length > 0))).toBe(true)
  await work(later, 'Made without internet'); await later.waitForFunction(() => (window as any).T.saved.value === 'saved')
  console.log(`${files.length} files, ${(files.reduce((n, f) => n + f[1], 0) / 1e6).toFixed(1)} MB; compiler ${tools.length} files, ${(tools.reduce((n, f) => n + f[1], 0) / 1e6).toFixed(1)} MB; largest ${statSync(join(full, 'compiler/v1/cc1plus.wasm')).size}`)
}, 90000)

it('says exactly what is missing, and Try again finishes the job', async () => {
  site.broken = 'compiler/tool'; await ready(page, site.url); await openPrepare(page)
  const said = await askReady(page); await said.waitFor(); const text = await said.textContent()
  expect(text).toContain('not ready yet'); expect(text).toContain('The compiler, which turns code into a program: 1 file is missing. The server answered with error 500.'); expect(text).toContain('compiler/tool.txt')
  site.broken = ''; const again = await askReady(page, 'Try again'); await page.locator('.save-good').waitFor(); expect(await again.textContent()).toContain('is ready to work')
})
it('notices a stored file that was damaged, and gets it again', async () => {
  await ready(page, site.url); await settled(page)
  await page.evaluate(async () => { const c = await caches.open('banao-files'); for (const k of await c.keys()) if (k.url.includes('plain')) await c.put(k, new Response('rubbish')) })
  await openPrepare(page); expect(await (await askReady(page)).textContent()).toMatch(/not ready yet.*1 file is missing/)
  await askReady(page, 'Try again'); await page.locator('.save-good').waitFor(); expect(await plain(page)).toBe('A')
})

it('a new version is used at the next opening, all of it', async () => {
  await ready(page, site.url); await settled(page); await page.close()
  site.root = b; const next = await context.newPage(); await ready(next, site.url)
  expect([await version(next), await plain(next)]).toEqual(['B', 'B'])
  // The new worker takes over and the old build's files are cleared away
  await until(next, async () => { const g = (await navigator.serviceWorker.getRegistration())!, k = (await (await caches.open('banao-files')).keys()).map(x => x.url); return !g.waiting && !g.installing && k.filter(x => x.includes('plain')).length === 1 && k.filter(x => x.includes('index.html')).length === 1 })
  await next.close(); await site.off(); const off = await context.newPage(); await ready(off, site.url); expect([await version(off), await plain(off)]).toEqual(['B', 'B'])
})
it('a tab in the middle of something stays on its version, and so does a second tab', async () => {
  await ready(page, site.url); await settled(page); await work(page, 'Busy')
  site.root = b; const second = await context.newPage(); await ready(second, site.url)
  expect([await version(second), await plain(second)]).toEqual(['A', 'A'])
  await until(second, async () => !!(await navigator.serviceWorker.getRegistration())!.waiting)
  let moved = false; page.on('framenavigated', () => { moved = true }); await page.waitForTimeout(1500)
  expect([await version(page), await plain(page), moved, await page.evaluate(() => (window as any).T.project.value.meta.title)]).toEqual(['A', 'A', false, 'Busy'])
  await second.close(); await page.close(); const third = await context.newPage(); await ready(third, site.url); await third.waitForFunction(() => (window as any).V === 'B')
  expect(await plain(third)).toBe('B')
})
it('a Wi-Fi sign-in page or a very slow network does not replace Banao', async () => {
  await ready(page, site.url); await settled(page); await page.close()
  site.portal = true; const one = await context.newPage(); await ready(one, site.url); expect([await version(one), await plain(one)]).toEqual(['A', 'A']); await one.close()
  site.portal = false; site.slow = 20000; const start = Date.now(), two = await context.newPage(); await ready(two, site.url); console.log(`slow network start: ${Date.now() - start} ms`)
  expect(await version(two)).toBe('A'); expect(Date.now() - start).toBeLessThan(6000)
})
