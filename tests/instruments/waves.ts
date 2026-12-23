import type { ScopeTrace } from '../../src/sim/protocol'
/** What the simulation would send for this wave: the lowest and highest volts in each column */
export function trace(f: (t: number) => number, secPerDiv: number, more: { n?: number; start?: number; b?: (t: number) => number; triggered?: boolean } = {}): ScopeTrace {
  const n = more.n ?? 500, wide = secPerDiv * 10, fine = 64, make = (g: (t: number) => number) => {
    const lo = new Float32Array(n), hi = new Float32Array(n)
    for (let i = 0; i < n; i++) { let a = Infinity, b = -Infinity; for (let k = 0; k <= fine; k++) { const v = g((more.start ?? 0) + (i + k / fine) * wide / n); if (v < a) a = v; if (v > b) b = v } lo[i] = a; hi[i] = b }
    return [lo, hi]
  }
  const all = [make(f), make(more.b ?? (() => 0))]
  return { n, lo: all.map(x => x[0]), hi: all.map(x => x[1]), triggered: more.triggered ?? true, held: false }
}
export const pwm = (hz: number, duty: number, high = 5, shift = 0) => (t: number) => { const x = (t + shift) * hz; return x - Math.floor(x) < duty ? high : 0 }
export const sine = (hz: number, size: number, middle: number) => (t: number) => middle + size * Math.sin(2 * Math.PI * hz * t)
