// The finished site in Edge: what a first visit downloads, and what comes later but still works without internet
import { readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import type { Browser } from 'playwright-core'
import { build } from 'vite'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { LESSONS } from '../../src/lessons/data'
import { lessonParts } from '../../src/lessons/parts'
import { edge, Site } from '../save/browser'

const out = resolve('.scratch/build-test/site'), site = new Site(), early = lessonParts(LESSONS), all = readdirSync('public/models').map(f => f.replace('.glb', ''))
let browser: Browser
beforeAll(async () => { await build({ configFile: resolve('vite.config.ts'), logLevel: 'error', build: { outDir: out, emptyOutDir: true } }); site.root = out; await site.on(); browser = await edge() }, 120000)
afterAll(async () => { await browser?.close(); await site.off() }, 30000)

it('knows every part that a lesson names anywhere', () => {
  const said = new Set([...JSON.stringify(LESSONS).matchAll(/"type":"(\w+)"/g)].map(m => m[1])); for (const t of said) expect(early, t).toContain(t)
  expect(all.filter(t => !early.has(t)).length).toBeGreaterThan(5)
})
it('asks for the models of lesson parts first, stores the others later, and then has them without internet', async () => {
  const context = await browser.newContext(), page = await context.newPage(); await page.goto(site.url)
  await page.getByRole('button', { name: "Let's build" }).waitFor({ timeout: 40000 })
  const models = () => new Set(site.asked.filter(p => p.startsWith('models/')).map(p => p.slice(7, -4))), later = all.filter(t => !early.has(t))
  // The home page opens before the 3D files are here. They follow by themselves, and only those of the lessons.
  await expect.poll(() => [...models()].sort(), { timeout: 20000 }).toEqual(all.filter(t => early.has(t)).sort())
  console.log('Asked before the first button:', new Set(site.asked).size, 'files. Not in the list:', [...new Set(site.asked)].filter(p => !readFileSync(resolve(out, 'sw.js'), 'utf8').includes(`"${p}"`)))
  await page.getByRole('button', { name: "Let's build" }).click() // now the compiler comes, and after it the rest
  await expect.poll(() => later.every(t => models().has(t)), { timeout: 60000 }).toBe(true)
  const last = later.at(-1)!; await expect.poll(() => page.evaluate(async () => (await (await caches.open('banao-files')).keys()).filter(k => k.url.includes('/models/')).length), { timeout: 20000 }).toBe(all.length)
  await site.off(); expect(await page.evaluate(t => fetch(`./models/${t}.glb`).then(async r => (await r.arrayBuffer()).byteLength), last)).toBe(readFileSync(`public/models/${last}.glb`).length); await site.on()
  await context.close()
}, 120000)
