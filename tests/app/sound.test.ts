import { expect, test } from 'vitest'
import { notes } from '../../src/app/sound'

test('only buzzers that people can hear are played', () => {
  const parts = { a: { hz: 440, loud: 1 }, b: { hz: 0, loud: 0 }, c: { hz: 30000, loud: 1 }, d: { hz: 5, loud: 1 }, e: { hz: 2300, loud: 3 } }
  expect(notes(['a', 'b', 'c', 'd', 'e', 'gone'], parts)).toEqual([{ id: 'a', hz: 440, loud: 1 }, { id: 'e', hz: 2300, loud: 1 }])
})
