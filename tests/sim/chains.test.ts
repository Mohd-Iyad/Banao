// Many gates in a row: a change has to reach the last one. Rings that never rest are reported, not guessed.
import { expect, test } from 'vitest'
import { circuit, createWorld, kinds, run } from './kit'

const on = { 's.on': true, 's.volts': 5, 's.limit': 3 }, power = (...c: string[]) => c.flatMap(x => [`s:+ - ${x}:VCC`, `s:- - ${x}:GND`])
type W = ReturnType<typeof createWorld>
/** 1 or 0 at a pin right now */
const bit = (w: W, pin: string) => { const c = (w as unknown as { circuit: { v: Float64Array; nodeOf(g: number): number; nets: { of(r: string): number } } }).circuit; return +(c.v[c.nodeOf(c.nets.of(pin))] > 2.5) }

function chain(gates: number) {
  const parts: Parameters<typeof circuit>[0] = { s: 'supply', b: 'switch', z: ['resistor', { ohms: 10_000 }] }, wires = ['b:1 - s:+', 'b:3 - s:-', 'z:2 - s:-']; let end = 'b:2'
  for (let i = 0; i < gates; i++) { const c = `c${Math.floor(i / 6)}`, g = i % 6 + 1; if (!parts[c]) { parts[c] = 'hc04'; wires.push(...power(c)) } wires.push(`${end} - ${c}:${g}A`); end = `${c}:${g}Y` }
  return { w: createWorld(circuit(parts, [...wires, `${end} - z:1`]), null, { controls: on }), end }
}
test.each([1, 2, 6, 12, 13, 18, 30, 61, 120])('%i NOT gates in a row', n => {
  const { w, end } = chain(n); run(w, 0.01)
  for (let i = 0; i < 8; i++) { w.control('b', 'right', i % 2 === 0); run(w, 0.005); expect(bit(w, end)).toBe(bit(w, 'b:2') ^ n % 2) }
  expect(kinds({ faults: w.faults() })).toEqual([])
})
test('a ring of three NOT gates is reported, and stops being reported when it is opened', () => {
  const ring = [...power('c'), 'c:1Y - c:2A', 'c:2Y - c:3A'], w = createWorld(circuit({ s: 'supply', c: 'hc04' }, [...ring, 'c:3Y - c:1A']), null, { controls: on }); run(w, 0.05)
  expect(w.faults()).toMatchObject([{ kind: 'never-rests', at: { part: 'c' } }]); expect(w.stuck).toBe(false)
  const open = createWorld(circuit({ s: 'supply', c: 'hc04' }, ring), null, { controls: on }); run(open, 0.05); expect(kinds({ faults: open.faults() })).not.toContain('never-rests')
})
test('a ring of two holds what it has', () => { const w = createWorld(circuit({ s: 'supply', c: 'hc04' }, [...power('c'), 'c:1Y - c:2A', 'c:2Y - c:1A']), null, { controls: on }); run(w, 0.05); expect(kinds({ faults: w.faults() })).toEqual([]); expect(bit(w, 'c:1Y')).not.toBe(bit(w, 'c:2Y')) })
test('a latch from NAND gates sets, resets and remembers', () => {
  const w = createWorld(circuit({ s: 'supply', a: 'hc00', set: 'button', reset: 'button', r1: ['resistor', { ohms: 10_000 }], r2: ['resistor', { ohms: 10_000 }] }, [...power('a'), 'r1:1 - s:+', 'r1:2 - a:1A', 'r2:1 - s:+', 'r2:2 - a:2B', 'a:1Y - a:2A', 'a:2Y - a:1B', 'set:1a - a:1A', 'set:2a - s:-', 'reset:1a - a:2B', 'reset:2a - s:-']), null, { controls: on })
  for (const b of ['set', 'reset', 'reset', 'set', 'set']) { w.control(b, 'down', true); run(w, 0.01); w.control(b, 'down', false); run(w, 0.02); expect([bit(w, 'a:1Y'), bit(w, 'a:2Y')]).toEqual(b === 'set' ? [1, 0] : [0, 1]) }
})
