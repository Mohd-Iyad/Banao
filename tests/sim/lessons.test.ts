import { describe, expect, it } from 'vitest'
import { PARTS } from '../../src/parts'
import { inspect } from '../../src/sim/faults'
import { LESSONS } from '../../src/lessons/data'
import { built } from '../lessons/walk'

describe('correct lesson circuits', () => {
  for (const l of LESSONS) {
    // The detective lessons begin with a fault that nobody tells about. There the repaired circuit must be right.
    const hidden = l.steps.find(s => s.kind === 'fix' && s.unseen), right = hidden?.kind === 'fix' ? hidden.answer.project ?? built(l) : built(l)
    it(`${l.id} has no mistakes in its wiring`, () => { expect(inspect(right, PARTS)).toEqual([]) })
  }
})
