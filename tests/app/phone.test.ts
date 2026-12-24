import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { LESSONS } from '../../src/lessons/data'

const read = (f: string) => readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8')
it('tells phones the true number of lessons', () => {
  expect(+/LESSON_COUNT = (\d+)/.exec(read('src/phone/phone.tsx'))![1]).toBe(LESSONS.filter(l => l.kind === 'lesson').length)
})
it('still says that the site works only on desktop, and loads nothing of the simulator', () => {
  const page = read('src/phone/phone.tsx')
  expect(page).toContain('This site works only on desktop')
  expect(page).not.toMatch(/import\(|app\/App|lessons\/data|view3d|compiler/)
})
it('sends phones to their own page with the link they came with', () => {
  expect(read('index.html')).toMatch(/location\.replace\('phone\.html' \+ stay \+ location\.hash\)/)
})
