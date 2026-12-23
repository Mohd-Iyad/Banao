import { expect, it } from 'vitest'
import { isSaved, list, pages, work } from './browser'

const t = pages('versions')

it('keeps ten older versions and can go back', async () => {
  const { page } = t
  const id = await page.evaluate(async () => {
    const { T } = window as any, now = Date.now, start = now()
    for (let i = 0; i < 15; i++) { Date.now = () => start + i * 300_000; T.edit((p: any) => ({ ...p, meta: { ...p.meta, title: `v${i}` } })); await T.store.saveNow() }
    Date.now = now; return T.store.current.value
  })
  const versions = await page.evaluate(id => (window as any).T.store.listVersions(id), id)
  expect(versions).toHaveLength(11); expect(JSON.parse(versions[10].text).meta.title).toBe('v4')
  expect(await page.evaluate(([id, n]) => (window as any).T.store.goBackTo(id, n), [id, versions[10].n])).toMatchObject({ ok: true })
  expect(await t.T(t => t.project.value.meta.title)).toBe('v4'); expect((await list(page))).toMatchObject([{ id }])
  const after = await page.evaluate(id => (window as any).T.store.listVersions(id), id); expect(JSON.parse(after[1].text).meta.title).toBe('v14')
})
it('delete and undo, clear all', async () => {
  const { page } = t
  await work(page, 'One'); await isSaved(page); await page.evaluate(() => (window as any).T.store.openSaved('nothing'))
  const [{ id }] = await list(page)
  await page.evaluate(async id => { const { store } = (window as any).T; (window as any).gone = await store.deleteProject(id) }, id)
  expect(await list(page)).toEqual([]); expect(await t.T(t => t.saved.value)).toBe('new')
  await page.evaluate(() => (window as any).T.store.undoDelete((window as any).gone)); expect(await list(page)).toMatchObject([{ id, name: 'One' }])
  await work(page, 'One more'); await t.T(t => t.store.clearAll()); await page.waitForTimeout(1300)
  expect(await list(page)).toEqual([]); expect(await t.T(t => t.project.value.meta.title)).toBe('One more')
})
it('a full disk: says so, keeps trying, and refuses to open over unsaved work', async () => {
  const { page } = t
  await page.evaluate(() => { const w = window as any; w.put = IDBObjectStore.prototype.put; IDBObjectStore.prototype.put = () => { throw new DOMException('full', 'QuotaExceededError') } })
  await work(page, 'Precious'); await page.waitForFunction(() => (window as any).T.saved.value === 'failed')
  expect(await t.T(t => t.store.saveProblem.value)).toMatch(/no room left/)
  expect(await t.T(t => t.actions.openText(t.toFile({ ...t.project.value, meta: { title: 'Other', author: '', notes: '' } }), { x: 500, y: 300 }))).toBe(false)
  expect(await t.T(t => t.project.value.meta.title)).toBe('Precious'); expect(await page.locator('.tip').textContent()).toMatch(/not saved.*Open it anyway/)
  await page.evaluate(() => { IDBObjectStore.prototype.put = (window as any).put })
  await page.waitForFunction(() => (window as any).T.saved.value === 'saved', null, { timeout: 7000 }); expect(await list(page)).toMatchObject([{ name: 'Precious' }])
})
it('no database at all (private window): says so and goes on working', async () => {
  const { page } = t
  await page.evaluate(() => indexedDB.databases().then(() => { IDBFactory.prototype.open = () => { throw new DOMException('no', 'SecurityError') } }))
  await page.evaluate(() => { const g = IDBDatabase.prototype; g.transaction = () => { throw new DOMException('closed', 'InvalidStateError') } })
  await work(page, 'Private'); await page.waitForFunction(() => (window as any).T.saved.value === 'failed')
  expect(await t.T(t => t.store.saveProblem.value)).toMatch(/not letting Banao save/); await work(page, 'Still works'); expect(await t.T(t => t.project.value.meta.title)).toBe('Still works')
})
