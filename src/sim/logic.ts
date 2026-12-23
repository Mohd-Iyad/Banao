// The logic analyser: the exact moments at which wires go HIGH or LOW, up to 8 of them. Nothing is sampled, so a short pulse is never missed.
import type { LogicChunk } from './protocol'

/** More changes than this between two pictures cannot be shown: the recording starts again */
export const MOST_EDGES = 60_000

export interface Line { /** Volts now */ read(): number; /** True if nothing holds the wire */ loose(): boolean }

export class Logic {
  private last: number[]; private high: boolean[]; private start: boolean[]; private edges: number[][]
  private from: number; private count = 0; private fresh = true
  /** Below `low` volts counts as LOW, above `up` as HIGH, and in between nothing changes: as the pins of the board see it */
  constructor(private lines: (Line | null)[], private low: number, private up: number, private now: number) {
    this.last = lines.map(l => l?.read() ?? 0); this.high = this.last.map(v => v > (low + up) / 2); this.start = [...this.high]; this.edges = lines.map(() => []); this.from = now
  }
  /** After the circuit was built again, its points are in other places */
  relink(lines: (Line | null)[]) { this.lines = lines }
  /** The wires went from their last volts to those of now, in dt seconds. dt 0 is a jump. */
  add(dt: number, now: number) {
    const { lines, last, high, low, up } = this; this.now = now
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i]; if (!l) continue
      const v = l.read(), was = last[i]; if (v === was) continue
      last[i] = v; const edge = high[i] ? low : up; if (high[i] ? v >= edge : v <= edge) continue
      high[i] = !high[i]
      this.edges[i].push(dt > 0 ? now - dt * Math.min(1, Math.max(0, (v - edge) / (v - was))) : now)
      if (++this.count > MOST_EDGES) this.again()
    }
  }
  private again() { this.fresh = true; this.from = this.now; this.start = [...this.high]; this.edges = this.lines.map(() => []); this.count = 0 }
  /** Everything since the last call */
  take(now: number): LogicChunk {
    const c = { from: this.from, to: now, fresh: this.fresh, start: this.start, loose: this.lines.map(l => !!l?.loose()), edges: this.edges.map(e => Float64Array.from(e)) }
    this.now = now; this.again(); this.fresh = false; return c
  }
}
