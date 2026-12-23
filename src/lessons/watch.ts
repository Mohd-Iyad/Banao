// Remembers the last 100 ms of frames, so live checks look at averages and not at one lucky moment
import type { PartState } from '../parts/def'
import type { Frame } from '../sim/protocol'
import type { Value } from './expect'

const SPAN = 0.1
/** The state that says "on" best, for counting blinks */
const level = (s: PartState): number => {
  const v = s.bright ?? s.on ?? s.loud ?? s.down ?? (s.r === undefined ? 0 : Math.max(+s.r, +s.g, +s.b)); return +v || 0
}

export function createWatch() {
  let frames: Frame[] = []
  const high = new Map<string, boolean>(), count = new Map<string, number>()
  const mean = (get: (f: Frame) => Value): Value => {
    const last = frames.at(-1) && get(frames.at(-1)!); if (typeof last !== 'number') return last
    let sum = 0, n = 0; for (const f of frames) { const v = get(f); if (typeof v === 'number') { sum += v; n++ } } return sum / n
  }
  const clear = () => { frames = []; high.clear(); count.clear() }
  return {
    clear,
    add(f: Frame) {
      if (frames.length && f.t < frames.at(-1)!.t) clear()
      frames = [...frames.filter(x => x.t > f.t - SPAN), f]
      for (const [id, s] of Object.entries(f.parts)) {
        const v = level(s), was = high.get(id) ?? (f.t < SPAN ? false : undefined) // everything is dark before a run
        if (!was && v > 0.3) { high.set(id, true); if (was === false) count.set(id, (count.get(id) ?? 0) + 1) } else if (v < 0.1) high.set(id, false)
      }
    },
    state: (part: string, key: string) => mean(f => f.parts[part]?.[key]),
    volts: (group: number) => mean(f => f.volts[group]) as number | undefined,
    blinks: (part: string) => count.get(part) ?? 0,
  }
}
