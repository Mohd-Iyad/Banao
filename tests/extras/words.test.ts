import { expect, it } from 'vitest'
import { mistakes } from '../../src/extras/mistakes'
import { CIRCUITS } from './hunts'

it('hints and answers use names that are printed on the parts', () => {
  for (const [name, p] of Object.entries(CIRCUITS)) for (const m of mistakes(p)) for (const h of [...m.hints, m.answer]) expect(h.say, name).not.toMatch(/\b[tb][pn]\d+\b|undefined|the the |\b(uno|bb1|led1):/)
})
