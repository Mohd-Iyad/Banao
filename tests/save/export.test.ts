import { expect, it } from 'vitest'
import { pages, saves, work } from './browser'

const t = pages('export')
const open = () => t.page.getByRole('button', { name: 'Export', exact: true }).click(), go = () => t.page.locator('.save-go button').click()
const as = () => t.page.locator('.save-as b').textContent(), kind = (name: RegExp) => t.page.getByRole('radio', { name }).check()
const gone = () => t.page.waitForFunction(() => !document.querySelector('dialog'))
const example = () => t.T(T => { T.edit((p: any) => ({ ...p, ...T.EXAMPLES[0].project })) })

it('asks for the name and the kind of file first; the name becomes the title', async () => {
  const { page } = t; await work(page, 'My light'); let early = 0; page.on('download', () => early++)
  await open(); expect(early).toBe(0); const field = page.getByLabel('Project name'); expect(await field.inputValue()).toBe('My light')
  expect(await page.getByRole('radio').count()).toBe(4); expect(await page.getByRole('radio', { name: /Banao project/ }).isChecked()).toBe(true); expect(await as()).toBe('My light.banao')
  await page.keyboard.type('Night: light 2'); expect(await field.inputValue()).toBe('Night: light 2'); expect(await as()).toBe('Night light 2.banao') // the old name was selected
  await kind(/PDF/); expect(await as()).toBe('Night light 2.pdf'); await kind(/Word/); expect(await as()).toBe('Night light 2.docx'); await kind(/Arduino code/); expect(await as()).toBe('Night_light_2.ino'); await kind(/Banao project/)
  const f = await saves(page, () => field.press('Enter')); expect(f.name).toBe('Night light 2.banao'); expect(JSON.parse(f.bytes.toString()).meta.title).toBe('Night: light 2'); await gone()
  expect(await t.T(t => t.project.value.meta.title)).toBe('Night: light 2'); expect(await page.locator('.tip').textContent()).toBe('Saved as Night light 2.banao in your downloads.')
  expect(await page.evaluate(() => document.activeElement?.textContent)).toBe('Export')
})
it('Esc closes it and changes nothing; without a name the title stays', async () => {
  const { page } = t; await work(page, 'Mine'); await open(); await page.keyboard.type('Other'); await page.keyboard.press('Escape'); await gone(); expect(await t.T(t => t.project.value.meta.title)).toBe('Mine')
  await open(); await page.getByLabel('Project name').fill('  '); expect(await as()).toBe('Banao project.banao'); expect((await saves(page, go)).name).toBe('Banao project.banao'); expect(await t.T(t => t.project.value.meta.title)).toBe('Mine')
})
it('makes a PDF and a Word file with the picture in them', async () => {
  const { page } = t; await example(); await open(); await kind(/PDF/); const pdf = await saves(page, go); await gone()
  expect(pdf.name).toBe('Blink.pdf'); const s = pdf.bytes.toString('latin1'); expect(s.startsWith('%PDF-')).toBe(true); expect(+/\/Width (\d+)/.exec(s)![1]).toBeGreaterThan(1000); expect(s).toContain('(Made with Banao) Tj')
  expect(await page.locator('.tip').textContent()).toBe('Saved as Blink.pdf in your downloads.')
  await open(); await kind(/Word/); const doc = await saves(page, go); expect(doc.name).toBe('Blink.docx'); expect(doc.bytes.readUInt32LE(0)).toBe(0x04034B50); expect(doc.bytes.includes('word/media/circuit.jpg')).toBe(true)
})
it('says when a file could not be made, keeps the work, and a second try works', async () => {
  const { page } = t; await example(); t.site.broken = 'pdf'
  try { await open(); await kind(/PDF/); await go(); await page.getByRole('alert').waitFor() } finally { t.site.broken = '' }
  expect(await page.getByRole('alert').textContent()).toContain('The file could not be made. Your work is safe.')
  expect((await saves(page, () => page.getByRole('button', { name: 'Try again' }).click())).name).toBe('Blink.pdf')
})
it('closing it while the file is being made saves nothing', async () => {
  const { page } = t; await example(); t.site.slow = 400; let files = 0; page.on('download', () => files++)
  try { await open(); await kind(/Word/); await go(); expect(await page.locator('.save-go [role=status]').textContent()).toBe('Getting the file ready...'); await page.keyboard.press('Escape'); await gone(); await page.waitForTimeout(2500) } finally { t.site.slow = 0 }
  expect(files).toBe(0)
})
it('everything can be reached in a window 360 wide', async () => {
  const { page } = t; await page.setViewportSize({ width: 360, height: 560 }); await page.getByRole('button', { name: 'File', exact: true }).click(); await page.getByText('Export project').click()
  const box = await page.locator('dialog').evaluate(d => ({ over: d.scrollWidth - d.clientWidth, left: d.getBoundingClientRect().left, right: d.getBoundingClientRect().right })); expect(box.over).toBe(0); expect(box.left).toBeGreaterThanOrEqual(0); expect(box.right).toBeLessThanOrEqual(360)
  await page.locator('.save-go button').scrollIntoViewIfNeeded(); await saves(page, go)
})
