import { expect } from 'vitest'
import type { Bjt, Capacitor, CircuitEngine, Diode, Inductor, Mosfet, OpAmp, Resistor, Source } from '../../src/sim/circuit/types'

/** Within 5% or 20 mV, whichever is larger (design.md section 10) */
export function near(got: number, want: number, share = 0.05, least = 0.02): void {
  const allowed = Math.max(Math.abs(want) * share, least)
  if (!(Math.abs(got - want) <= allowed)) expect.fail(`got ${got}, expected ${want} within ${allowed}`)
}

export interface Parts {
  resistors: Resistor[]; sources: Source[]; diodes: Diode[]; bjts: Bjt[]; mosfets: Mosfet[]; opamps: OpAmp[]
  caps: (Capacitor & { amps?: number })[]; coils: (Inductor & { leak?: number })[]
}
export const noParts = (): Parts => ({ resistors: [], sources: [], diodes: [], bjts: [], mosfets: [], opamps: [], caps: [], coils: [] })

/** Largest current left over at any node, relative to the traffic there. Uses only volts and the amps each part reports. */
export function leftover(e: CircuitEngine, nodes: number, p: Parts): number {
  const sum = new Float64Array(nodes + 1), traffic = new Float64Array(nodes + 1), rounding = new Float64Array(nodes + 1)
  const flow = (a: number, b: number, i: number) => {
    sum[a] -= i; sum[b] += i; traffic[a] += Math.abs(i); traffic[b] += Math.abs(i)
  }
  for (const r of p.resistors) {
    const ohms = Math.max(r.ohms, 1e-6), va = e.volts(r.a), vb = e.volts(r.b)
    flow(r.a, r.b, (va - vb) / ohms)
    // The last digit of the volts is worth this many amps through a "0 ohm" part
    const last = 1e-15 * Math.max(Math.abs(va), Math.abs(vb)) / ohms
    rounding[r.a] += last; rounding[r.b] += last
  }
  for (const s of p.sources) flow(s.neg, s.pos, s.amps)
  for (const d of p.diodes) flow(d.a, d.k, d.amps)
  for (const t of p.bjts) { flow(t.c, t.e, t.ic); flow(t.b, t.e, t.ib) }
  for (const t of p.mosfets) flow(t.d, t.s, t.id)
  for (const a of p.opamps) flow(a.amps > 0 ? a.vp : a.vn, a.out, a.amps)
  for (const c of p.caps) flow(c.a, c.b, c.amps!)
  for (const c of p.coils) flow(c.a, c.b, c.amps + c.leak!)
  let worst = 0
  for (let n = 1; n <= nodes; n++) {
    const left = Math.abs(sum[n] - 1e-12 * e.volts(n))
    worst = Math.max(worst, left / (1e-9 + 1e-6 * traffic[n] + rounding[n]))
  }
  return worst
}

/** Find where a rising function crosses zero. A slow, separate way to get the right answer. */
export function bisect(f: (x: number) => number, lo: number, hi: number): number {
  for (let i = 0; i < 200; i++) { const mid = (lo + hi) / 2; if (f(mid) > 0) hi = mid; else lo = mid }
  return (lo + hi) / 2
}
