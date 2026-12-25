import { expect, test } from 'vitest'
import { joined, notes } from '../../src/app/sound'

test('only buzzers that people can hear are played', () => {
  const parts = { a: { hz: 440, loud: 1 }, b: { hz: 0, loud: 0 }, c: { hz: 30000, loud: 1 }, d: { hz: 5, loud: 1 }, e: { hz: 2300, loud: 3 } }
  expect(notes(['a', 'b', 'c', 'd', 'e', 'gone'], parts)).toEqual([{ id: 'a', hz: 440, loud: 1 }, { id: 'e', hz: 2300, loud: 1 }])
})
test('the pieces of sound of a speaker become one piece, and another rate begins a new one', () => {
  const piece = (id: string, rate: number, ...v: number[]) => ({ id, rate, samples: Int16Array.from(v) })
  expect(joined([piece('a', 16000, 16384, -16384), piece('b', 8000, 0), piece('a', 16000), piece('a', 16000, 8192), piece('a', 44100, -32768)]).map(s => [s.id, s.rate, [...s.samples]])).toEqual([['a', 16000, [.5, -.5, .25]], ['a', 44100, [-1]], ['b', 8000, [0]]])
})
