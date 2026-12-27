// For one circuit: five hidden faults with fixed seeds, each proven to be visible, safe and undone by the reverse change
import { describe, expect, it } from 'vitest'
import { isPlainlyDifferent, isSame, record } from '../../src/extras/behaviour'
import { anyPython } from '../../src/python/files'
import { EXAMPLES } from '../../src/extras/examples'
import { SAY, GOAL, hide, type Original, studyOriginal } from '../../src/extras/hideFault'
import { apply, type Level, reverse } from '../../src/extras/mistakes'
import { LESSONS } from '../../src/lessons/data'
import { boardIds } from '../../src/model/code'
import { boardOf, boardType } from '../../src/parts/boards'
import type { Project } from '../../src/model/types'
import { stages } from '../lessons/walk'
import { compile, tools } from './proof'

export const CIRCUITS: Record<string, Project> = {
  ...Object.fromEntries(EXAMPLES.filter(e => !anyPython(e.project)).map(e => [`example ${e.id}`, e.project])),
  ...Object.fromEntries(LESSONS.map(l => [`lesson ${l.id}`, stages(l).at(-1)!.answer])),
}
const LEVEL: Level[] = ['easy', 'medium', 'medium', 'hard', 'hard']
const programOf = async (p: Project) => boardOf(p) ? await compile(p.code[0].text, boardType(p)) : null

/** Every `of`-th circuit, starting at `from`, so that files can share the work */
export function hunts(from: number, of: number) {
  for (const [name, p] of Object.entries(CIRCUITS).filter((_, i) => i % of === from)) describe(name, () => {
    let original: Original | undefined
    // Waits for typed text: Hide a fault has to say so
    if (name === 'lesson talk') { it('says why it cannot be used', async () => { expect(await studyOriginal(p, {}, tools)).toEqual({ ok: false, why: SAY.typed }) }); return }
    if (/^example web-/.test(name)) { it('says why it cannot be used', async () => { expect(await studyOriginal(p, {}, tools)).toEqual({ ok: false, why: SAY.web }) }); return }
    if (boardIds(p).length > 1) { it('says why it cannot be used', async () => { expect(await studyOriginal(p, {}, tools)).toEqual({ ok: false, why: SAY.two }) }); return }
    const study = async () => { if (!original) { const s = await studyOriginal(p, {}, tools); if (!s.ok) throw new Error(s.why); original = s.original } return original }
    it('works, and is the same as itself', async () => { const o = await study(); expect(isSame(o.base, record(p, await programOf(p), o.phases, 1))).toBe(true) }, 120_000)
    // Tries one hidden copy after another, so a busy computer needs time
    LEVEL.forEach((level, i) => it(`${level}, seed ${i + 1}`, async () => {
      const o = await study(), r = await hide(p, { level, seed: i + 1, original: o }, tools); if (!r.ok) throw new Error(r.why)
      expect(r.seen.danger, r.seen.troubles.join()).toBe(false); expect(isPlainlyDifferent(o.base, r.seen)).toBe(true); expect(isSame(o.base, r.seen)).toBe(false)
      const back = apply(r.broken, reverse(r.mistake.edits)); expect({ ...back, meta: p.meta }).toEqual(p)
      expect(r.broken.meta.goal).toBe(GOAL); expect(JSON.stringify(r.broken.meta)).not.toContain(r.mistake.answer.say)
      for (const h of [...r.mistake.hints, r.mistake.answer]) expect(h.say.length).toBeGreaterThan(10)
      if (process.env.SHOW) (await import('node:fs')).appendFileSync('.scratch/extras/hunts.txt', `${name} | ${level} | ${r.mistake.kind} | ${r.mistake.hints.map(h => h.say).join(' / ')} | ${r.mistake.answer.say}\n`)
    }, 120_000))
  })
}
