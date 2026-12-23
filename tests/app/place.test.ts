import { describe, expect, it } from 'vitest'
import { keepWhole, type Box, cross, placeLabel, wrap } from '../../src/guide/place'

const screen: Box = { x: 0, y: 0, w: 1366, h: 768 }, size = { w: 140, h: 38 }
const inside = (b: Box) => b.x >= 8 && b.y >= 8 && b.x + b.w <= 1358 && b.y + b.h <= 760

describe('placing the label', () => {
  it('goes below a pin in the middle, centred, without touching the ring', () => {
    const ring = { x: 600, y: 400, w: 24, h: 24 }, r = placeLabel(ring, size, screen, [], ['below', 'above'])
    expect(r.side).toBe('below'); expect(r.x + size.w / 2).toBe(612); expect(cross({ ...r, ...size }, ring)).toBe(0)
  })
  it('goes above when there is no room below', () => { expect(placeLabel({ x: 600, y: 730, w: 24, h: 24 }, size, screen, [], ['below', 'above']).side).toBe('above') })
  it('stays on the screen and off the target, wherever the target is', () => {
    for (let x = 0; x < 1366; x += 97) for (let y = 0; y < 768; y += 61) {
      const ring = { x, y, w: 30, h: 30 }, r = placeLabel(ring, size, screen, [], ['below', 'above', 'left', 'right']), b = { ...r, ...size }
      expect(inside(b), `${x},${y}`).toBe(true); expect(cross(b, ring), `${x},${y}`).toBe(0)
    }
  })
  it('never covers an answer button when there is another place', () => {
    const ring = { x: 300, y: 300, w: 60, h: 30 }, avoid = [{ x: 200, y: 340, w: 260, h: 120 }, { x: 200, y: 200, w: 260, h: 90 }]
    const b = { ...placeLabel(ring, size, screen, avoid, ['below', 'above', 'left', 'right']), ...size }
    for (const a of avoid) expect(cross(b, a)).toBe(0)
  })
  it('slides along the side before giving up on it', () => {
    const r = placeLabel({ x: 600, y: 400, w: 24, h: 24 }, size, screen, [{ x: 640, y: 420, w: 200, h: 60 }], ['below'])
    expect(r.side).toBe('below'); expect(cross({ ...r, ...size }, { x: 640, y: 420, w: 200, h: 60 })).toBe(0)
  })
  it('the arrow always points at the target', () => {
    const r = placeLabel({ x: 2, y: 300, w: 20, h: 20 }, size, screen, [], ['below']); expect(r.x + r.arrow).toBeCloseTo(20, -1)
  })
})

describe('long labels', () => {
  const width = (s: string) => s.length * 8
  it('wrap at words', () => { expect(wrap('Click this end of the wire to pick it up', 200, width)).toEqual(['Click this end of the', 'wire to pick it up']) })
  it('short ones stay on one line', () => { expect(wrap('Click Run', 200, width)).toEqual(['Click Run']) })
})
describe('rings', () => {
  it('stay whole when their target touches the edge of the screen', () => {
    expect(keepWhole({ x: 1000, y: 700, w: 369, h: 80 }, { x: 0, y: 0, w: 1366, h: 768 })).toEqual({ x: 1000, y: 700, w: 361, h: 63 })
    expect(keepWhole({ x: -4, y: 100, w: 50, h: 20 }, { x: 0, y: 0, w: 1366, h: 768 })).toEqual({ x: 5, y: 100, w: 41, h: 20 })
  })
})
