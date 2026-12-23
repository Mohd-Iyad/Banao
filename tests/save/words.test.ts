import { expect, it } from 'vitest'
import { ago } from '../../src/save/words'
import { pictureOf } from '../../src/save/picture'
import { emptyProject } from '../../src/model/types'
import { DEFS } from './defs'

const now = new Date(2026, 11, 23, 14, 0).getTime(), min = 60_000, hour = 60 * min
it.each([[10_000, 'just now'], [min, '1 minute ago'], [5 * min, '5 minutes ago'], [59 * min, '59 minutes ago'], [hour, '1 hour ago'], [3 * hour, '3 hours ago'], [20 * hour, 'yesterday'], [72 * hour, '3 days ago'], [20 * 24 * hour, '3 December'], [400 * 24 * hour, '18 November 2025'], [-5000, 'just now']])('%i ms: %s', (ms, words) => expect(ago(now - ms, now)).toBe(words))

it('draws plugged-in parts where they are, turned ones turned, and unknown ones as a box', () => {
  const p = { ...emptyProject(), parts: [{ id: 'b', type: 'breadboard', at: [10, 0] as [number, number] }, { id: 'l', type: 'led', leads: { A: 'b:a5', K: 'b:a6' } }, { id: 'u', type: 'uno', at: [0, 0] as [number, number], rot: 90 as const }, { id: 'x', type: 'laser', at: [1, 1] as [number, number] }],
    wires: [{ id: 'w', from: 'u:13', to: 'b:a1', color: 'red' as const, bends: [] }] }
  const d = pictureOf(p, DEFS)
  expect(d.parts[0].at[0]).toEqual([10, 0]); expect(d.parts[1].at[0]).toEqual([15, 0]); expect(d.parts[2].at[1]).toEqual([0, 27]); expect(d.parts[3].group).toBe('unknown'); expect(d.wires[0].at).toEqual([[0, 0], [11, 0]])
})
