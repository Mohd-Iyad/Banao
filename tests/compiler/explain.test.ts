import { describe, expect, it } from 'vitest'
import { explain, missingLibrary, silentMistakes } from '../../src/compiler/explain'
import type { CodeProblem } from '../../src/compiler/types'
import recorded from './fixtures/gcc.json'
import { MISTAKES } from './mistakes'

const log = recorded as Record<string, string>
const BY_SIZE = ['too-big', 'too-much-memory']   // found from the finished program, see compile.test.ts
const problems = (id: string, code: string): CodeProblem[] => log[id].startsWith('missing library: ') ? [missingLibrary(code, log[id].slice(17))] : log[id] ? explain(code, log[id]) : silentMistakes(code)

describe('mistakes in plain words', () => {
  for (const m of MISTAKES.filter(x => !BY_SIZE.includes(x.id))) it(m.id, () => {
    const found = problems(m.id, m.code), p = found[0]
    expect(p, 'nothing was found').toBeDefined()
    expect(p.title).toMatch(m.title); expect(p.line).toBe(m.line); if (m.help) expect(p.help).toMatch(m.help)
    expect(p.fix?.text).toBe(m.fix)
    expect(found.length, found.map(x => x.title).join('\n')).toBe(1)
    expect(p.raw).not.toBe('')
    expect(`${p.title} ${p.help}`).not.toMatch(/expected|token|declared|undefined|primary|identifier|scope/)
  })
})
