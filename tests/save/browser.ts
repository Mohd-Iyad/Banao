// Edge without a window, the test page built like the real site, and a small web server for it
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { extname, join, resolve } from 'node:path'
import preact from '@preact/preset-vite'
import { chromium, type Browser, type BrowserContext, type Page } from 'playwright-core'
import { build } from 'vite'
import { afterAll, afterEach, beforeAll, beforeEach, expect } from 'vitest'
import { offlineFiles } from '../../tools/offline-files'

process.env.NODE_ENV = 'production' // Vitest says 'test', and then Vite would not build the finished site
export const HERE = import.meta.dirname, TOP = resolve(HERE, '../..'), SCRATCH = resolve(TOP, '.scratch/save')
export const edge = (): Promise<Browser> => chromium.launch({ channel: 'msedge', headless: true })

const TYPES: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm', '.json': 'application/json' }
/** A plain web server whose site can be replaced, broken or switched off */
export class Site {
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
export const make = (name: string, publicDir: string, v = name) => build({
  configFile: false, root: resolve(HERE, 'page'), base: './', publicDir, logLevel: 'error', plugins: [preact(), offlineFiles()], worker: { format: 'es' },
  define: { 'import.meta.env.VITE_V': JSON.stringify(v) }, build: { outDir: resolve(SCRATCH, name), emptyOutDir: true, target: 'es2022' },
}).then(() => resolve(SCRATCH, name))
export const small = (v: string) => { const d = resolve(SCRATCH, `public-${v}`); mkdirSync(join(d, 'compiler'), { recursive: true }); copyFileSync(resolve(TOP, 'public/sw.js'), join(d, 'sw.js')); writeFileSync(join(d, 'plain.txt'), v); writeFileSync(join(d, 'compiler/tool.txt'), 'same'); return d }

export const ready = async (page: Page, url?: string) => { if (url) await page.goto(url); await page.waitForFunction(() => (window as any).T, null, { timeout: 20000 }); return page }
/** Changes the title, which counts as work */
export const work = (page: Page, title: string) => page.evaluate(t => (window as any).T.edit((p: any) => ({ ...p, meta: { ...p.meta, title: t } })), title)
export const isSaved = (page: Page) => page.waitForFunction(() => (window as any).T.saved.value === 'saved', null, { timeout: 5000 })
export const list = (page: Page): Promise<{ id: string; name: string; n: number; copy?: boolean }[]> => page.evaluate(() => (window as any).T.store.listProjects())

export const askReady = async (p: Page, button = 'Prepare this computer') => { await p.getByRole('button', { name: button }).click(); return p.locator('.save-good, .save-dialog .save-bad') }
export const openPrepare = async (p: Page) => { await p.getByRole('button', { name: 'File', exact: true }).click(); await p.getByRole('menuitem', { name: /Prepare/ }).click() }
/** Asks again until it is true */
export const until = (p: Page, f: () => Promise<boolean>) => expect.poll(() => p.evaluate(f), { timeout: 20000 }).toBe(true)
/** Until the files of the first visit are stored */
export const settled = (p: Page) => until(p, async () => !!navigator.serviceWorker.controller && (await (await caches.open('banao-files')).keys()).some(k => k.url.includes('compiler/tool')))

/** Clicks something that saves a file: its name and what is in it */
export const saves = async (page: Page, click: () => Promise<unknown>) => { const [d] = await Promise.all([page.waitForEvent('download'), click()]); return { name: d.suggestedFilename(), bytes: readFileSync(await d.path()) } }
/** A fresh browser with one tab for every test. `name` is the folder of this file's own build. */
export function pages(name: string) {
  let browser: Browser, context: BrowserContext, broken: string[]; const site = new Site()
  const t: { page: Page; site: Site; tab(): Promise<Page>; T<R>(f: (T: any) => R, on?: Page): Promise<Awaited<R>> } = {
    page: null as unknown as Page, site,
    tab: async () => { const p = await context.newPage(); p.setDefaultTimeout(8000); p.on('pageerror', e => broken.push(String(e))); return ready(p, site.url) },
    T: (f, on = t.page) => on.evaluate(`(${f})(window.T)`),
  }
  beforeAll(async () => { [browser, site.root] = await Promise.all([edge(), make(name, small(name))]); await site.on() }, 60000)
  afterAll(async () => { await browser?.close(); await site.off() }, 30000)
  beforeEach(async () => { broken = []; context = await browser.newContext({ serviceWorkers: 'block' }); t.page = await t.tab() })
  afterEach(async () => { await context.close(); expect(broken).toEqual([]) })
  return t
}
