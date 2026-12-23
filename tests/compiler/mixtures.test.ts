// Mistakes thrown together at random (always the same ones): each must be found, on its line, with nothing extra
import { describe, expect, test } from 'vitest'
import { nodeCompile } from '../../tools/precompile'
import { GOOD, MISTAKES } from './mistakes'

const problems = async (code: string) => { const r = await nodeCompile(code); return r.ok ? r.warnings ?? [] : r.problems }

describe('mixtures', () => {
  const good = GOOD.split('\n')
  /** Mistakes that change one line. Four kinds can hide others for good reason, so they are not mixed: a missing }, an else without its if, a name that is not there, and a line that starts with a dot (it can belong to the line above). */
  const one = MISTAKES.flatMap(m => { const l = m.code.split('\n'), d = l.flatMap((t, i) => t === good[i] ? [] : [i]); return l.length === good.length && d.length === 1 && !['brace-if', 'else-alone', 'no-name', 'no-object'].includes(m.id) ? [{ m, at: d[0], text: l[d[0]] }] : [] })
  let seed = 11; const roll = (n: number) => (seed = (seed * 1103515245 + 12345) % 2147483648) % n
  for (let k = 0; k < 40; k++) {
    const pick: typeof one = []; while (pick.length < 2 + k % 5) { const c = one[roll(one.length)]; if (!pick.some(p => p.at === c.at)) pick.push(c) }
    const code = [...good]; for (const p of pick) code[p.at] = p.text
    test(pick.map(p => p.m.id).join(' + '), async () => {
      const found = await problems(code.join('\n'))
      for (const { m } of pick) expect(found.some(p => p.line === m.line && m.title.test(p.title)), `${m.id} in\n${found.map(p => p.title).join('\n')}`).toBe(true)
      for (const p of found) expect(pick.some(({ m }) => m.line === p.line), `echo: ${p.title}`).toBe(true)
      // Every repair that is offered is made of the student's own line: pressing them all leaves only the mistakes without a repair
      const next = [...code]; for (const p of found) if (p.fix) next[p.fix.line - 1] = p.fix.text
      const left = await problems(next.join('\n')); expect(left.filter(p => p.fix).map(p => p.title)).toEqual([]); expect(left.length).toBeLessThanOrEqual(found.filter(p => !p.fix).length)
    }, 20000)
  }
})
