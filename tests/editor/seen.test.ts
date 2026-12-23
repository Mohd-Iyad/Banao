import { describe, expect, it } from 'vitest'
import { aheadOf, CM, createTouch, homeFor, R, reads, seenFrom, sensorsIn, zoneOf } from '../../src/editor/seen'
import { routeAll } from '../../src/editor/route'
import { boxOf, overlap } from '../../src/editor/shape'
import { EXAMPLES } from '../../src/extras/examples'
import { guardDog } from '../../src/lessons/data/c1-guard-dog'
import type { Part, Pt, Rot } from '../../src/model/types'
import { PARTS } from '../../src/parts'
import { make } from './fakes'

const loose = (type: string, rot: Rot = 0): Part => ({ id: 's1', type, at: [40, 40], rot }), TURNS: Rot[] = [0, 90, 180, 270]
const see = (type: string, rot: Rot, ahead: number, side = 0) => { const s = loose(type, rot), p = make([s]); return reads(p, PARTS, s, aheadOf(p, PARTS, s, ahead, side)) }

describe('what a sensor sees', () => {
  it('looks away from its legs, however it is turned', () => {
    const at = (rot: Rot): Pt => { const s = loose('ir', rot), p = make([s]), a = aheadOf(p, PARTS, s, 10); return [Math.sign(Math.round(a[0] - 40)), Math.sign(Math.round(a[1] - 40))] }
    // The legs are at 40, 40. The middle of the face is one step to the side of the first leg.
    expect(at(0)[1]).toBe(-1); expect(at(90)[0]).toBe(1); expect(at(180)[1]).toBe(1); expect(at(270)[0]).toBe(-1)
  })
  it.each(TURNS)('going there and looking back gives the same place, turned %i', rot => {
    for (const type of ['ir', 'pir', 'hcsr04']) { const s = loose(type, rot), p = make([s]), q = seenFrom(p, PARTS, s, aheadOf(p, PARTS, s, 6, -2)); expect(q.ahead).toBeCloseTo(6); expect(q.side).toBeCloseTo(-2) }
  })
  it.each(TURNS)('infrared: only close in front, turned %i', rot => {
    expect(see('ir', rot, 3)).toBe(true); expect(see('ir', rot, 5.4)).toBe(true)
    expect(see('ir', rot, 5.6)).toBe(false); expect(see('ir', rot, 3, 6)).toBe(false); expect(see('ir', rot, -3)).toBe(false)
  })
  it.each(TURNS)('distance: centimetres from the face to the front of the thing, turned %i', rot => {
    expect(see('hcsr04', rot, R + 5)).toBe(5 * CM); expect(see('hcsr04', rot, R + 1)).toBe(CM); expect(see('hcsr04', rot, R)).toBe(2); expect(see('hcsr04', rot, R + 20)).toBe(400)
    for (const gone of [see('hcsr04', rot, R + 20.5), see('hcsr04', rot, 5, 12), see('hcsr04', rot, 5, -12), see('hcsr04', rot, -2)]) expect(gone).toBe(0)
  })
  it.each(TURNS)('motion: a wide view, turned %i', rot => { expect(see('pir', rot, 8, 7)).toBe(true); expect(see('pir', rot, 1, 7)).toBe(false); expect(see('pir', rot, 14)).toBe(false) })
  it('works for a sensor that is plugged into a turned breadboard place', () => {
    const p = guardDog.start, s = p.parts.find(x => x.type === 'ir')!, b = boxOf(p, PARTS, s), at = aheadOf(p, PARTS, s, 3)
    expect(at[0] > b.x1 || at[0] < b.x0 || at[1] > b.y1 || at[1] < b.y0).toBe(true); expect(reads(p, PARTS, s, at)).toBe(true)
  })
  it('the shown area is where it sees', () => {
    for (const type of ['ir', 'pir', 'hcsr04']) { const s = loose(type, 90), p = make([s]), z = zoneOf(p, PARTS, s).map(q => seenFrom(p, PARTS, s, q)); expect(z[0].ahead).toBeCloseTo(0); expect(z[1].side).toBeLessThan(z[0].side); expect(z[1].side).toBeCloseTo(-z[2].side) }
  })
})

describe('where it stands at first', () => {
  const all = [...EXAMPLES.map(e => [e.id, e.project] as const), ['guard-dog', guardDog.start] as const].filter(([, p]) => sensorsIn(p).length)
  it('there are circuits to try', () => { expect(all.length).toBeGreaterThan(2) })
  it.each(all)('%s: on no part and in front of no sensor', (_, p) => {
    const at = homeFor(p, PARTS, routeAll(p, PARTS)), box = { x0: at[0] - R, y0: at[1] - R, x1: at[0] + R, y1: at[1] + R }
    for (const x of p.parts) expect(overlap(boxOf(p, PARTS, x), box), x.id).toBe(false)
    for (const s of sensorsIn(p)) expect(reads(p, PARTS, s, at)).toBe(s.type === 'hcsr04' ? 0 : false)
  })
  it.each(TURNS)('one loose sensor turned %i', rot => { const s = loose('hcsr04', rot), p = make([s]); expect(reads(p, PARTS, s, homeFor(p, PARTS, new Map()))).toBe(0) })
})

describe('working the controls', () => {
  const setup = (start: Record<string, number | boolean>) => { const v = { ...start }, log: string[] = []; return { v, log, t: createTouch(n => v[n], (n, x) => { v[n] = x; log.push(`${n}=${x}`) }) } }
  it('writes nothing until a sensor sees it, and then only what changed', () => {
    const { t, log } = setup({ 'a.cm': 50, 'b.near': false })
    t.see('a.cm', 0); t.see('b.near', false); expect(log).toEqual([])
    t.see('a.cm', 30); t.see('a.cm', 30); t.see('b.near', true); t.see('b.near', true); t.see('b.near', false); t.see('a.cm', 0)
    expect(log).toEqual(['a.cm=30', 'b.near=true', 'b.near=false', 'a.cm=0'])
  })
  it('leaves the person\'s slider alone until the thing moves again', () => {
    const { t, v } = setup({ 'a.cm': 50 }); t.see('a.cm', 30); v['a.cm'] = 200; t.see('a.cm', 30); expect(v['a.cm']).toBe(200); t.see('a.cm', 40); expect(v['a.cm']).toBe(40); t.end(); expect(v['a.cm']).toBe(200)
  })
  it('does not switch off what the person switched on', () => {
    const { t, v } = setup({ 'b.near': true }); t.see('b.near', true); t.see('b.near', false); expect(v['b.near']).toBe(true); t.end(); expect(v['b.near']).toBe(true)
  })
  it('puts back what it had set when it goes, but not what the person changed since', () => {
    const { t, v } = setup({ 'a.cm': 50, 'b.near': false, 'c.cm': 70 }); t.see('a.cm', 30); t.see('b.near', true); t.see('c.cm', 10); v['c.cm'] = 99; t.end(); expect(v).toEqual({ 'a.cm': 50, 'b.near': false, 'c.cm': 99 })
    t.end(); expect(v['a.cm']).toBe(50)
  })
})
