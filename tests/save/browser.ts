// Edge without a window, and the test page on a Vite server
import { resolve } from 'node:path'
import preact from '@preact/preset-vite'
import { chromium, type Browser, type Page } from 'playwright-core'
import { createServer } from 'vite'

export const HERE = import.meta.dirname, TOP = resolve(HERE, '../..'), SCRATCH = resolve(TOP, '.scratch/save')
export const edge = (): Promise<Browser> => chromium.launch({ channel: 'msedge', headless: true })
export async function serve(port = 4810) {
  const s = await createServer({ configFile: false, root: resolve(HERE, 'page'), publicDir: false, cacheDir: resolve(SCRATCH, 'vite'), logLevel: 'error', plugins: [preact()], server: { host: '127.0.0.1', port, strictPort: true, hmr: false, watch: null, fs: { allow: [TOP] } } })
  await s.listen(); return { url: `http://127.0.0.1:${port}/`, close: () => s.close() }
}
export const ready = async (page: Page, url?: string) => { if (url) await page.goto(url); await page.waitForFunction(() => (window as any).T, null, { timeout: 20000 }); return page }
/** Changes the title, which counts as work */
export const work = (page: Page, title: string) => page.evaluate(t => (window as any).T.edit((p: any) => ({ ...p, meta: { ...p.meta, title: t } })), title)
export const isSaved = (page: Page) => page.waitForFunction(() => (window as any).T.saved.value === 'saved', null, { timeout: 5000 })
export const list = (page: Page): Promise<{ id: string; name: string; n: number; copy?: boolean }[]> => page.evaluate(() => (window as any).T.store.listProjects())
