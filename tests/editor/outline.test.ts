import { describe, expect, it } from 'vitest'
import { area, fewer, loops } from '../../src/guide/outline'

const grid = (rows: string[]) => ({ w: rows[0].length, h: rows.length, ink: new Uint8ClampedArray(rows.flatMap(r => [...r].map(c => c === '#' ? 255 : 0))) })
const trace = (rows: string[]) => { const { ink, w, h } = grid(rows); return loops(ink, w, h) }

describe('the line round a shape', () => {
  it('goes round once, half way between ink and no ink', () => {
    const [a, ...more] = trace(['......', '.####.', '.####.', '......']); expect(more).toEqual([])
    expect([Math.min(...a.map(p => p[0])), Math.max(...a.map(p => p[0])), Math.min(...a.map(p => p[1])), Math.max(...a.map(p => p[1]))]).toEqual([0.5, 4.5, 0.5, 2.5])
    expect(area(a)).toBeCloseTo(7.5)
  })
  it('tells a hole from an outside', () => {
    const all = trace(['.......', '.#####.', '.#...#.', '.#...#.', '.#####.', '.......']).map(area); expect(all).toHaveLength(2); expect(all.filter(n => n > 0)).toHaveLength(1)
  })
  it('gives each separate piece its own line, and copes with corners that touch', () => {
    expect(trace(['.......', '.##.##.', '.......'])).toHaveLength(2)
    for (const rows of [['....', '.#..', '..#.', '....'], ['....', '..#.', '.#..', '....']]) { const all = trace(rows); expect(all.every(p => p.length > 3 && area(p) > 0)).toBe(true); expect(all.flat()).toHaveLength(8) }
  })
  it('keeps corners and drops points on straight pieces', () => {
    expect(fewer([[0, 0], [1, 0], [2, 0], [2, 1], [2, 2], [1, 2], [0, 2], [0, 1]], 0.05)).toEqual([[0, 0], [2, 0], [2, 2], [0, 2]])
  })
})
