import { describe, expect, it } from 'vitest'
import codes from '../../src/organise/codes.json'
import { fingerprint, HOURS, LETTERS, look, pretty, running, tidy } from '../../src/organise/access'

describe('codes for the organiser page', () => {
  it('a code may be typed with small letters, spaces or no dash', async () => {
    const print = await fingerprint('ABCDE-23456'); expect(print).toMatch(/^[0-9a-f]{40}$/)
    for (const c of ['abcde23456', ' abcde 23456 ', 'ABCDE - 23456']) expect(await fingerprint(c), c).toBe(print)
    expect(await fingerprint('ABCDE-23457')).not.toBe(print); expect(pretty(tidy('abcde23456'))).toBe('ABCDE-23456')
  })
  it('works through its last day and not after it', () => {
    const list = [{ print: 'a', until: '2027-01-30' }, { print: 'b' }]
    expect([look('a', list, '2027-01-30'), look('a', list, '2027-01-31'), look('b', list, '2099-01-01'), look('c', list), look('', list)]).toEqual(['yes', 'over', 'yes', 'no', 'no'])
  })
  it('stays open for ten hours, and closes at once when the code is stopped', () => {
    const h = 3_600_000, s = { print: 'b', ends: HOURS * h }, list = [{ print: 'b' }]
    expect(HOURS).toBe(10); expect([running(s, 0, list), running(s, 10 * h - 1, list), running(s, 10 * h, list), running(s, 0, []), running(null, 0, list)]).toEqual([true, true, false, false, false])
    expect(running({ print: 'b', ends: 999 * h }, 0, list), 'a longer time written by hand').toBe(false)
  })
  it('has no letters that look alike', () => { expect(LETTERS).not.toMatch(/[01OILUV]/); expect(new Set(LETTERS).size).toBe(LETTERS.length) })
  it('the list holds fingerprints only, never a code', () => { for (const c of codes as { print: string }[]) expect(c.print).toMatch(/^[0-9a-f]{40}$/) })
})
