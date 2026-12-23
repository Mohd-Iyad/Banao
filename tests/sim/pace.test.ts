import { describe, expect, it } from 'vitest'
import { createPace } from '../../src/sim/pace'
import type { Frame, Speed } from '../../src/sim/protocol'
import { HZ } from '../../src/sim/world'
import { circuit, createWorld, program, run } from './kit'

const lamp = circuit({ uno: 'uno', r1: 'resistor', led1: 'led' }, ['uno:9 - r1:1', 'r1:2 - led1:A', 'led1:K - uno:GND.1'])
/** A wall clock that moves 0.1 ms each time it is read, and by the waits the pace asks for */
function drive(speed: Speed, name = 'lines') {
  const w = createWorld(lamp, program(name)), frames: Frame[] = []; let now = 0
  const pace = createPace(w, true, speed, f => { frames.push(f); pace.shown() }, () => now += 0.1)
  const go = (ms: number) => { const end = now + ms; while (now < end) { const t = pace.slice(); if (t === null) return; now += t } }
  return { w, frames, pace, go, skip: (ms: number) => { now += ms } }
}

describe('lines', () => {
  it('follows every line in order in slow motion, with library time shown at the calling line', () => {
    const w = createWorld(lamp, program('lines')); w.exact = true; run(w, 0.0245); const t = w.frame().trail, i = t.indexOf(6)
    expect(t.slice(i, i + 11)).toEqual([6, 7, 8, 9, 10, 11, 6, 7, 8, 9, 10]); expect(t[0]).toBe(3); run(w, 0.001); expect([7, 9]).toContain(w.line)
  })
  it('stops at each new line', () => {
    const w = createWorld(lamp, program('lines')); w.exact = true; const seen: (number | null)[] = []
    for (let i = 0; i < 12; i++) { w.run(w.cycle + HZ, true); seen.push(w.line) }
    expect(seen.slice(0, 8)).toEqual([3, 6, 7, 8, 9, 10, 11, 6])
  })
  it('knows the line of a long delay at full speed', () => { const w = createWorld(lamp, program('blink9')); run(w, 0.1); expect(w.frame().line).toBe(6); run(w, 0.2); expect(w.frame().line).toBe(8) })
})
describe('pace', () => {
  it('keeps real time and sends 30 frames a second', () => { const d = drive(1); d.go(1000); expect(d.w.t).toBeCloseTo(1, 1); expect(d.frames.length).toBeGreaterThan(26); expect(d.frames.length).toBeLessThan(32); expect(d.frames.at(-1)!.speed).toBe(1) })
  it.each([1.5, 2] as const)('runs at %sx without following every line', s => { const d = drive(s); d.go(1000); expect(d.w.t).toBeCloseTo(s, 1); expect(d.frames.at(-1)!.speed).toBe(s); expect(d.w.exact).toBe(false) })
  it('runs ten times slower', () => { const d = drive(0.1); d.go(1000); expect(d.w.t).toBeCloseTo(0.1, 2); expect(d.frames.at(-1)!.speed).toBe(0.1) })
  it('does not catch up after a sleep', () => { const d = drive(1); d.go(200); const t = d.w.t; d.skip(60_000); d.go(50); expect(d.w.t - t).toBeLessThan(0.3) })
  it('waits for the next line', () => { const d = drive('line'); d.go(300); expect(d.frames.at(-1)!.line).toBe(3); d.pace.nextLine(); d.go(300); expect(d.frames.at(-1)!.line).toBe(6); d.go(500); expect(d.frames.at(-1)!.line).toBe(6) })
  it('does not send frames the page has not shown yet', () => { const w = createWorld(lamp, program('lines')); let n = 0, now = 0; const p = createPace(w, true, 1, () => n++, () => now += 0.1); for (let i = 0; i < 400; i++) now += p.slice()!; expect(n).toBe(1) })
})
