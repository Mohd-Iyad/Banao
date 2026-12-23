import { existsSync, readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { programKey } from '../../src/compiler/key'
import { LESSONS } from '../../src/lessons/data'
import { isEspLesson } from '../../tools/precompile'

it('every lesson for the Uno has a ready-made program (if not: node tools/precompile.ts)', () => {
  const index = JSON.parse(readFileSync('public/programs/index.json', 'utf8')) as string[]
  expect(LESSONS.filter(l => !isEspLesson(l) && l.start.code[0]?.text.trim() && !index.includes(programKey(l.start.code[0].text))).map(l => l.id)).toEqual([])
  expect(index.filter(k => !existsSync(`public/programs/${k}.json`))).toEqual([])
})
