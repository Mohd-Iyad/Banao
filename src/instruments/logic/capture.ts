// What the logic analyser has recorded so far, on the page
import type { LogicChunk } from '../../sim/protocol'
import { after, type Wave } from './decode'

/** Older changes are forgotten above this number, so the page stays light */
export const KEEP = 240_000
export class Capture {
  from = 0; to = 0; loose: boolean[] = []
  private start: boolean[] = []; private edges: number[][] = []
  clear() { this.from = this.to = 0; this.start = []; this.edges = []; this.loose = [] }
  get empty() { return this.to <= this.from }
  /** Newest change on any wire, or null */
  get newest(): number | null { let t = -Infinity; for (const e of this.edges) if (e.length) t = Math.max(t, e[e.length - 1]); return t > -Infinity ? t : null }
  add(c: LogicChunk) {
    if (c.fresh || c.edges.length !== this.edges.length || Math.abs(c.from - this.to) > 1e-9) { this.from = c.from; this.start = [...c.start]; this.edges = c.edges.map(() => []) }
    c.edges.forEach((e, i) => { const mine = this.edges[i]; for (let k = 0; k < e.length; k++) mine.push(e[k]) })
    this.to = c.to; this.loose = c.loose; this.trim()
  }
  private trim() {
    if (this.edges.reduce((n, e) => n + e.length, 0) <= KEEP) return
    const busy = this.edges.reduce((a, b) => b.length > a.length ? b : a), t = busy[busy.length >> 1]
    this.edges = this.edges.map((e, i) => { const n = after(e, t); if (n % 2) this.start[i] = !this.start[i]; return e.slice(n) }); this.from = t
  }
  wave(ch: number): Wave | null { return this.edges[ch] ? { start: this.start[ch], from: this.from, to: this.to, edges: this.edges[ch] } : null }
  /** First time after `t` that a wire goes up or down */
  find(ch: number, up: boolean, t: number): number | null { const e = this.edges[ch]; if (!e) return null; let i = after(e, t); if ((i % 2 === 0) !== (this.start[ch] !== up)) i++; return e[i] ?? null }
}
