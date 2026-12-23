import { describe, expect, it } from 'vitest'
import { PARTS } from '../../src/parts'
import { inspect } from '../../src/sim/faults'
import { LESSONS } from '../../src/lessons/data'
import { built } from '../lessons/walk'

describe('correct lesson circuits', () => {
  for (const l of LESSONS) it(`${l.id} has no mistakes in its wiring`, () => { expect(inspect(built(l), PARTS)).toEqual([]) })
})
