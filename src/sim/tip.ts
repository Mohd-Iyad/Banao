// The logic probe: one tip on the circuit that says HIGH, LOW or changing. It looks after every step of the circuit, so a fast signal is never averaged.
import type { Line } from './logic'
import type { ProbeResult } from './protocol'

/** Below this share of the supply is LOW, above that one HIGH: 1.5 V and 3.5 V at 5 V */
export const LIMITS = { low: .3, high: .7 }
/** Faster than this, a person cannot follow HIGH and LOW any more, and the answer is "changing" */
const FAST = 1.5, SECOND = 1

export class Tip {
  /** The last sure level, or null before the first one */
  private high: boolean | null = null; private volts = 0; private limits = { low: 0, high: 0, supply: 0 }
  private now: number; private from: number; private unsure = 0
  /** How often it went HIGH, and when first and last, one entry for each frame of the last second */
  private past: { to: number; ups: number; first: number; last: number }[] = []; private bit
  constructor(private line: Line, private supply: () => number, now: number) { this.now = this.from = now; this.bit = this.empty(); this.again(); this.add(now) }
  relink(line: Line) { this.line = line }
  private empty() { return { to: 0, ups: 0, first: 0, last: 0 } }
  private again() { const s = this.supply(); this.limits = { low: s * LIMITS.low, high: s * LIMITS.high, supply: s } }
  add(now: number) {
    if (!(this.volts <= this.limits.low || this.volts >= this.limits.high)) this.unsure += now - this.now
    this.now = now; const v = this.volts = this.line.read(), { low, high } = this.limits, to = v >= high ? true : v <= low ? false : this.high
    if (to === this.high) return
    if (to && this.high !== null) { const b = this.bit; if (!b.ups++) b.first = now; b.last = now }
    this.high = to
  }
  /** What to say now. Called once for each frame. */
  take(now: number): ProbeResult {
    this.add(now); const span = now - this.from, { volts, limits: { supply } } = this
    this.past = [...this.past, { ...this.bit, to: now }].filter(b => b.to > now - SECOND); this.bit = this.empty()
    const up = this.past.filter(b => b.ups), ups = up.reduce((n, b) => n + b.ups, 0), long = ups > 1 ? up.at(-1)!.last - up[0].first : 0, hz = long > 0 ? (ups - 1) / long : null
    const between = span > 0 ? this.unsure / span > .5 : volts > this.limits.low && volts < this.limits.high
    // A signal that has stopped is still in the last second, so its last change must be near
    const busy = hz !== null && hz > FAST && now - up.at(-1)!.last < Math.max(2.5 / hz, 2 * span)
    const is = supply < 1 ? 'dead' : busy ? 'changing' : this.line.loose() ? 'loose' : between ? 'between' : volts >= this.limits.high ? 'high' : volts <= this.limits.low ? 'low' : 'between'
    this.from = now; this.unsure = 0; this.again(); return { is, hz: is === 'changing' ? hz : null, volts, supply }
  }
}
