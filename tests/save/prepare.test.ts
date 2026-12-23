import type { Browser, BrowserContext, Page } from 'playwright-core'
import { afterAll, afterEach, beforeAll, beforeEach, expect, it } from 'vitest'
import { askReady, edge, make, openPrepare, ready, settled, Site, small } from './browser'

let browser: Browser, a: string, site: Site, context: BrowserContext, page: Page
beforeAll(async () => { [browser, a] = await Promise.all([edge(), make('P', small('P'))]) }, 120000)
afterAll(() => browser?.close(), 30000)
beforeEach(async () => { site = new Site(); site.root = a; await site.on(); context = await browser.newContext(); page = await context.newPage() })
afterEach(async () => { await context.close(); if (site.server.listening) await site.off() })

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
  await askReady(page, 'Try again'); await page.locator('.save-good').waitFor(); expect(await page.evaluate(() => fetch('./plain.txt').then(r => r.text()))).toBe('P')
})

