// The oscilloscope: lowest and highest volts in each column, so a spike of a microsecond still shows
import type { ScopeSettings, ScopeTrace } from './protocol'

export const COLUMNS = 500
/** The trigger point is one tenth from the left edge */
const BEFORE = COLUMNS / 10

export class Scope {
  /** Longest time step while watching, in seconds */
  readonly step: number
  private wide: number
  private lo = [new Float32Array(COLUMNS), new Float32Array(COLUMNS)]; private hi = [new Float32Array(COLUMNS), new Float32Array(COLUMNS)]
  /** Columns since the start, and the column being filled */
  private col = 0; private at = 0; private started = false
  private last = [0, 0]; private armed = false; private hit = -1; private quiet = 0; private mean = 0
  private shown: ScopeTrace | null = null; private done = false
  constructor(readonly set: ScopeSettings) { this.wide = set.secPerDiv * 10 / COLUMNS; this.step = Math.max(this.wide * 2, 1e-6); this.open() }

  private open() { const c = this.at % COLUMNS; for (let i = 0; i < 2; i++) { this.lo[i][c] = Infinity; this.hi[i][c] = -Infinity } }
  /** Both channels went from their last volts to these, in dt seconds. dt 0 is a jump. */
  add(dt: number, a: number, b: number) {
    if (this.done) return
    const now = [a, b]
    if (!this.started) { this.last = now; this.started = true }
    const was = this.last; this.last = now
    if (dt <= 0) { this.mark(was, now); this.look(was, now); return }
    const t0 = this.col, t1 = t0 + dt / this.wide
    // A long time with nothing new only needs the last screen
    if (this.hit < 0 && t1 - t0 > 3 * COLUMNS && was[0] === a && was[1] === b) {
      const skip = Math.floor(t1 - 2 * COLUMNS); this.quiet += skip - this.at; this.col = this.at = skip; this.open(); this.add((t1 - skip) * this.wide, a, b); return
    }
    const point = (t: number) => { const f = (t - t0) / (t1 - t0); return [was[0] + (a - was[0]) * f, was[1] + (b - was[1]) * f] }
    let t = t0, p = was
    while (t < t1) {
      const end = Math.min(t1, this.at + 1), q = point(end)
      this.mark(p, q); this.look(p, q)
      if (this.done) return
      t = end; p = q
      if (end >= this.at + 1) this.next()
    }
    this.col = t1
  }
  private mark(p: number[], q: number[]) {
    const c = this.at % COLUMNS
    for (let i = 0; i < 2; i++) { const lo = Math.min(p[i], q[i]), hi = Math.max(p[i], q[i]); if (lo < this.lo[i][c]) this.lo[i][c] = lo; if (hi > this.hi[i][c]) this.hi[i][c] = hi }
  }
  private look(p: number[], q: number[]) {
    const { channel, level, edge } = this.set.trigger, s = edge === 'rise' ? 1 : -1, base = this.set.coupling[channel] === 'ac' ? this.mean : 0
    const from = (p[channel] - base - level) * s, to = (q[channel] - base - level) * s
    if (from < -0.02 || to < -0.02) this.armed = true
    if (this.hit < 0 && this.armed && to >= 0) {
      this.armed = false // also when it is too early to use, or a later moment would be marked by mistake
      if (this.at >= BEFORE) { this.hit = this.at; this.quiet = 0 }
    }
  }
  private next() {
    this.at++
    if (this.hit >= 0 && this.at >= this.hit + COLUMNS - BEFORE) {
      this.shown = this.cut(this.hit - BEFORE, true); this.hit = -1; this.armed = false
      if (this.set.trigger.mode === 'single') { this.shown.held = true; this.done = true; return }
    } else if (this.hit < 0) this.quiet++
    this.open()
  }
  /** Copy one screen that starts at this column. Columns from before the start repeat the first one. */
  private cut(from: number, triggered: boolean): ScopeTrace {
    const lo: Float32Array[] = [], hi: Float32Array[] = []; let sum = 0, n = 0
    for (let i = 0; i < 2; i++) {
      const l = new Float32Array(COLUMNS), h = new Float32Array(COLUMNS)
      for (let c = 0; c < COLUMNS; c++) { const k = from + c; if (k < 0 || !Number.isFinite(this.lo[i][k % COLUMNS])) { l[c] = h[c] = NaN } else { l[c] = this.lo[i][k % COLUMNS]; h[c] = this.hi[i][k % COLUMNS] } }
      if (i === this.set.trigger.channel || this.set.coupling[i] === 'ac') {
        let s = 0, m = 0; for (let c = 0; c < COLUMNS; c++) if (l[c] === l[c]) { s += (l[c] + h[c]) / 2; m++ }
        if (i === this.set.trigger.channel) { sum = s; n = m }
        if (this.set.coupling[i] === 'ac' && m) for (let c = 0; c < COLUMNS; c++) { l[c] -= s / m; h[c] -= s / m }
      }
      lo.push(l); hi.push(h)
    }
    if (n) this.mean = sum / n
    return { n: COLUMNS, lo, hi, triggered, held: false }
  }
  /** What to draw now. In auto mode the wave is shown even when nothing triggers. */
  trace(): ScopeTrace {
    const { mode } = this.set.trigger
    if (mode === 'auto' && this.hit < 0 && (!this.shown || this.quiet > 2 * COLUMNS || !this.shown.triggered)) return this.shown = this.cut(this.at - COLUMNS + 1, false)
    return this.shown ?? { n: COLUMNS, lo: [0, 1].map(() => new Float32Array(COLUMNS).fill(NaN)), hi: [0, 1].map(() => new Float32Array(COLUMNS).fill(NaN)), triggered: false, held: false }
  }
}
