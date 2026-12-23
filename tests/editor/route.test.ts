import { describe, expect, it } from 'vitest'
import { autoColor } from '../../src/editor/colors'
import { nearestPin, pick, pickPin } from '../../src/editor/hit'
import { bend } from '../../src/editor/ops'
import { routeAll, toLine } from '../../src/editor/route'
import { boxOf, inside } from '../../src/editor/shape'
import { bb, DEFS as D, led, make, res, uno, wire } from './fakes'

const p = make([uno, bb, led, res, { id: 'bat', type: 'battery', at: [50, 0] }], [wire('w1', 'uno:13', 'bb1:a5'), wire('w2', 'uno:5V', 'bb1:tp1'), wire('w3', 'uno:GND.1', 'bb1:tn2'), wire('w4', 'bb1:j3', 'bb1:j12')])
describe('colours', () => {
  it('uses black, red and orange for power', () => {
    expect(autoColor(p, D, 'uno:GND.2', 'bb1:a1')).toBe('black'); expect(autoColor(p, D, 'bb1:j9', 'uno:5V')).toBe('red'); expect(autoColor(p, D, 'uno:3V3', 'bb1:a1')).toBe('orange')
    expect(autoColor(p, D, 'bb1:tp9', 'bb1:a1')).toBe('red'); expect(autoColor(p, D, 'bb1:tn9', 'bb1:a1')).toBe('black')
  })
  it('follows 3.3 V through a rail', () => expect(autoColor(make([uno, bb], [wire('w', 'uno:3V3', 'bb1:tp1')]), D, 'bb1:tp5', 'bb1:a1')).toBe('orange'))
  it('gives signals the least used other colour', () => { expect(autoColor(p, D, 'uno:12', 'bb1:a1')).toBe('yellow'); expect(autoColor(make([uno, bb], [wire('a', 'uno:9', 'bb1:a1', { color: 'yellow' })]), D, 'uno:12', 'bb1:a2')).toBe('green') })
})
describe('routes', () => {
  const r = routeAll(p, D)
  it('starts and ends on the pins', () => { expect(r.get('w1')!.pts[0]).toEqual([13, 3]); expect(r.get('w1')!.pts.at(-1)).toEqual([6, 47]) })
  it('leaves the board on its near side and goes round it, not over its labels', () => {
    const box = boxOf(p, D, uno); let over = 0
    for (const { pts } of r.values()) for (let i = 1; i < pts.length; i++) for (let t = 0; t < 1; t += 0.01) if (inside(box, [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * t, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t], -1.2)) over++
    expect(over).toBe(0)
  })
  it('gives wires their own lanes', () => { const level = (id: string) => r.get(id)!.pts.filter((q, i, a) => i && a[i - 1][1] === q[1]).map(q => q[1]); expect(new Set([...level('w2'), ...level('w3')]).size).toBe(2) })
  it('keeps unchanged wires as they are', () => { const again = routeAll({ ...p, code: [] }, D, r); for (const [id, x] of r) expect(again.get(id)).toBe(x) })
  it('follows chosen corners', () => expect(routeAll(bend(p, 'w4', [[4, 32], [13, 32]]), D).get('w4')!.pts).toEqual([[4, 36], [4, 32], [13, 32], [13, 36]]))
  it('is quick with 150 wires', () => {
    const many = make([uno, bb, { ...bb, id: 'bb2', at: [40, 30] }], Array.from({ length: 150 }, (_, i) => wire(`w${i}`, i % 3 ? `bb1:${'abcdefghij'[i % 10]}${i % 30 + 1}` : `uno:${i % 7 + 7}`, `bb2:${'jihgfedcba'[i % 10]}${(i * 7) % 30 + 1}`)))
    routeAll(many, D); const t = performance.now(); routeAll(many, D); expect(performance.now() - t).toBeLessThan(120)
  })
})
describe('hit testing', () => {
  const r = routeAll(p, D)
  it('is drawn to a hole from 0.6 of a spacing away', () => {
    expect(nearestPin(p, D, [20.4, 47.35])!.ref).toBe('bb1:a19'); expect(nearestPin(p, D, [-0.65, 47])).toBeNull(); expect(pickPin(p, D, [14.5, 3.3])).toMatch(/uno:1[12]/)
  })
  it('finds a free hole, a plug, a leg and a body', () => {
    expect(pick(p, D, r, [20.2, 47], 'bb1')).toEqual({ kind: 'pin', ref: 'bb1:a19' })
    expect(pick(p, D, r, [6.1, 47.1], 'bb1')).toEqual({ kind: 'wire', id: 'w1', end: 'to' })
    expect(pick(p, D, r, [11, 44.1], 'bb1')).toEqual({ kind: 'part', id: 'led1', pin: 'A' })
    expect(pick(p, D, r, [11.5, 40], 'led1')).toEqual({ kind: 'part', id: 'led1' })
    expect(pick(p, D, r, [15, 12], 'uno')).toEqual({ kind: 'part', id: 'uno' }); expect(pick(p, D, r, [80, 80], null)).toBeNull()
  })
  it('finds a wire between holes and a loose leg', () => {
    const at = toLine(r.get('w4')!.pts, [8, 34.6]).near; expect(pick(p, D, r, at, 'bb1')).toEqual({ kind: 'wire', id: 'w4' })
    expect(pick(make([bb, { id: 'l', type: 'led', at: [60, 60] }]), D, new Map(), [60.4, 60.3], 'l')).toEqual({ kind: 'pin', ref: 'l:A' })
  })
  it('ends a wire in a hole behind a part, as in real life', () => expect(pickPin(p, D, [11.2, 40.1])).toBe('bb1:f10'))
})
