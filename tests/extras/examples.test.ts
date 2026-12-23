import { describe, expect, it } from 'vitest'
import { record, script } from '../../src/extras/behaviour'
import { EXAMPLES, EXAMPLE_SKETCHES } from '../../src/extras/examples'
import { boxOf, overlap } from '../../src/editor/shape'
import { refPos } from '../../src/model/geometry'
import { onlyOne } from '../../src/editor/ops'
import { PARTS } from '../../src/parts'
import { fromFile, toFile } from '../../src/save/file'
import { compile } from './proof'

it('there are twelve, with their own names', () => { expect(EXAMPLES.length).toBe(12); expect(new Set(EXAMPLES.map(e => e.id)).size).toBe(12); expect(EXAMPLE_SKETCHES.length).toBe(12) })
for (const e of EXAMPLES) describe(e.id, () => {
  const p = e.project
  it('compiles, does something and has no faults', async () => {
    const program = await compile(p.code[0].text); expect(program).not.toBeNull()
    const r = record(p, p.parts.some(x => x.type === 'uno') ? program : null, script(p)); expect(r.troubles).toEqual([]); expect(r.danger).toBe(false); expect(r.alive).toBe(true)
  })
  it('is drawn properly: every end exists, one thing per hole, nothing on top of each other', () => {
    const ends = [...p.wires.flatMap(w => [w.from, w.to]), ...p.parts.flatMap(x => Object.values(x.leads ?? {}))]
    for (const r of ends) expect(refPos(p, PARTS, r), r).not.toBeNull()
    const single = ends.filter(r => onlyOne(p, PARTS, r)); expect(new Set(single).size).toBe(single.length)
    const bases = p.parts.filter(x => PARTS[x.type].mount === 'base').map(x => boxOf(p, PARTS, x)); bases.forEach((a, i) => bases.slice(i + 1).forEach(b => expect(overlap(a, b)).toBe(false)))
  })
  it('survives being saved', () => { const r = fromFile(toFile(p)); expect(r.ok && r.project.wires).toEqual(p.wires) })
})
