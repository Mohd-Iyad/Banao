import type { Browser, BrowserContext, Page } from 'playwright-core'
import { afterAll, afterEach, beforeAll, beforeEach, expect, it } from 'vitest'
import { edge, make, ready, settled, Site, small, until, work } from './browser'

let browser: Browser, a: string, b: string, site: Site, context: BrowserContext, page: Page
beforeAll(async () => { [browser, a, b] = await Promise.all([edge(), make('A', small('A')), make('B', small('B'))]) }, 120000)
afterAll(() => browser?.close(), 30000)
beforeEach(async () => { site = new Site(); site.root = a; await site.on(); context = await browser.newContext(); page = await context.newPage() })
afterEach(async () => { await context.close(); if (site.server.listening) await site.off() })

const plain = (p: Page) => p.evaluate(() => fetch('./plain.txt').then(r => r.text()))
const version = (p: Page) => p.evaluate(() => (window as any).V)

it('a new version is used at the next opening, all of it', async () => {
  await ready(page, site.url); await settled(page); await page.close()
  site.root = b; const next = await context.newPage(); await ready(next, site.url)
  expect([await version(next), await plain(next)]).toEqual(['B', 'B'])
  // The new worker takes over and the old build's files are cleared away
  const state = () => next.evaluate(async () => { const g = (await navigator.serviceWorker.getRegistration())!, k = (await (await caches.open('banao-files')).keys()).map(x => x.url); return { waiting: g.waiting?.state, installing: g.installing?.state, plain: k.filter(x => x.includes('plain')).length, index: k.filter(x => x.includes('index.html')).length, notes: (await (await caches.open('banao-notes')).keys()).length } })
  await expect.poll(state, { timeout: 20000 }).toEqual({ waiting: undefined, installing: undefined, plain: 1, index: 1, notes: 0 })
  await next.close(); await site.off(); const off = await context.newPage(); await ready(off, site.url); expect([await version(off), await plain(off)]).toEqual(['B', 'B'])
})
it('a second tab and a reload get the new version, while a tab in the middle of something goes on undisturbed', async () => {
  await ready(page, site.url); await settled(page); await work(page, 'Busy')
  const old = await page.evaluate(async () => (await (await caches.open('banao-files')).keys()).map(k => new URL(k.url).pathname).filter(p => p.startsWith('/assets/')))
  site.root = b; const second = await context.newPage(); await ready(second, site.url)
  expect([await version(second), await plain(second)]).toEqual(['B', 'B'])
  // The new worker takes over at once, however many tabs are open
  await until(second, async () => { const g = (await navigator.serviceWorker.getRegistration())!; return !g.waiting && !g.installing && (await (await caches.open('banao-notes')).keys()).length === 0 && (await (await caches.open('banao-files')).keys()).filter(k => k.url.includes('plain')).length === 1 })
  let moved = false; page.on('framenavigated', () => { moved = true }); await page.waitForTimeout(1500)
  expect([await version(page), moved, await page.evaluate(() => (window as any).T.project.value.meta.title)]).toEqual(['A', false, 'Busy'])
  // Pieces of the old version that the busy tab has not needed yet are gone from the server, but still there for it
  expect(old.length).toBeGreaterThan(0); for (const path of old) expect(await page.evaluate(p => fetch(p).then(r => r.ok), path), path).toBe(true)
  await second.reload(); await ready(second); expect(await version(second)).toBe('B')
})
it('a Wi-Fi sign-in page or a very slow network does not replace Banao', async () => {
  await ready(page, site.url); await settled(page); await page.close()
  site.portal = true; const one = await context.newPage(); await ready(one, site.url); expect([await version(one), await plain(one)]).toEqual(['A', 'A']); await one.close()
  site.portal = false; site.slow = 20000; const start = Date.now(), two = await context.newPage(); await ready(two, site.url); console.log(`slow network start: ${Date.now() - start} ms`)
  expect(await version(two)).toBe('A'); expect(Date.now() - start).toBeLessThan(6000)
})
