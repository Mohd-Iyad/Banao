// Finds right-angled ways for wires on a grid. Wires may cross straight over each other, but never touch, share a line or go through a symbol.
import type { Box } from './symbols'

export const G = 10
const DX = [1, 0, -1, 0], DY = [0, 1, 0, -1]
export interface End { x: number; y: number; /** 0 right, 1 down, 2 left, 3 up: the way the wire leaves the symbol */ dir: number }
export interface Routed { segs: Box[]; dots: [number, number][] }

export class Grid {
  private readonly w: number; private readonly h: number; private readonly x0: number; private readonly y0: number
  private readonly wall: Uint8Array
  /** Which net (from 1) goes across, goes up and down, or has a bend or an end here */
  private readonly across: Int32Array; private readonly down: Int32Array; private readonly node: Int32Array
  private readonly cost: Float64Array; private readonly from: Int32Array; private readonly mark: Int32Array; private round = 0
  constructor(box: Box) {
    this.x0 = Math.floor(box[0] / G) - 3; this.y0 = Math.floor(box[1] / G) - 3; this.w = Math.ceil(box[2] / G) + 4 - this.x0; this.h = Math.ceil(box[3] / G) + 4 - this.y0
    const n = this.w * this.h; this.wall = new Uint8Array(n); this.across = new Int32Array(n); this.down = new Int32Array(n); this.node = new Int32Array(n); this.cost = new Float64Array(n * 4); this.from = new Int32Array(n * 4); this.mark = new Int32Array(n * 4)
  }
  private at(x: number, y: number) { return Math.round(x / G) - this.x0 + (Math.round(y / G) - this.y0) * this.w }
  private xy(c: number): [number, number] { return [(c % this.w + this.x0) * G, (Math.floor(c / this.w) + this.y0) * G] }
  block([a, b, c, d]: Box) {
    for (let y = Math.ceil(b / G - .001); y * G <= d + .001; y++) for (let x = Math.ceil(a / G - .001); x * G <= c + .001; x++) { const i = x - this.x0, j = y - this.y0; if (i >= 0 && j >= 0 && i < this.w && j < this.h) this.wall[i + j * this.w] = 1 }
  }
  /** Keeps the place in front of a pin for its own net */
  hold(e: End, net: number) { this.node[this.at(e.x, e.y)] = net }

  /** Joins all ends of a net, or returns null if that needs too many crossings or too long a way */
  route(net: number, ends: End[], maxCross: number, maxSteps: number): Routed | null {
    const edges = new Set<string>(), tree = new Set<number>(), left = [...ends], cells: { c: number; dir: number }[] = []; let crossed = 0
    const first = left.shift()!; tree.add(this.at(first.x, first.y))
    while (left.length) {
      const where = [...tree].map(c => this.xy(c)); let pick = 0, near = Infinity
      left.forEach((e, i) => { for (const [x, y] of where) { const d = Math.abs(e.x - x) + Math.abs(e.y - y); if (d < near) { near = d; pick = i } } })
      const e = left.splice(pick, 1)[0], start = this.at(e.x, e.y); if (tree.has(start)) continue
      const way = this.find(net, start, e.dir, tree); if (!way || way.length > maxSteps) { this.undo(cells); return null }
      for (let i = 1; i < way.length; i++) {
        const a = way[i - 1], b = way[i], flat = Math.abs(a - b) === 1, map = flat ? this.across : this.down, other = flat ? this.down : this.across
        for (const c of [a, b]) { if (!map[c]) { map[c] = net; cells.push({ c, dir: flat ? 0 : 1 }) } if (c === b && other[c] && other[c] !== net) crossed++ }
        edges.add(a < b ? `${a} ${b}` : `${b} ${a}`); tree.add(a); tree.add(b)
      }
      if (crossed > maxCross) { this.undo(cells); return null }
    }
    return this.tidy(net, edges, ends)
  }
  private undo(cells: { c: number; dir: number }[]) { for (const { c, dir } of cells) (dir ? this.down : this.across)[c] = 0 }

  private free(c: number, net: number) { return (!this.across[c] || this.across[c] === net) && (!this.down[c] || this.down[c] === net) && (!this.node[c] || this.node[c] === net) }
  private find(net: number, start: number, dir: number, goal: Set<number>): number[] | null {
    const round = ++this.round, heap: [number, number][] = [], { w, h } = this
    let gx0 = Infinity, gy0 = Infinity, gx1 = -Infinity, gy1 = -Infinity; for (const c of goal) { const x = c % w, y = Math.floor(c / w); gx0 = Math.min(gx0, x); gx1 = Math.max(gx1, x); gy0 = Math.min(gy0, y); gy1 = Math.max(gy1, y) }
    const guess = (c: number) => { const x = c % w, y = Math.floor(c / w); return Math.max(gx0 - x, 0, x - gx1) + Math.max(gy0 - y, 0, y - gy1) }
    const push = (f: number, s: number) => { let i = heap.push([f, s]) - 1; while (i) { const up = (i - 1) >> 1; if (heap[up][0] <= f) break; heap[i] = heap[up]; i = up } heap[i] = [f, s] }
    const pop = () => { const top = heap[0], last = heap.pop()!; if (heap.length) { let i = 0; for (;;) { let k = 2 * i + 1; if (k >= heap.length) break; if (k + 1 < heap.length && heap[k + 1][0] < heap[k][0]) k++; if (heap[k][0] >= last[0]) break; heap[i] = heap[k]; i = k } heap[i] = last } return top }
    const s0 = start * 4 + dir; this.mark[s0] = round; this.cost[s0] = 0; this.from[s0] = -1; push(guess(start), s0)
    for (let tries = 0; heap.length && tries < 40000; tries++) {
      const [, s] = pop(), c = s >> 2, d = s & 3, g = this.cost[s]
      if (goal.has(c)) { const way: number[] = []; for (let k = s; k >= 0; k = this.from[k]) way.push(k >> 2); return way.reverse() }
      const x = c % w, y = Math.floor(c / w), mayTurn = this.free(c, net)
      for (let e = 0; e < 4; e++) {
        if (e === (d + 2) % 4 || e !== d && !mayTurn) continue
        const nx = x + DX[e], ny = y + DY[e]; if (nx < 1 || ny < 1 || nx >= w - 1 || ny >= h - 1) continue
        const m = nx + ny * w, flat = e % 2 === 0; if (this.wall[m] || this.node[m] && this.node[m] !== net) continue
        const same = flat ? this.across[m] : this.down[m], over = flat ? this.down[m] : this.across[m]; if (same && same !== net || goal.has(m) && !this.free(m, net)) continue
        const beside = flat ? [m - w, m + w].some(k => this.across[k] && this.across[k] !== net) : [m - 1, m + 1].some(k => this.down[k] && this.down[k] !== net)
        const v = g + 1 + (e === d ? 0 : 4) + (over && over !== net ? 14 : 0) + (beside ? 1 : 0), t = m * 4 + e
        if (this.mark[t] === round && this.cost[t] <= v) continue
        this.mark[t] = round; this.cost[t] = v; this.from[t] = s; push(v + guess(m), t)
      }
    }
    return null
  }
  /** Straight pieces between bends, ends and joints, and a dot wherever three or more meet */
  private tidy(net: number, edges: Set<string>, ends: End[]): Routed {
    const next = new Map<number, number[]>(), stop = new Set<number>(), dots: [number, number][] = []
    for (const e of edges) { const [a, b] = e.split(' ').map(Number); next.set(a, [...next.get(a) ?? [], b]); next.set(b, [...next.get(b) ?? [], a]) }
    const out = new Map<number, number>(); for (const e of ends) { const c = this.at(e.x, e.y); out.set(c, (out.get(c) ?? 0) + 1); stop.add(c) }
    for (const [c, n] of next) { if (n.length !== 2 || Math.abs(n[0] - n[1]) !== 2 && Math.abs(n[0] - n[1]) !== 2 * this.w) stop.add(c); if (n.length + (out.get(c) ?? 0) > 2) dots.push(this.xy(c)) }
    for (const c of stop) this.node[c] = net
    const segs: Box[] = []
    for (const c of stop) for (const d of next.get(c) ?? []) { const step = d - c; let k = d; while (!stop.has(k)) k += step; if (c < k) segs.push([...this.xy(c), ...this.xy(k)] as Box) }
    return { segs, dots }
  }
}
