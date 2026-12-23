import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import type { Browser, BrowserContext, Page } from 'playwright-core'
import { afterAll, afterEach, beforeAll, beforeEach, expect, it } from 'vitest'
import { askReady, edge, make, openPrepare, ready, Site, TOP, work } from './browser'

let browser: Browser, a: string, site: Site, context: BrowserContext, page: Page
beforeAll(async () => { [browser, a] = await Promise.all([edge(), make('full', resolve(TOP, 'public'))]) }, 120000)
afterAll(() => browser?.close(), 30000)
beforeEach(async () => { site = new Site(); site.root = a; await site.on(); context = await browser.newContext(); page = await context.newPage() })
afterEach(async () => { await context.close(); if (site.server.listening) await site.off() })

it('with the network cut: the page opens, works, and every compiler file loads', async () => {
  await ready(page, site.url); await openPrepare(page)
  const said = await askReady(page); await said.waitFor({ timeout: 60000 }); expect(await said.textContent()).toContain('This computer is ready to work without internet')
  await page.close(); await site.off()
  const later = await context.newPage(), start = Date.now(); await ready(later, site.url); console.log(`offline start: ${Date.now() - start} ms`)
  await expect(later.evaluate(() => fetch('./not-there.txt'))).rejects.toThrow() // the network really is off
  const files = JSON.parse(/const FILES = (\[.*\])/.exec(readFileSync(join(a, 'sw.js'), 'utf8'))![1]) as [string, number][]
  const tools = files.filter(f => f[0].startsWith('compiler/')); expect(tools.length).toBeGreaterThan(10)
  for (const [path, size] of files) expect(await later.evaluate(p => fetch(p).then(async r => r.ok ? (await r.arrayBuffer()).byteLength : -1), path), path).toBe(size)
  expect(await later.evaluate(() => WebAssembly.compileStreaming(fetch('./compiler/v1/cc1plus.wasm')).then(m => WebAssembly.Module.exports(m).length > 0))).toBe(true)
  await work(later, 'Made without internet'); await later.waitForFunction(() => (window as any).T.saved.value === 'saved')
  console.log(`${files.length} files, ${(files.reduce((n, f) => n + f[1], 0) / 1e6).toFixed(1)} MB; compiler ${tools.length} files, ${(tools.reduce((n, f) => n + f[1], 0) / 1e6).toFixed(1)} MB`)
}, 90000)

