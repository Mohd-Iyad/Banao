import { expect, it } from 'vitest'
import { isSaved, pages, work } from './browser'

const t = pages('menu')

it('the menu and My projects work with the keyboard alone', async () => {
  const { page } = t
  await work(page, 'Keys'); await isSaved(page)
  const focus = () => page.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.textContent ?? '')
  await page.getByRole('button', { name: 'File', exact: true }).focus(); await page.keyboard.press('ArrowDown'); expect(await focus()).toContain('New project')
  await page.keyboard.press('ArrowDown'); expect(await focus()).toContain('Open a file')
  await page.keyboard.press('ArrowDown'); expect(await focus()).toContain('My projects'); await page.keyboard.press('Enter')
  await page.getByRole('button', { name: 'Rename Keys' }).focus(); await page.keyboard.press('Enter'); await page.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Project name'); await page.keyboard.type('Renamed'); await page.keyboard.press('Enter')
  await page.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Rename Renamed')
  await page.getByRole('button', { name: 'Delete Renamed' }).focus(); expect(await t.T(t => t.project.value.meta.title)).toBe('Renamed')
  await page.keyboard.press('Enter'); await page.waitForFunction(() => document.activeElement?.textContent === 'Undo'); await page.keyboard.press('Enter')
  await page.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Open Renamed')
  for (let i = 0; i < 20; i++) { await page.keyboard.press('Tab'); expect(await page.evaluate(() => document.activeElement === document.body || !!document.activeElement?.closest('dialog'))).toBe(true) }
  await page.getByRole('button', { name: 'Rename Renamed' }).click(); await page.keyboard.press('Escape'); expect(await page.locator('dialog').count()).toBe(1)
  await page.keyboard.press('Escape'); await page.waitForFunction(() => !document.querySelector('dialog')); expect(await focus()).toContain('File')
})

it('New project empties the table and keeps the last one in My projects', async () => {
  const page = await t.tab(); await work(page, 'First'); await isSaved(page)
  await page.getByRole('button', { name: 'File', exact: true }).click(); await page.getByRole('menuitem', { name: 'New project' }).click()
  await page.waitForFunction(() => document.body.innerText.includes('Your last one is in My projects'))
  expect(await t.T(t => t.project.value.meta.title, page)).toBe('Untitled project')
  await page.getByRole('button', { name: 'File', exact: true }).click(); await page.getByRole('menuitem', { name: 'My projects' }).click(); await page.getByRole('button', { name: 'Open First' }).waitFor()
})
