import { describe, expect, it } from 'vitest'
import { refPos } from '../../src/model/geometry'
import { buildNets } from '../../src/model/nets'
import { partOf } from '../../src/model/types'
import { addPart, addWire, bend, copy, duplicate, findRoom, moveLead, moveParts, moveWireEnd, paste, plugIn, remove, rotate, SAY, setProp } from '../../src/editor/ops'
import { bb, DEFS as D, led, make, res, uno, wire } from './fakes'

const full = () => make([uno, bb, led, res], [wire('w1', 'uno:13', 'bb1:a5'), wire('w2', 'bb1:a11', 'uno:GND.1', { color: 'black' })])
const good = <T extends { ok: boolean }>(r: T) => { if (!r.ok) throw new Error((r as any).why); return r as Extract<T, { ok: true }> }

describe('adding and moving', () => {
  it('drops a new LED with every leg in a hole', () => {
    // hole d10 is at [11, 44]; the LED's drawing is 5 by 7 with its first leg at 2, 6
    const r = good(addPart(make([bb]), D, 'led', [11.3 + 0.5, 44.2 - 2.5]))
    expect(partOf(r.project, r.id)).toEqual({ id: 'led1', type: 'led', rot: 0, leads: { A: 'bb1:d10', K: 'bb1:d11' } })
  })
  it('leaves a part loose on the table, on the grid', () => {
    const r = good(addPart(make([bb]), D, 'led', [60.3, 10.2])); const p = partOf(r.project, r.id)!
    expect(p.leads).toBeUndefined(); expect(p.at!.every(Number.isInteger)).toBe(true)
  })
  it('refuses a used hole and says why', () => {
    const m = moveParts(make([bb, led, { ...led, id: 'led2', leads: { A: 'bb1:d14', K: 'bb1:d15' } }]), D, ['led2'], [-4, 0])
    expect(m.blocked).toBe(SAY.used); expect(m.lands).toEqual(['bb1:d10', 'bb1:d11'])
  })
  it('refuses a place where only some legs reach a hole', () => {
    expect(moveParts(make([bb, led]), D, ['led1'], [20, 0]).blocked).toBe(SAY.miss)
    expect(moveParts(make([bb, led]), D, ['led1'], [0, -2]).blocked).toBe(SAY.miss)
  })
  it('takes everything plugged in along with a breadboard, and the bends of wires on it', () => {
    const p = make([bb, led], [wire('w1', 'bb1:a1', 'bb1:a9', { bends: [[5, 50]] })]), m = moveParts(p, D, ['bb1'], [3.2, -1.1])
    expect(m.blocked).toBeNull(); expect(refPos(m.project, D, 'led1:A')).toEqual([14, 43]); expect(m.project.wires[0].bends).toEqual([[8, 49]])
    expect(partOf(m.project, 'led1')).toBe(partOf(p, 'led1'))
  })
  it('does not put a board on a breadboard', () => expect(moveParts(make([uno, bb]), D, ['uno'], [0, 20]).blocked).toBe(SAY.base))
  it('leaves breadboard wires where they are and names the connections that break', () => {
    const p = full(), m = moveParts(p, D, ['led1'], [5, 0])
    expect(m.project.wires).toBe(p.wires); expect(new Set(m.breaks)).toEqual(new Set(['bb1:c10', 'bb1:a11'])); expect(m.blocked).toBeNull()
  })
  it('breaks nothing when it stays in the same group of holes', () => expect(moveParts(full(), D, ['led1'], [0, 2]).breaks).toEqual([]))
  it('keeps parts that move together joined', () => {
    const m = moveParts(full(), D, ['led1', 'r1'], [6, 0])
    expect(m.breaks.sort()).toEqual(['bb1:a11', 'bb1:a5']); expect(buildNets(m.project, D).joined('r1:2', 'led1:A')).toBe(true)
  })
  it('ignores a move that does not reach the next hole', () => expect(moveParts(full(), D, ['led1'], [0.3, 0.2]).project.parts.find(x => x.id === 'led1')!.leads).toEqual(led.leads))
  it('stretches one lead to another hole', () => {
    const m = moveLead(full(), D, 'r1', '2', [13.2, 45.1])
    expect(partOf(m.project, 'r1')!.leads).toEqual({ 1: 'bb1:c5', 2: 'bb1:c12' }); expect(m.breaks).toEqual(['bb1:d10'])
  })
  it('puts legs into named holes, one leg in each', () => {
    const p = make([bb, led, { id: 'r1', type: 'resistor', at: [50, 0], rot: 0 }])
    expect(partOf(good(plugIn(p, D, 'r1', { 1: 'bb1:c5', 2: 'bb1:c10' })).project, 'r1')!.leads).toEqual(res.leads)
    expect(plugIn(p, D, 'r1', { 1: 'bb1:c5', 2: 'bb1:d10' })).toEqual({ ok: false, why: SAY.used })
    expect(plugIn(p, D, 'r1', { 1: 'bb1:c5', 2: 'bb1:c5' })).toEqual({ ok: false, why: SAY.used })
  })
  it('keeps a part of an unknown type and can move it', () => {
    const p = make([{ id: 'x', type: 'laser', at: [40, 0], props: { a: 1 } }]), m = moveParts(p, D, ['x'], [2, 2])
    expect(m.project.parts).toEqual([{ id: 'x', type: 'laser', at: [42, 2], props: { a: 1 } }])
  })
})

describe('turning', () => {
  it('turns a plugged-in part into other holes', () => {
    const r = partOf(good(rotate(make([bb, led]), D, 'led1')).project, 'led1')!
    expect(r.rot).toBe(90); expect(r.leads).toEqual({ A: 'bb1:d10', K: 'bb1:c10' })
  })
  it('turns a breadboard with everything in it', () => {
    const r = good(rotate(make([bb, led]), D, 'bb1')).project, a = refPos(r, D, 'led1:A')!, k = refPos(r, D, 'led1:K')!, hole = refPos(r, D, 'bb1:d11')!
    expect(k).toEqual(hole); expect([k[0] - a[0], k[1] - a[1]]).toEqual([0, 1])
  })
  it('comes back after four turns', () => {
    let p = make([{ id: 'l', type: 'led', at: [10, 10], rot: 0 }, bb]); const start = refPos(p, D, 'bb1:a1')
    for (let i = 0; i < 4; i++) p = good(rotate(p, D, 'bb1')).project
    const now = refPos(p, D, 'bb1:a1')!; expect(Math.hypot(now[0] - start![0], now[1] - start![1])).toBeLessThan(2.1)
  })
  it('says so when there is no room', () => expect(rotate(make([uno, { ...bb, at: [0, 24] }]), D, 'uno')).toEqual({ ok: false, why: SAY.turn }))
})

describe('wires', () => {
  const p = make([uno, bb, led, { id: 'bat', type: 'battery', at: [50, 0] }], [wire('w1', 'uno:13', 'bb1:a5')])
  it('adds a wire', () => expect(good(addWire(p, D, 'uno:12', 'bb1:a6', [[1, 2]])).project.wires[1]).toEqual({ id: 'w2', from: 'uno:12', to: 'bb1:a6', color: 'yellow', bends: [[1, 2]] }))
  it('refuses odd ones kindly', () => {
    expect(addWire(p, D, 'bb1:a1', 'bb1:a1')).toEqual({ ok: false, why: SAY.same })
    expect(addWire(p, D, 'bb1:a5', 'uno:13')).toEqual({ ok: false, why: SAY.twice })
    expect(addWire(p, D, 'uno:13', 'bb1:a1')).toEqual({ ok: false, why: SAY.usedPin })
    expect(addWire(p, D, 'uno:12', 'bb1:d10')).toEqual({ ok: false, why: SAY.used })
    expect(addWire(p, D, 'uno:77', 'bb1:d1')).toEqual({ ok: false, why: SAY.gone })
  })
  it('lets a battery terminal hold several wires', () => { const a = good(addWire(p, D, 'bat:+', 'bb1:a1')); expect(addWire(a.project, D, 'bat:+', 'bb1:a2').ok).toBe(true) })
  it('moves one end, and a power colour follows', () => {
    const a = good(addWire(p, D, 'uno:5V', 'bb1:j1')); expect(a.project.wires[1].color).toBe('red')
    expect(good(moveWireEnd(a.project, D, a.id, 'from', 'uno:GND.1')).project.wires[1]).toMatchObject({ from: 'uno:GND.1', color: 'black' })
    expect(good(moveWireEnd(p, D, 'w1', 'from', 'uno:GND.1')).project.wires[0].color).toBe('green')
  })
  it('bends on half steps', () => expect(bend(p, 'w1', [[1.2, 3.4]]).wires[0].bends).toEqual([[1, 3.5]]))
})

describe('removing and copying', () => {
  it('leaves parts loose where they were when their breadboard goes', () => {
    const p = full(), at = refPos(p, D, 'led1:A'), q = remove(p, D, ['bb1'])
    expect(q.parts.map(x => x.id)).toEqual(['uno', 'led1', 'r1']); expect(q.wires).toEqual([]); expect(refPos(q, D, 'led1:A')).toEqual(at); expect(partOf(q, 'led1')!.leads).toBeUndefined()
  })
  it('copies parts with the wires between them', () => {
    const r = good(paste(full(), copy(full(), D, ['uno', 'bb1', 'led1'])))
    expect(r.ids).toEqual(['uno2', 'bb2', 'led2']); expect(partOf(r.project, 'led2')!.leads).toEqual({ A: 'bb2:d10', K: 'bb2:d11' }); expect(r.project.wires.slice(2).map(w => [w.id, w.from, w.to])).toEqual([['w3', 'uno2:13', 'bb2:a5'], ['w4', 'bb2:a11', 'uno2:GND.1']])
  })
  it('puts a duplicate in free holes close by', () => {
    const r = good(duplicate(full(), D, ['led1'])), leads = partOf(r.project, 'led2')!.leads!
    expect(Object.keys(leads)).toEqual(['A', 'K']); expect(new Set([...Object.values(leads), ...Object.values(led.leads!), ...Object.values(res.leads!)]).size).toBe(6)
  })
  it('finds room away from power lines and other parts, also on a full board', () => {
    const p = make([bb, { id: 'l', type: 'led', at: [12, 32], rot: 0 }]), by = findRoom(p, D, ['l'], true)!, holes = Object.values(partOf(moveParts(p, D, ['l'], by).project, 'l')!.leads!)
    expect(holes.every(h => /:[a-j]\d/.test(h))).toBe(true)
    const full = make([bb, { id: 'l', type: 'led', at: [12, 42], rot: 0 }], [...'abcdefghij'].flatMap((r, i) => Array.from({ length: 30 }, (_, c) => wire(`w${i}_${c}`, `bb1:${r}${c + 1}`, `bb1:${r}${c + 1}`)))), t = performance.now()
    findRoom(full, D, ['l'], true); expect(performance.now() - t).toBeLessThan(1500)
  })
  it('sets a value without touching the rest', () => { const p = full(), q = setProp(p, 'r1', 'ohms', 1000); expect(partOf(q, 'r1')!.props).toEqual({ ohms: 1000 }); expect(partOf(q, 'led1')).toBe(partOf(p, 'led1')) })
})
