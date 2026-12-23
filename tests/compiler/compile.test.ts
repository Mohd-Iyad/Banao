// Real compiles in Node: every one-click repair must really repair the code.
import { describe, expect, it } from 'vitest'
import { nodeCompile } from '../../tools/precompile'
import { MISTAKES } from './mistakes'

describe('repairs', () => {
  for (const m of MISTAKES.filter(x => x.fix !== undefined)) it(m.id, async () => {
    const r = await nodeCompile(m.code); if (r.ok) throw new Error('compiled')
    const f = r.problems[0].fix!, lines = m.code.split('\n'); lines[f.line - 1] = f.text
    expect(await nodeCompile(lines.join('\n'))).toMatchObject({ ok: true })
  })
})
it('says when a program is too big', async () => {
  for (const id of ['too-big', 'too-much-memory']) {
    const m = MISTAKES.find(x => x.id === id)!, r = await nodeCompile(m.code)
    expect(r).toMatchObject({ ok: false, problems: [{ line: m.line }] }); if (!r.ok) expect(r.problems[0].title).toMatch(m.title)
  }
})
