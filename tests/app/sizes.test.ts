import { expect, it } from 'vitest'
import { clean, LEAST, sized } from '../../src/app/sizes'

it('stops at the smallest size, and where the circuit has nothing left to give', () => {
  expect(sized('code', 400, 50, 200)).toBe(450); expect(sized('code', 400, 900, 200)).toBe(600); expect(sized('code', 400, -900, 200)).toBe(LEAST.code); expect(sized('code', 400, 50, -80)).toBe(400)
})
it('reads kept sizes with care', () => {
  expect(clean({ code: 5, parts: 1e9, lesson: 'x', tray: NaN, other: 7, sensors: 240.4 })).toEqual({ code: LEAST.code, parts: 4000, sensors: 240 }); expect(clean(null)).toEqual({}); expect(clean('x')).toEqual({})
})
