// Keeps a running world in step with the clock on the wall: 30 frames a second, short slices, and no catching up after a pause
import type { Frame, Speed } from './protocol'
import { HZ, type World } from './world'

const FRAME_MS = 1000 / 30, HIDDEN_FRAME_MS = 500
/** Longest time without listening for messages */
const SLICE_MS = 8
/** Further behind than this, time is dropped instead of made up */
const LAG_MS = 100

export interface Pace {
  /** Work for one slice. Returns milliseconds to wait before the next one, or null if there is nothing more to do. */
  slice(): number | null
  speed(s: Speed): void
  nextLine(): void
  hidden(h: boolean): void
  /** The page is ready for another frame */
  shown(): void
}

export function createPace(w: World, hasProgram: boolean, first: Speed, send: (f: Frame) => void, clock: () => number = () => performance.now()): Pace {
  let speed = first, hidden = false, waiting = false, seeking = true, last = -Infinity
  /** Wall time and simulated time that belong together */
  let wall = clock(), sim = w.cycle, chunk = HZ / 2000
  const marks: { wall: number; sim: number }[] = []
  let reached: number = first === 'line' ? 1 : first
  const anchor = () => { wall = clock(); sim = w.cycle; marks.length = 0 }
  const lineMode = () => speed === 'line' && hasProgram
  const rate = () => typeof speed === 'number' ? speed : 1
  const set = () => { w.exact = hasProgram && (speed === 'line' || speed < 1); reached = rate(); anchor() }
  set()
  const measured = (now: number) => {
    if (lineMode()) return 1
    marks.push({ wall: now, sim: w.cycle }); while (marks.length > 2 && now - marks[0].wall > 1000) marks.shift()
    const dt = now - marks[0].wall; if (dt < 250) return reached
    const r = (w.cycle - marks[0].sim) / HZ / (dt / 1000), goal = rate()
    return reached = Math.abs(r / goal - 1) < 0.05 ? goal : r
  }
  return {
    slice() {
      const start = clock(), line = lineMode()
      if (line) { if (seeking) while (clock() - start < SLICE_MS && !w.stuck) { const from = w.cycle; w.run(from + chunk, true); if (w.cycle < from + chunk) { seeking = false; break } } }
      else {
        if (start - wall > LAG_MS && (start - wall) / 1000 * HZ * rate() + sim - w.cycle > LAG_MS / 1000 * HZ * rate()) { sim = w.cycle; wall = start - LAG_MS / 4 }
        const goal = Math.floor(sim + (start - wall) / 1000 * HZ * rate())
        while (w.cycle < goal && !w.stuck) {
          const t = clock(); if (t - start >= SLICE_MS) break
          w.run(Math.min(goal, w.cycle + chunk))
          // Look at the clock about once a millisecond, however slow the circuit is
          const took = clock() - t; chunk = Math.max(HZ / 1e5, Math.min(HZ / 200, chunk * (took > 1.5 ? 0.6 : took < 0.5 ? 1.5 : 1)))
        }
      }
      const now = clock()
      if (!waiting && (w.stuck || now - last >= (hidden ? HIDDEN_FRAME_MS : FRAME_MS) - 1)) { last = now; waiting = true; const f = w.frame(); f.speed = measured(now); send(f); if (w.stuck) return null }
      if (hidden) return 60
      if (line) return seeking ? 0 : FRAME_MS
      return w.cycle < Math.floor(sim + (now - wall) / 1000 * HZ * rate()) - HZ / 1000 * rate() ? 0 : 4
    },
    speed(s) { speed = s; seeking = false; set() },
    nextLine() { seeking = true },
    hidden(h) { hidden = h; anchor() },
    shown() { waiting = false },
  }
}
