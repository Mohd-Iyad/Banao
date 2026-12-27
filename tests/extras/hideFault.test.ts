import { boardOf, boardType } from '../../src/parts/boards'
import { describe, expect, it } from 'vitest'
import { anyPython } from '../../src/python/files'
import { EXAMPLES } from '../../src/extras/examples'
import { hide, type Original, repaired, SAY, studyOriginal } from '../../src/extras/hideFault'
import { apply, mistakes, reverse } from '../../src/extras/mistakes'
import { moveWireEnd, remove } from '../../src/editor/ops'
import { emptyProject, type Project } from '../../src/model/types'
import { PARTS } from '../../src/parts'
import { compile, tools } from './proof'

const get = (id: string) => EXAMPLES.find(e => e.id === id)!.project
const text = (p: Project, a: string, b: string): Project => { const t = p.code[0].text; if (!t.includes(a)) throw new Error(a); return { ...p, code: [{ ...p.code[0], text: t.replace(a, b) }] } }
const study = async (p: Project): Promise<Original> => { const s = await studyOriginal(p, {}, tools); if (!s.ok) throw new Error(s.why); return s.original }
const same = async (p: Project, o: Original) => repaired(p, boardOf(p) ? await compile(p.code[0].text, boardType(p)) : null, o, tools)

describe('only a working circuit can hide a fault', () => {
  const night = get('night-light')
  it.each([
    ['an empty table', emptyProject()],
    ['nothing happens', { ...get('blink'), wires: [] }],
    ['a fault is there already', apply(night, mistakes(night).find(m => m.kind === 'turned')!.edits)],
    ['the code has a mistake', text(night, 'delay(100);', 'delay(100)')],
  ])('%s', async (_, p) => { expect(await hide(p, { level: 'easy', seed: 1 }, tools)).toEqual({ ok: false, why: SAY.first }) })
})

describe('every change can be taken back', () => {
  for (const e of EXAMPLES.filter(e => !anyPython(e.project))) it(e.id, () => { const all = mistakes(e.project); expect(all.length).toBeGreaterThan(5); for (const m of all) { const b = apply(e.project, m.edits); expect(b).not.toEqual(e.project); expect(apply(b, reverse(m.edits))).toEqual(e.project) } })
})

describe('any correct repair counts', () => {
  it('night light', async () => {
    const p = get('night-light'), o = await study(p)
    const ground = moveWireEnd(p, PARTS, 'w1', 'from', 'uno:GND.3'), hole = moveWireEnd(p, PARTS, 'w4', 'to', 'bb1:i15'); if (!ground.ok || !hole.ok) throw new Error('moved')
    expect(await same(ground.project, o)).toBe(true); expect(await same(hole.project, o)).toBe(true)
    expect(await same(text(p, 'delay(100)', 'delay(95)'), o)).toBe(true)
    const pin = moveWireEnd(p, PARTS, 'w4', 'from', 'uno:10'); if (!pin.ok) throw new Error(pin.why)
    expect(await same(pin.project, o)).toBe(false); expect(await same(text(pin.project, 'LAMP = 9', 'LAMP = 10'), o)).toBe(true)
  })
  it('traffic lights: the order matters, the start does not', async () => {
    const p = get('traffic-lights'), o = await study(p)
    expect(await same(text(text(p, 'RED = 11', 'RED = 9'), 'GREEN = 9', 'GREEN = 11'), o)).toBe(false)
    expect(await same(text(text(p, 'YELLOW = 10', 'YELLOW = 9'), 'GREEN = 9', 'GREEN = 10'), o)).toBe(false)
  })
  it('taking the lamp away is no repair', async () => { const p = get('blink'), o = await study(p); expect(await same(remove(p, PARTS, ['led1']), o)).toBe(false); expect(await same(text(p, 'delay(500);\n  digitalWrite(LED, LOW);\n  delay(500);', 'delay(500);\n  digitalWrite(LED, LOW);\n  delay(480);'), o)).toBe(true) })
})
it('the same seed hides the same fault', async () => { const p = get('dimmer'), o = await study(p), [a, b] = [await hide(p, { level: 'hard', seed: 9, original: o }, tools), await hide(p, { level: 'hard', seed: 9, original: o }, tools)]; expect(a.ok && a.broken).toEqual(b.ok && b.broken) })
