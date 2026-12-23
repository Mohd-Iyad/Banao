import type { Browser, BrowserContext, Page } from 'playwright-core'
import { afterAll, afterEach, beforeAll, beforeEach, expect, it } from 'vitest'
import { edge, isSaved, list, ready, serve, work } from './browser'

let browser: Browser, server: Awaited<ReturnType<typeof serve>>, context: BrowserContext, page: Page, broken: string[]
const T = <R,>(f: (T: any) => R, on = page): Promise<Awaited<R>> => on.evaluate(`(${f})(window.T)`)
const tab = async () => { const p = await context.newPage(); p.on('pageerror', e => broken.push(String(e))); return ready(p, server.url) }
beforeAll(async () => { [browser, server] = await Promise.all([edge(), serve()]) }, 60000)
afterAll(async () => { await browser?.close(); await server?.close() })
beforeEach(async () => { broken = []; context = await browser.newContext(); page = await tab() })
afterEach(async () => { await context.close(); expect(broken).toEqual([]) })

it('saves a second after a change, and nothing before', async () => {
  await page.waitForTimeout(1300); expect(await list(page)).toEqual([])
  await work(page, 'Blink'); expect(await T(t => t.saved.value)).toBe('saving')
  await isSaved(page); expect(await list(page)).toMatchObject([{ name: 'Blink' }])
})
it('keeps work when the tab is closed right after a change', async () => {
  await work(page, 'Quick'); await page.close({ runBeforeUnload: true }); await new Promise(r => setTimeout(r, 500))
  expect(await list(await tab())).toMatchObject([{ name: 'Quick' }])
})
it('starts clean in a new tab, and gives the same tab its work back after a reload, as one entry', async () => {
  await work(page, 'Mine'); await isSaved(page)
  const other = await tab(); expect(await T(t => t.project.value.meta.title, other)).toBe('Untitled project')
  await work(page, 'Mine 2'); await page.reload(); await ready(page)
  expect(await T(t => t.project.value.meta.title)).toBe('Mine 2')
  await work(page, 'Mine 3'); await isSaved(page)
  expect((await list(page)).map(x => x.name)).toEqual(['Mine 3'])
})
it('two tabs with the same project: neither loses anything', async () => {
  await work(page, 'Shared'); await isSaved(page)
  const id = (await list(page))[0].id, other = await tab()
  await other.evaluate(id => (window as any).T.store.openSaved(id), id)
  await work(page, 'From tab 1'); await isSaved(page)
  await work(other, 'From tab 2'); await isSaved(other)
  await work(page, 'From tab 1 again'); await isSaved(page)
  await work(other, 'From tab 2 again'); await isSaved(other)
  const all = await list(page); expect(all.map(x => x.name).sort()).toEqual(['From tab 1 again', 'From tab 2 again'])
  expect(all.find(x => x.name === 'From tab 2 again')!.copy).toBe(true); expect(all.find(x => x.name === 'From tab 1 again')!.id).toBe(id)
})
it('two tabs with their own projects do not touch each other', async () => {
  const other = await tab()
  await Promise.all([1, 2, 3].map(async i => { await work(page, `A${i}`); await work(other, `B${i}`) }))
  await isSaved(page); await isSaved(other); expect((await list(page)).map(x => x.name).sort()).toEqual(['A3', 'B3'])
})
it('keeps ten older versions and can go back', async () => {
  const id = await page.evaluate(async () => {
    const { T } = window as any, now = Date.now, start = now()
    for (let i = 0; i < 15; i++) { Date.now = () => start + i * 300_000; T.edit((p: any) => ({ ...p, meta: { ...p.meta, title: `v${i}` } })); await T.store.saveNow() }
    Date.now = now; return T.store.current.value
  })
  const versions = await page.evaluate(id => (window as any).T.store.listVersions(id), id)
  expect(versions).toHaveLength(11); expect(JSON.parse(versions[10].text).meta.title).toBe('v4')
  expect(await page.evaluate(([id, n]) => (window as any).T.store.goBackTo(id, n), [id, versions[10].n])).toMatchObject({ ok: true })
  expect(await T(t => t.project.value.meta.title)).toBe('v4'); expect((await list(page))).toMatchObject([{ id }])
  const after = await page.evaluate(id => (window as any).T.store.listVersions(id), id); expect(JSON.parse(after[1].text).meta.title).toBe('v14')
})
it('delete and undo, clear all', async () => {
  await work(page, 'One'); await isSaved(page); await page.evaluate(() => (window as any).T.store.openSaved('nothing'))
  const [{ id }] = await list(page)
  await page.evaluate(async id => { const { store } = (window as any).T; (window as any).gone = await store.deleteProject(id) }, id)
  expect(await list(page)).toEqual([]); expect(await T(t => t.saved.value)).toBe('new')
  await page.evaluate(() => (window as any).T.store.undoDelete((window as any).gone)); expect(await list(page)).toMatchObject([{ id, name: 'One' }])
  await work(page, 'One more'); await T(t => t.store.clearAll()); await page.waitForTimeout(1300)
  expect(await list(page)).toEqual([]); expect(await T(t => t.project.value.meta.title)).toBe('One more')
})
it('a full disk: says so, keeps trying, and refuses to open over unsaved work', async () => {
  await page.evaluate(() => { const w = window as any; w.put = IDBObjectStore.prototype.put; IDBObjectStore.prototype.put = () => { throw new DOMException('full', 'QuotaExceededError') } })
  await work(page, 'Precious'); await page.waitForFunction(() => (window as any).T.saved.value === 'failed')
  expect(await T(t => t.store.saveProblem.value)).toMatch(/no room left/)
  expect(await T(t => t.actions.openText(t.toFile({ ...t.project.value, meta: { title: 'Other', author: '', notes: '' } }), { x: 500, y: 300 }))).toBe(false)
  expect(await T(t => t.project.value.meta.title)).toBe('Precious'); expect(await page.locator('.tip').textContent()).toMatch(/not saved.*Open it anyway/)
  await page.evaluate(() => { IDBObjectStore.prototype.put = (window as any).put })
  await page.waitForFunction(() => (window as any).T.saved.value === 'saved', null, { timeout: 7000 }); expect(await list(page)).toMatchObject([{ name: 'Precious' }])
})
it('no database at all (private window): says so and goes on working', async () => {
  await page.evaluate(() => indexedDB.databases().then(() => { IDBFactory.prototype.open = () => { throw new DOMException('no', 'SecurityError') } }))
  await page.evaluate(() => { const g = IDBDatabase.prototype; g.transaction = () => { throw new DOMException('closed', 'InvalidStateError') } })
  await work(page, 'Private'); await page.waitForFunction(() => (window as any).T.saved.value === 'failed')
  expect(await T(t => t.store.saveProblem.value)).toMatch(/not letting Banao save/); await work(page, 'Still works'); expect(await T(t => t.project.value.meta.title)).toBe('Still works')
})
it('opening a file saves the work first, runs nothing and starts a new entry', async () => {
  await work(page, 'Before')
  await T(t => t.actions.openText(t.toFile({ ...t.project.value, meta: { title: 'From a friend', author: '', notes: '' } }), { x: 500, y: 300 }))
  expect(await T(t => [t.project.value.meta.title, t.run.value, t.screen.value, t.saved.value])).toEqual(['From a friend', 'stopped', 'bench', 'new'])
  await work(page, 'Changed'); await isSaved(page); expect((await list(page)).map(x => x.name).sort()).toEqual(['Before', 'Changed'])
})
it('a bad file changes nothing', async () => {
  await work(page, 'Safe'); const before = await T(t => t.toFile(t.project.value))
  expect(await T(t => t.actions.openText('{"format":"banao","formatVersion":1,"parts":[{}]}', { x: 500, y: 300 }))).toBe(false)
  expect(await T(t => t.toFile(t.project.value))).toBe(before); expect(await page.locator('.tip').textContent()).toBe('Part 1 has no id.')
})
it('a newer file can be looked at, not changed, until a copy is made; exporting gives the same file', async () => {
  const text = await T(t => JSON.stringify({ ...t.project.value, formatVersion: 2, meta: { title: 'Future', author: '', notes: '' }, robots: 1 }))
  await page.evaluate(x => (window as any).T.actions.openText(x, { x: 500, y: 300 }), text)
  await work(page, 'Changed'); expect(await T(t => t.project.value.meta.title)).toBe('Future')
  const [down] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export' }).click()])
  expect(down.suggestedFilename()).toBe('Future.banao'); expect((await import('node:fs')).readFileSync(await down.path(), 'utf8')).toBe(text)
  await page.keyboard.press('Escape'); await page.getByRole('button', { name: 'Make a copy' }).click(); await work(page, 'Changed'); await isSaved(page)
  expect(await list(page)).toMatchObject([{ name: 'Changed' }])
})
it('a file dropped anywhere opens', async () => {
  await page.evaluate(() => {
    const { T } = window as any, d = new DataTransfer(); d.items.add(new File([T.toFile({ ...T.project.value, meta: { title: 'Dropped', author: '', notes: '' } })], 'x.banao'))
    document.body.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: d })); (window as any).cover = null
    requestAnimationFrame(() => { (window as any).cover = !!document.querySelector('.save-drop'); document.body.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: d, clientX: 300, clientY: 300 })) })
  })
  await page.waitForFunction(() => (window as any).T.project.value.meta.title === 'Dropped'); expect(await page.evaluate(() => (window as any).cover)).toBe(true); expect(await page.locator('.save-drop').count()).toBe(0)
})
it('file names are safe on every computer, and the code comes out as written', async () => {
  const name = (t: string) => page.evaluate(t => (window as any).T.actions.fileName(t), t)
  expect(await name('../../etc/passwd')).toBe('etc passwd'); expect(await name('CON')).toBe('Banao project'); expect(await name('a<b>:"|?*.. ')).toBe('a b'); expect(await name('')).toBe('Banao project'); expect(await name('আমার আলো')).toBe('আমার আলো')
  await page.evaluate(() => { const { T } = window as any; T.setCode('void setup() {}\n// Ω\n'); T.edit((p: any) => ({ ...p, meta: { ...p.meta, title: 'My light 2!' } })) })
  await page.getByRole('button', { name: 'File', exact: true }).click()
  const [down] = await Promise.all([page.waitForEvent('download'), page.getByRole('menuitem', { name: /\.ino/ }).click()])
  expect(down.suggestedFilename()).toBe('My_light_2.ino'); expect((await import('node:fs')).readFileSync(await down.path(), 'utf8')).toBe('void setup() {}\n// Ω\n')
})
it('the menu and My projects work with the keyboard alone', async () => {
  await work(page, 'Keys'); await isSaved(page)
  const focus = () => page.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.textContent ?? '')
  await page.getByRole('button', { name: 'File', exact: true }).focus(); await page.keyboard.press('ArrowDown'); expect(await focus()).toContain('Open a file')
  await page.keyboard.press('ArrowDown'); expect(await focus()).toContain('My projects'); await page.keyboard.press('Enter')
  await page.getByRole('button', { name: 'Rename Keys' }).focus(); await page.keyboard.press('Enter'); await page.keyboard.type('Renamed'); await page.keyboard.press('Enter')
  await page.getByRole('button', { name: 'Delete Renamed' }).focus(); expect(await T(t => t.project.value.meta.title)).toBe('Renamed')
  await page.keyboard.press('Enter'); await page.waitForFunction(() => document.activeElement?.textContent === 'Undo'); await page.keyboard.press('Enter')
  await page.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Open Renamed')
  for (let i = 0; i < 20; i++) { await page.keyboard.press('Tab'); expect(await page.evaluate(() => document.activeElement === document.body || !!document.activeElement?.closest('dialog'))).toBe(true) }
  await page.getByRole('button', { name: 'Rename Renamed' }).click(); await page.keyboard.press('Escape'); expect(await page.locator('dialog').count()).toBe(1)
  await page.keyboard.press('Escape'); await page.waitForFunction(() => !document.querySelector('dialog')); expect(await focus()).toContain('File')
})
