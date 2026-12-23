import { describe, expect, it } from 'vitest'
import { finishedCircuit } from '../../src/lessons/build'
import { LESSONS } from '../../src/lessons/data'
import { buildNets } from '../../src/model/nets'
import { PARTS } from '../../src/parts'

describe('doing the build tasks for a student', () => {
  for (const l of LESSONS) it(`joins everything ${l.id} asks for`, () => {
    const p = finishedCircuit(l), nets = buildNets(p, PARTS)
    for (const s of l.steps) if (s.kind === 'build') for (const t of s.tasks) { if (t.wire) expect(nets.joined(...t.wire)).toBe(true); if (t.part) expect(p.parts.some(x => x.id === t.part!.id)).toBe(true) }
    expect(new Set(p.wires.map(w => w.id)).size).toBe(p.wires.length)
  })
})
