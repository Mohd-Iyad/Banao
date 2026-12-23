// Everything the oscilloscope can say about a trace, from its lowest and highest volts in each column.
import type { ScopeSettings, ScopeTrace } from '../../sim/protocol'

export const DIVS = 10, ROWS = 8
export interface Wave {
  high: number; low: number; mean: number
  /** Cycles a second, or null when it cannot be known */
  hz: number | null
  /** Share of each cycle spent above the middle */
  duty: number | null
  /** How far off hz can be, as a share */
  rough: number
  /** Why there is no hz */
  why: 'flat' | 'slow' | 'fast' | null
}

interface Edge { at: number; up: boolean }
/** Where the wave goes through its middle, in columns. It has to go clearly past the middle to count, so noise is not counted. */
export function edges(lo: ArrayLike<number>, hi: ArrayLike<number>, n: number, middle: number, margin: number): Edge[] {
  const out: Edge[] = []; let side = 0, from = 0
  for (let i = 0; i < n; i++) {
    const top = hi[i] > middle + margin, bottom = lo[i] < middle - margin
    if (!side) { if (top !== bottom) { side = top ? 1 : -1; from = i } continue }
    const last = (hi[i - 1] + lo[i - 1]) / 2, now = (hi[i] + lo[i]) / 2
    if (side > 0 ? bottom : top) {
      // A jump inside one column shows both levels: its mean says where in the column it happened
      const whole = top && bottom, low = lo[i], high = hi[i], share = whole ? (side > 0 ? (now - low) / (high - low) : (high - now) / (high - low)) : 0
      let at = i + share
      if (!whole) { let j = i; while (j > from && (side > 0 ? (hi[j - 1] + lo[j - 1]) / 2 < middle : (hi[j - 1] + lo[j - 1]) / 2 > middle)) j--; const a = j ? (hi[j - 1] + lo[j - 1]) / 2 : last, b = (hi[j] + lo[j]) / 2; at = a === b ? j : j - 0.5 + (middle - a) / (b - a) }
      out.push({ at, up: side < 0 }); side = -side; from = i
      // Up and down again inside the same column
      if (whole && i + 1 < n && (side > 0 ? hi[i + 1] <= middle + margin && lo[i + 1] < middle - margin : lo[i + 1] >= middle - margin && hi[i + 1] > middle + margin)) { out.push({ at: at + 0.5, up: side < 0 }); side = -side }
    }
  }
  return out
}

export function measure(t: ScopeTrace, ch: number, secPerDiv: number): Wave | null {
  const lo = t.lo[ch], hi = t.hi[ch], n = t.n; if (!lo || !hi || !n) return null
  let high = -Infinity, low = Infinity, sum = 0, full = 0
  for (let i = 0; i < n; i++) { const a = lo[i], b = hi[i]; if (!Number.isFinite(a) || !Number.isFinite(b)) return null; if (b > high) high = b; if (a < low) low = a; sum += a + b }
  const mean = sum / n / 2, tall = high - low, wave: Wave = { high, low, mean, hz: null, duty: null, rough: 1, why: 'flat' }
  if (tall < 0.01) return wave
  for (let i = 0; i < n; i++) if (hi[i] - lo[i] > tall * 0.6) full++
  if (full > n * 0.5) return { ...wave, why: 'fast' }
  const e = edges(lo, hi, n, (high + low) / 2, tall * 0.15), ups = e.filter(x => x.up), downs = e.filter(x => !x.up), best = ups.length >= downs.length ? ups : downs
  if (best.length < 2) return { ...wave, why: 'slow' }
  const cycles = best.length - 1, span = best.at(-1)!.at - best[0].at; if (span / cycles < 4) return { ...wave, why: 'fast' }
  let above = 0; for (let i = 0; i < e.length - 1; i++) if (e[i].at >= best[0].at && e[i].at < best.at(-1)!.at && e[i].up) above += e[i + 1].at - e[i].at
  return { ...wave, hz: cycles / (span * secPerDiv * DIVS / n), duty: above / span, rough: 1 / span, why: null }
}

/** Column where the trigger happened: the crossing in the right direction that is nearest to where the trace is lined up */
export function triggerColumn(t: ScopeTrace, s: ScopeSettings['trigger'], near: number): number | null {
  const lo = t.lo[s.channel], hi = t.hi[s.channel]; if (!t.triggered || !lo) return null
  let best: number | null = null; const up = s.edge === 'rise'
  for (let i = 0; i < t.n; i++) {
    const before = i ? (lo[i - 1] + hi[i - 1]) / 2 : NaN, now = (lo[i] + hi[i]) / 2
    if ((up ? hi[i] >= s.level && (before < s.level || lo[i] < s.level && now >= (Number.isNaN(before) ? now : before)) : lo[i] <= s.level && (before > s.level || hi[i] > s.level && now <= (Number.isNaN(before) ? now : before))) && (best === null || Math.abs(i - near) < Math.abs(best - near))) best = i
  }
  return best
}

export const TIMES = [10e-6, 20e-6, 50e-6, 100e-6, 200e-6, 500e-6, 1e-3, 2e-3, 5e-3, 10e-3, 20e-3, 50e-3, 100e-3, 200e-3, 500e-3]
export const VOLTS = [0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10]
/** The next bigger or smaller choice */
export const stepOf = (list: number[], now: number, by: 1 | -1) => { let i = 0; for (let k = 1; k < list.length; k++) if (Math.abs(Math.log(list[k] / now)) < Math.abs(Math.log(list[i] / now))) i = k; return list[Math.min(list.length - 1, Math.max(0, i + by))] }
const atLeast = (list: number[], x: number) => list.find(v => v >= x * 0.999) ?? list.at(-1)!

/** Fit a wave on the screen: about five squares tall, with 0 V on a line */
export function fitVolts(w: Wave): { volts: number; pos: number } {
  const top = Math.max(w.high, 0), bottom = Math.min(w.low, 0), wide = Math.max(top - bottom, 0.05), volts = atLeast(VOLTS, wide / 5.5)
  return { volts, pos: Math.round(-(top + bottom) / 2 / volts) + 0 }
}
export interface AutoStep { secPerDiv: number; done: boolean }
/** One try of "Auto set": looks at the trace and says which time to try next. `tried` stops it from going round in circles. */
export function nextTime(w: Wave | null, now: number, tried: number[]): AutoStep {
  const go = (t: number): AutoStep => tried.includes(t) || t === now ? { secPerDiv: now, done: true } : { secPerDiv: t, done: false }
  if (!w) return { secPerDiv: now, done: true }
  if (w.hz) { const want = atLeast(TIMES, 3 / w.hz / DIVS); return want === now ? { secPerDiv: now, done: true } : { secPerDiv: want, done: tried.includes(want) } }
  if (w.why === 'fast') return go(TIMES.findLast(t => t <= now / 9) ?? TIMES[0])
  return now < 0.1 ? go(atLeast(TIMES, Math.min(0.1, now * 10))) : { secPerDiv: now, done: true }
}
