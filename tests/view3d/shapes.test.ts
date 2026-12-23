import { describe, expect, it } from 'vitest'
import { between, fit, hold, OPENING, type Look, pan, type Spot, TILT, toScreen, toTable, zoomAt } from '../../src/view3d/camera'
import { leadPath, mesh, WIRE, wireTubes } from '../../src/view3d/tubes'
import { Heights, wayOf } from '../../src/view3d/ways'

const corners: Spot[] = [[0, 0, 0], [33, 0, 0], [0, 48, 0], [33, 48, 0], [0, 25, 3], [33, 48, 5]], limits = { x0: 0, y0: 0, x1: 33, y1: 48, k: 12 }
describe('looking', () => {
  const look = fit(corners, 700, 600)
  it('opens from the side, the same way round as the wiring view, with everything in sight', () => {
    expect(look).toMatchObject(OPENING)
    for (const c of corners) { const [x, y] = toScreen(c, look, 700, 600); expect(x).toBeGreaterThan(30); expect(x).toBeLessThan(670); expect(y).toBeGreaterThan(50); expect(y).toBeLessThan(550) }
    const a = toScreen([5, 5, 0], look, 700, 600), right = toScreen([9, 5, 0], look, 700, 600), near = toScreen([5, 9, 0], look, 700, 600), up = toScreen([5, 5, 4], look, 700, 600)
    expect(right[0]).toBeGreaterThan(a[0]); expect(near[1]).toBeGreaterThan(a[1]); expect(up[1]).toBeLessThan(a[1])
  })
  it('finds the table point under a pixel, at any height', () => {
    for (const p of [[3, 4, 0], [20, 40, 3.3]] as Spot[]) { const s = toScreen(p, look, 700, 600), t = toTable(...s, look, 700, 600, p[2]); expect(t[0]).toBeCloseTo(p[0], 6); expect(t[1]).toBeCloseTo(p[1], 6) }
  })
  it('zooms towards the pointer', () => {
    const p = toTable(300, 250, look, 700, 600), z = zoomAt(look, 1.5, 300, 250, 700, 600, limits), s = toScreen([...p, 0], z, 700, 600)
    expect(z.k).toBeCloseTo(look.k * 1.5); expect(s[0]).toBeCloseTo(300, 4); expect(s[1]).toBeCloseTo(250, 4)
  })
  it('never lets anybody get lost', () => {
    let l: Look = look; for (let i = 0; i < 50; i++) l = pan(zoomAt(hold({ ...l, tilt: l.tilt - 9, turn: l.turn + 50 }, limits), 3, 0, 0, 700, 600, limits), 500, 300, 700, 600, limits)
    expect(l.tilt).toBe(TILT.min); expect(l.k).toBeLessThanOrEqual(72); expect(l.x).toBeGreaterThanOrEqual(0); expect(l.x).toBeLessThanOrEqual(33); expect(l.y).toBeGreaterThanOrEqual(0); expect(l.y).toBeLessThanOrEqual(48); expect(Math.abs(l.turn)).toBeLessThanOrEqual(180)
  })
  it('turns the short way round', () => { expect(between({ ...look, turn: 170 }, { ...look, turn: -170 }, .5).turn).toBeCloseTo(180) })
  it('copes with an empty table', () => { expect(Object.values(fit([], 700, 600)).every(Number.isFinite)).toBe(true) })
})

const wirePath = (a: Spot, b: Spot, bends: [number, number][]) => wayOf(new Heights({ x0: 0, y0: 0, x1: 40, y1: 40 }), a, b, bends, [])
describe('wires', () => {
  const a: Spot = [16, 20, 3], b: Spot = [5, 31, 3.35], bends: [number, number][][] = [[], [[20, 25]], [[34, 4], [34, 26]], [[16, 20], [16, 20], [5, 31]]]
  it.each(bends.map(x => [x]))('start and end straight above their pins, through %j', way => {
    const p = wirePath(a, b, way)
    expect(p[0]).toEqual([a[0], a[1], a[2] + WIRE.sleeve]); const e = p[p.length - 1]; expect(e[0]).toBeCloseTo(b[0]); expect(e[1]).toBeCloseTo(b[1]); expect(e[2]).toBeCloseTo(b[2] + WIRE.sleeve)
    expect(p.flat().every(Number.isFinite)).toBe(true); expect(Math.max(...p.map(q => q[2]))).toBeGreaterThan(5); expect(Math.min(...p.map(q => q[2]))).toBeGreaterThan(3.9)
  })
  it('go near the bends a person made', () => { const p = wirePath(a, b, [[34, 4], [34, 26]]); expect(Math.min(...p.map(q => Math.hypot(q[0] - 34, q[1] - 4)))).toBeLessThan(2) })
  it('can join two neighbouring holes, or one pin to itself', () => { for (const to of [[17, 20, 3], a] as Spot[]) expect(wirePath(a, to, []).flat().every(Number.isFinite)).toBe(true) })
  it('are solid from outside', () => {
    const m = mesh(wireTubes(wirePath(a, b, []), '#21886E', false)), at = (i: number, from: Float32Array) => [from[i * 3], from[i * 3 + 1], from[i * 3 + 2]]; let wrong = 0
    for (let t = 0; t < m.index.length; t += 3) {
      const [p, q, r] = [0, 1, 2].map(k => at(m.index[t + k], m.position)), n = at(m.index[t], m.normal), u = q.map((v, i) => v - p[i]), v = r.map((w, i) => w - p[i])
      if ((u[1] * v[2] - u[2] * v[1]) * n[0] + (u[2] * v[0] - u[0] * v[2]) * n[1] + (u[0] * v[1] - u[1] * v[0]) * n[2] < -1e-6) wrong++
    }
    expect(wrong).toBe(0); expect(m.normal.every(Number.isFinite)).toBe(true)
  })
})
it('leads reach both holes at any distance', () => { for (const span of [.5, 1, 5, 20]) { const p = leadPath(span, 1, .6); expect(p[0]).toEqual([0, 0, -.6]); expect(p[p.length - 1]).toEqual([span, 0, -.6]); for (let i = 1; i < p.length; i++) expect(p[i][0]).toBeGreaterThanOrEqual(p[i - 1][0] - 1e-9) } })
