import { describe, expect, it } from 'vitest'
import { after, circuit, createWorld, kinds, program, run } from './kit'

const lamp = (extra: Record<string, string> = {}, wires: string[] = []) => circuit({ uno: 'uno', r1: 'resistor', led1: 'led', ...extra }, ['uno:9 - r1:1', 'r1:2 - led1:A', 'led1:K - uno:GND.1', ...wires])

describe('board', () => {
  it('starts the program again after a restart', () => {
    const w = createWorld(lamp(), program('blink9')); run(w, 0.3); w.frame(); run(w, 0.05); expect(w.frame().parts.led1.bright).toBe(0); w.reset(); expect(after(w, 0.1, 0.05).parts.led1.bright).toBeGreaterThan(0.8); run(w, 0.15); w.frame(); run(w, 0.05); expect(w.frame().parts.led1.bright).toBe(0)
  })
  it('stops while RESET is held at GND, then starts from the beginning', () => {
    const w = createWorld(lamp({ b: 'button' }, ['uno:RESET - b:1a', 'b:2a - uno:GND.2']), program('on9')); expect(after(w, 0.2).parts.led1.bright).toBeGreaterThan(0.8)
    w.control('b', 'down', true); const f = after(w, 0.2); expect(f.parts.led1.bright).toBe(0); expect(f.parts.uno.on).toBe(true); w.control('b', 'down', false); expect(after(w, 0.2).parts.led1.bright).toBeGreaterThan(0.8); expect(w.faults()).toEqual([])
  })
  it('sends and receives serial text', () => { const w = createWorld(lamp(), program('echo')); run(w, 0.1); w.serial('héllo\n'); run(w, 0.2); const f = w.frame(); expect(f.serial).toBe('héllo\n'); expect(f.parts.uno).toMatchObject({ TX: 1, RX: 1, on: true }) })
  it('shows light L, and sits powered with no program', () => {
    const w = createWorld(circuit({ uno: 'uno' }, []), program('blink13')); expect(after(w, 0.5).parts.uno.L).toBe(1); expect(after(w, 1).parts.uno.L).toBe(0)
    const f = after(createWorld(lamp(), null), 0.2); expect(f.parts.uno.on).toBe(true); expect(kinds(f)).toEqual([]); expect(f.line).toBeNull()
  })
  it('reads noise on an empty analog pin, for randomSeed, without a fault', () => { const read = (seed: number) => { const w = createWorld(circuit({ uno: 'uno' }, []), program('read'), { seed }); run(w, 0.5); const f = w.frame(); expect(f.faults).toEqual([]); return f.serial }; expect(new Set(read(1).trim().split('\n')).size).toBeGreaterThan(5); expect(read(1)).not.toBe(read(2)) })
})
