import { expect, it } from 'vitest'
import { wayOut } from '../../src/editor/shape'
import { bb, DEFS as D, led, make, res, uno } from './fakes'

it('a meter tip lies outside the part, away from the pin names, also when the part is turned', () => {
  const p = make([uno, bb, led, res])
  expect(wayOut(p, D, 'uno:13')).toBe(0); expect(wayOut(p, D, 'uno:GND.1')).toBe(180); expect(wayOut(p, D, 'uno:A0')).toBe(180)
  expect(wayOut(make([{ ...uno, rot: 90 }]), D, 'uno:GND.1')).toBe(270)
  for (const r of ['bb1:a10', 'r1:1', 'gone:1']) expect(wayOut(p, D, r)).toBe(0)
})
