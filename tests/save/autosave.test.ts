import { expect, it } from 'vitest'
import { isSaved, list, pages, ready, work } from './browser'

const t = pages('autosave')

it('saves a second after a change, and nothing before', async () => {
  const { page } = t
  await page.waitForTimeout(1300); expect(await list(page)).toEqual([])
  await work(page, 'Blink'); expect(await t.T(t => t.saved.value)).toBe('saving')
  await isSaved(page); expect(await list(page)).toMatchObject([{ name: 'Blink' }])
})
it('keeps work when the tab is closed right after a change', async () => {
  const { page } = t
  await work(page, 'Quick'); await page.close({ runBeforeUnload: true }); await new Promise(r => setTimeout(r, 500))
  expect(await list(await t.tab())).toMatchObject([{ name: 'Quick' }])
})
it('starts clean in a new tab, and gives the same tab its work back after a reload, as one entry', async () => {
  const { page } = t
  await work(page, 'Mine'); await isSaved(page)
  const other = await t.tab(); expect(await t.T(t => t.project.value.meta.title, other)).toBe('Untitled project')
  await work(page, 'Mine 2'); await page.reload(); await ready(page)
  expect(await t.T(t => t.project.value.meta.title)).toBe('Mine 2')
  await work(page, 'Mine 3'); await isSaved(page)
  expect((await list(page)).map(x => x.name)).toEqual(['Mine 3'])
})
it('two tabs with the same project: neither loses anything', async () => {
  const { page } = t
  await work(page, 'Shared'); await isSaved(page)
  const id = (await list(page))[0].id, other = await t.tab()
  await other.evaluate(id => (window as any).T.store.openSaved(id), id)
  await work(page, 'From tab 1'); await isSaved(page)
  await work(other, 'From tab 2'); await isSaved(other)
  await work(page, 'From tab 1 again'); await isSaved(page)
  await work(other, 'From tab 2 again'); await isSaved(other)
  const all = await list(page); expect(all.map(x => x.name).sort()).toEqual(['From tab 1 again', 'From tab 2 again'])
  expect(all.find(x => x.name === 'From tab 2 again')!.copy).toBe(true); expect(all.find(x => x.name === 'From tab 1 again')!.id).toBe(id)
})
it('two tabs with their own projects do not touch each other', async () => {
  const { page } = t
  const other = await t.tab()
  await Promise.all([1, 2, 3].map(async i => { await work(page, `A${i}`); await work(other, `B${i}`) }))
  await isSaved(page); await isSaved(other); expect((await list(page)).map(x => x.name).sort()).toEqual(['A3', 'B3'])
})
