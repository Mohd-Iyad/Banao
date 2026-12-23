import { describe, expect, it } from 'vitest'
import { type ExpectContext, test } from '../../src/lessons/expect'
import { createWatch } from '../../src/lessons/watch'
import type { Frame } from '../../src/sim/protocol'

const ctx = (o: Partial<ExpectContext> = {}): ExpectContext => ({ state: () => undefined, volts: () => undefined, control: () => undefined, said: '', blinks: () => 0, joined: () => false, ...o })

describe('expect', () => {
  it('compares numbers from part states', () => {
    const c = ctx({ state: (p, k) => p === 'led1' && k === 'bright' ? 0.6 : undefined })
    expect(test({ part: 'led1', key: 'bright', above: 0.5 }, c)).toBe(true)
    expect(test({ part: 'led1', key: 'bright', above: 0.5, below: 0.55 }, c)).toBe(false)
    expect(test({ part: 'led2', key: 'bright', below: 0.5 }, c)).toBe(false)
  })
  it('compares words and yes/no', () => {
    const c = ctx({ state: (_, k) => k === 'on' ? true : 'red' })
    expect(test({ part: 'a', key: 'on', is: true }, c)).toBe(true)
    expect(test({ part: 'a', key: 'color', is: 'blue' }, c)).toBe(false)
  })
  it('counts a missing on/off state as off', () => {
    expect(test({ part: 'a', key: 'broken', is: false }, ctx())).toBe(true)
    expect(test({ control: 'button1.down', is: false }, ctx())).toBe(true)
  })
  it('looks at voltage, controls, blinks and connections', () => {
    const c = ctx({ volts: () => 2.5, control: () => 0.8, blinks: () => 3, joined: (a, b) => a === 'uno:13' && b === 'bb1:a5' })
    expect(test({ ref: 'uno:A0', above: 2.4, below: 2.6 }, c)).toBe(true)
    expect(test({ control: 'pot1.turn', above: 0.9 }, c)).toBe(false)
    expect(test({ blinks: 'led1', atLeast: 3 }, c)).toBe(true)
    expect(test({ blinks: 'led1', atMost: 2 }, c)).toBe(false)
    expect(test({ joined: ['uno:13', 'bb1:a5'] }, c)).toBe(true)
    expect(test({ joined: ['uno:13', 'bb1:a5'], not: true }, c)).toBe(false)
  })
  it('finds serial text by pattern, and survives a broken pattern', () => {
    const c = ctx({ said: 'hello\n1023 (max\n' })
    expect(test({ said: '^\\d+' }, c)).toBe(true)
    expect(test({ said: 'bye', not: true }, c)).toBe(true)
    expect(test({ said: '(max' }, c)).toBe(true)
  })
  it('joins with all and any', () => {
    const yes = { said: 'a' }, no = { said: 'b' }, c = ctx({ said: 'a' })
    expect(test({ all: [yes, no] }, c)).toBe(false)
    expect(test({ any: [yes, no] }, c)).toBe(true)
  })
})

describe('watch', () => {
  const frame = (t: number, bright: number, v = 0): Frame => ({ t, speed: 1, line: null, trail: [], pins: {}, parts: { led1: { bright } }, volts: [v], wires: {}, amps: {}, serial: '', faults: [] })
  it('averages over the last 100 ms, so one short flash does not count', () => {
    const w = createWatch()
    for (let i = 0; i < 6; i++) w.add(frame(i * 0.03, i === 5 ? 1 : 0))
    expect(w.state('led1', 'bright')).toBeCloseTo(0.25, 2)
    w.add(frame(0.4, 1)); expect(w.state('led1', 'bright')).toBe(1)
  })
  it('averages volts by group', () => {
    const w = createWatch(); w.add(frame(0, 0, 2)); w.add(frame(0.03, 0, 3))
    expect(w.volts(0)).toBeCloseTo(2.5); expect(w.volts(5)).toBeUndefined()
  })
  it('counts blinks, and starts again when time goes back', () => {
    const w = createWatch()
    ;[0, 1, 0, 1, 1, 0, 1].forEach((b, i) => w.add(frame(i * 0.03, b)))
    expect(w.blinks('led1')).toBe(3)
    w.add(frame(0, 0)); expect(w.blinks('led1')).toBe(0)
  })
  it('counts a light that is on from the first moment of a run, but not one that was on before counting began', () => {
    const w = createWatch(); ;[1, 1, 0, 1].forEach((b, i) => w.add(frame(0.01 + i * 0.03, b))); expect(w.blinks('led1')).toBe(2)
    w.clear(); w.add(frame(1, 1)); expect(w.blinks('led1')).toBe(0)
  })
})
