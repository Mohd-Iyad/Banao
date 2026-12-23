import { describe, expect, it } from 'vitest'
import { clock, statusOf } from '../../src/app/status'
import { wirePaths } from '../../src/lessons/wire'

const ready = { phase: 'ready' } as const, f = (t: number, speed = 1, line: number | null = null) => ({ t, speed, line })
describe('the words beside Run', () => {
  it('says what is happening', () => {
    expect(statusOf('stopped', ready, null, 1, false, false, null).text).toBe('Ready')
    expect(statusOf('stopped', ready, f(3), 1, false, true, null).text).toBe('Stopped')
    expect(statusOf('compiling', { phase: 'loading', loaded: 40, total: 100 }, null, 1, false, false, null).text).toBe('Getting the compiler ready 40%')
    expect(statusOf('running', ready, f(12.9), 1, false, true, null).text).toBe('Running 0:12')
    expect(statusOf('running', ready, f(12.9, 0.42), 1, true, true, null)).toEqual({ tone: 'slow', text: 'Running at 0.4x speed' })
    expect(statusOf('running', ready, f(1, 0, 10), 'line', false, true, null).text).toBe('Waiting at line 10')
  })
  it('never says 100% before the compiler is there', () => { expect(statusOf('compiling', { phase: 'loading', loaded: 100, total: 100 }, null, 1, false, false, null).text).toContain('99%') })
  it('names the step after Run, and the line with a mistake', () => {
    expect(statusOf('compiling', ready, null, 1, false, false, null, { stage: 'build' })).toEqual({ tone: 'busy', text: 'Checking and building' })
    expect(statusOf('stopped', ready, null, 1, false, false, null, { stage: 'build', wrong: { line: 4, text: 'Found a mistake on line 4' } })).toEqual({ tone: 'bad', text: 'Found a mistake on line 4' })
  })
  it('shows minutes', () => { expect(clock(75)).toBe('1:15') })
})
describe('the wire between the lesson cards', () => {
  it('is straight in a row and goes round to the next row', () => {
    const c = [{ l: 0, r: 100, y: 50, b: 100 }, { l: 140, r: 240, y: 50, b: 100 }, { l: 0, r: 100, y: 190, b: 240 }], w = wirePaths(c)
    expect(w).toHaveLength(2); expect(w[0].d).toBe('M100 50H140'); expect(w[1].d).toMatch(/^M240 50H246Q258 50 258 62V.*H0$/)
  })
})
