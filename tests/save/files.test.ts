import { expect, it } from 'vitest'
import { isSaved, list, pages, saves, work } from './browser'

const t = pages('files')

it('opening a file saves the work first, runs nothing and starts a new entry', async () => {
  const { page } = t
  await work(page, 'Before')
  await t.T(t => t.actions.openText(t.toFile({ ...t.project.value, meta: { title: 'From a friend', author: '', notes: '' } }), { x: 500, y: 300 }))
  expect(await t.T(t => [t.project.value.meta.title, t.run.value, t.screen.value, t.saved.value])).toEqual(['From a friend', 'stopped', 'bench', 'new'])
  await work(page, 'Changed'); await isSaved(page); expect((await list(page)).map(x => x.name).sort()).toEqual(['Before', 'Changed'])
})
it('a bad file changes nothing', async () => {
  const { page } = t
  await work(page, 'Safe'); const before = await t.T(t => t.toFile(t.project.value))
  expect(await t.T(t => t.actions.openText('{"format":"banao","formatVersion":1,"parts":[{}]}', { x: 500, y: 300 }))).toBe(false)
  expect(await t.T(t => t.toFile(t.project.value))).toBe(before); expect(await page.locator('.tip').textContent()).toBe('Part 1 has no id.')
})
it('a newer file can be looked at, not changed, until a copy is made; exporting gives the same file', async () => {
  const { page } = t
  const text = await t.T(t => JSON.stringify({ ...t.project.value, formatVersion: 2, meta: { title: 'Future', author: '', notes: '' }, robots: 1 }))
  await page.evaluate(x => (window as any).T.actions.openText(x, { x: 500, y: 300 }), text)
  await work(page, 'Changed'); expect(await t.T(t => t.project.value.meta.title)).toBe('Future')
  await page.getByRole('button', { name: 'Export' }).click(); await page.getByLabel('Project name').fill('Other name')
  const down = await saves(page, () => page.keyboard.press('Enter')); expect(down.name).toBe('Other name.banao'); expect(down.bytes.toString('utf8')).toBe(text)
  expect(await t.T(t => t.project.value.meta.title)).toBe('Future')
  await page.keyboard.press('Escape'); await page.getByRole('button', { name: 'Make a copy' }).click(); await work(page, 'Changed'); await isSaved(page)
  expect(await list(page)).toMatchObject([{ name: 'Changed' }])
})
it('a file dropped anywhere opens', async () => {
  const { page } = t
  await page.evaluate(() => {
    const { T } = window as any, d = new DataTransfer(); d.items.add(new File([T.toFile({ ...T.project.value, meta: { title: 'Dropped', author: '', notes: '' } })], 'x.banao'))
    document.body.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: d })); (window as any).cover = null
    requestAnimationFrame(() => { (window as any).cover = !!document.querySelector('.save-drop'); document.body.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: d, clientX: 300, clientY: 300 })) })
  })
  await page.waitForFunction(() => (window as any).T.project.value.meta.title === 'Dropped'); expect(await page.evaluate(() => (window as any).cover)).toBe(true); expect(await page.locator('.save-drop').count()).toBe(0)
})
it('file names are safe on every computer, and the code comes out as written', async () => {
  const { page } = t
  const name = (t: string) => page.evaluate(t => (window as any).T.actions.fileName(t), t)
  expect(await name('../../etc/passwd')).toBe('etc passwd'); expect(await name('CON')).toBe('Banao project'); expect(await name('a<b>:"|?*.. ')).toBe('a b'); expect(await name('')).toBe('Banao project'); expect(await name('আমার আলো')).toBe('আমার আলো')
  await page.evaluate(() => { const { T } = window as any; T.setCode('void setup() {}\n// Ω\n'); T.edit((p: any) => ({ ...p, meta: { ...p.meta, title: 'My light 2!' } })) })
  await page.getByRole('button', { name: 'File', exact: true }).click()
  await page.getByRole('menuitem', { name: /\.ino/ }).click(); expect(await page.getByRole('radio', { name: /Arduino code/ }).isChecked()).toBe(true)
  const down = await saves(page, () => page.keyboard.press('Enter')); expect(down.name).toBe('My_light_2.ino'); expect(down.bytes.toString('utf8')).toBe('void setup() {}\n// Ω\n')
})
