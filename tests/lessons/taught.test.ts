import { expect, test } from 'vitest'
import { LESSONS } from '../../src/lessons/data'
import type { Lesson } from '../../src/lessons/types'
import { codeOf, stages, step } from './walk'

/** The last lesson a student needs before each challenge (design.md section 9) */
const AFTER: Record<number, number> = { 1: 7, 2: 7, 3: 8, 4: 7, 5: 7 }
/** Signs with a meaning of their own. The others (brackets, + - * =) are plain school signs. */
const SIGNS = /&&|\|\||==|!=|<=|>=|\+\+|--|\+=|-=|[<>!%/]/g

export function wordsIn(code: string): string[] {
  const text = code.replace(/\/\/[^\n]*|"(?:\\.|[^"\\\n])*"/g, ' ')
  const own = new Set([...text.matchAll(/\b(?:const\s+)?(?:unsigned\s+long|int|long|float|bool|void|Servo|DHT|LiquidCrystal_I2C)\s+([A-Za-z_]\w*)/g)].map(m => m[1]).filter(w => w !== 'setup' && w !== 'loop'))
  const words = [...text.replace(/#include\s*<([\w.]+)>/g, ' include ').matchAll(/(\.?)\b([A-Za-z_]\w*)/g)].filter(m => !own.has(m[2]) && !/^A[0-5]$/.test(m[2])).map(m => m[2])
  const signs = text.replace(/#include\s*<[\w.]+>/g, ' ').match(SIGNS) ?? []
  return [...new Set([...words, ...signs])]
}
const lessons = LESSONS.filter(l => l.kind === 'lesson').sort((a, b) => a.n - b.n)
const known = (l: Lesson) => new Set((l.kind === 'lesson' ? lessons.filter(x => x.n <= l.n) : [...lessons.filter(x => x.n <= AFTER[l.n]), l]).flatMap(x => x.teaches))

test('the word finder leaves out names, numbers and text', () => {
  expect(wordsIn('const int LED = 13;\nvoid loop() {\n  if (LED == 2) Serial.println("Hello you"); // now\n}')).toEqual(['const', 'int', 'void', 'loop', 'if', 'Serial', 'println', '=='])
})
test.each(LESSONS.map(l => [l.id, l] as const))('%s only asks for code that has been taught', (_, l) => {
  const ok = known(l), bad: string[] = []
  for (const [name, code] of [['start', codeOf(l.start)], ...stages(l).flatMap(s => [[s.name, codeOf(s.answer)], [`${s.name} before`, codeOf(s.project)]])]) for (const w of wordsIn(code)) if (!ok.has(w)) bad.push(`${name}: ${w}`)
  expect([...new Set(bad)]).toEqual([])
})
test('every word a lesson says it teaches is explained in that lesson', () => {
  const bad: string[] = []
  for (const l of LESSONS) {
    const said = [...(step(l, 'read')?.parts.flatMap(p => p.say) ?? []), ...(step(l, 'change')?.edits.map(e => e.say) ?? [])].join('\n')
    for (const w of l.teaches) if (!said.includes(w)) bad.push(`${l.id}: ${w}`)
  }
  expect(bad).toEqual([])
})
