// The way each wire takes in the 3D view: over what lies in between or round it, never through it.
// A map of heights holds, for each spot on the table, the lowest a wire can pass there. Parts are pressed into it first, then every wire that has its way.
import type { Pt } from '../model/types'
import type { Spot } from './camera'
import { WIRE } from './tubes'

const CELL = .25, STEP = .5, EDGE = 6, GAP = .12, APART = 2 * WIRE.r + GAP
const far = (a: Pt, b: Pt) => Math.hypot(b[0] - a[0], b[1] - a[1])
/** Cells within a distance, with how much higher the middle of a wire must be there */
const ball = (r: number) => {
  const out: [number, number, number][] = [], n = Math.ceil(r / CELL)
  for (let y = -n; y <= n; y++) for (let x = -n; x <= n; x++) { const d = Math.max(0, Math.hypot(x, y) * CELL - CELL / 2); if (d < r) out.push([x, y, Math.sqrt(r * r - d * d)]) }
  return out
}
const ROUND = ball(WIRE.r + GAP / 2), BESIDE = ball(APART)

export class Heights {
  readonly w: number; readonly h: number; private x0: number; private y0: number; private top: Float32Array; private low: Float32Array
  constructor(box: { x0: number; y0: number; x1: number; y1: number }) {
    this.x0 = Math.floor(box.x0) - EDGE; this.y0 = Math.floor(box.y0) - EDGE
    this.w = Math.ceil((box.x1 - this.x0 + EDGE) / CELL) + 1; this.h = Math.ceil((box.y1 - this.y0 + EDGE) / CELL) + 1
    this.top = new Float32Array(this.w * this.h); this.low = new Float32Array(this.w * this.h)
  }
  private put(x: number, y: number, z: number) { const i = Math.round((x - this.x0) / CELL), j = Math.round((y - this.y0) / CELL); if (i >= 0 && j >= 0 && i < this.w && j < this.h) { const k = j * this.w + i; if (z > this.top[k]) this.top[k] = z } }
  /** One triangle of a part */
  triangle(a: Spot, b: Spot, c: Spot) {
    const ab = Math.hypot(b[0] - a[0], b[1] - a[1]), ac = Math.hypot(c[0] - a[0], c[1] - a[1]), bc = Math.hypot(c[0] - b[0], c[1] - b[1]), n = Math.max(1, Math.ceil(Math.max(ab, ac, bc) / (CELL * .8)))
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) { const u = i / n, v = j / n, t = 1 - u - v; this.put(a[0] * t + b[0] * u + c[0] * v, a[1] * t + b[1] * u + c[1] * v, a[2] * t + b[2] * u + c[2] * v) }
  }
  /** All the parts are in: leave room for the thickness of a wire */
  settle() { for (let j = 0; j < this.h; j++) for (let i = 0; i < this.w; i++) { const z = this.top[j * this.w + i]; this.spread(i, j, z, ROUND) } }
  private spread(i: number, j: number, z: number, by: typeof ROUND) { for (const [dx, dy, up] of by) { const x = i + dx, y = j + dy; if (x < 0 || y < 0 || x >= this.w || y >= this.h) continue; const k = y * this.w + x; if (z + up > this.low[k]) this.low[k] = z + up } }
  /** A wire that has its way: the next ones pass over it */
  lay(path: Spot[]) {
    path.forEach((p, n) => {
      const q = path[Math.max(0, n - 1)], steps = Math.max(1, Math.ceil(Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) / CELL))
      for (let s = 1; s <= steps; s++) { const t = s / steps; this.spread(Math.round((q[0] + (p[0] - q[0]) * t - this.x0) / CELL), Math.round((q[1] + (p[1] - q[1]) * t - this.y0) / CELL), q[2] + (p[2] - q[2]) * t, BESIDE) }
    })
  }
  /** The lowest that the middle of a wire can be here */
  at(x: number, y: number): number { const i = Math.round((x - this.x0) / CELL), j = Math.round((y - this.y0) / CELL); return i >= 0 && j >= 0 && i < this.w && j < this.h ? this.low[j * this.w + i] : WIRE.r }
  get area() { return { x0: this.x0, y0: this.y0, x1: this.x0 + (this.w - 1) * CELL, y1: this.y0 + (this.h - 1) * CELL } }
}

/** `taken`: pins of wires that still have to come up. Nothing may lie over them. */
class Way {
  constructor(private map: Heights, private taken: Pt[], private base: number) {}
  free(p: Pt) { for (const t of this.taken) if (Math.abs(t[0] - p[0]) < APART && Math.abs(t[1] - p[1]) < APART && far(t, p) < APART) return false; return true }
  /** What one step here costs: a wire likes to be short, then low */
  cost(p: Pt) { return 1 + .1 * Math.max(0, this.map.at(p[0], p[1]) - this.base) + (this.free(p) ? 0 : 60) }
  line(a: Pt, b: Pt) { const l = far(a, b), n = Math.max(1, Math.ceil(l / CELL)); let sum = 0; for (let i = 1; i < n; i++) sum += this.cost([a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n]); return n > 1 ? sum / (n - 1) * l : l }
  /** The cheapest way from a to b, pulled tight */
  find(a: Pt, b: Pt): Pt[] {
    const straight = this.line(a, b); if (straight < far(a, b) * 1.25 + .5) return [a, b]
    const { x0, y0, x1, y1 } = this.map.area, w = Math.floor((x1 - x0) / STEP) + 1, h = Math.floor((y1 - y0) / STEP) + 1, size = w * h
    const spot = (k: number): Pt => [x0 + k % w * STEP, y0 + Math.floor(k / w) * STEP], near = (p: Pt) => Math.min(h - 1, Math.max(0, Math.round((p[1] - y0) / STEP))) * w + Math.min(w - 1, Math.max(0, Math.round((p[0] - x0) / STEP)))
    const best = new Float64Array(size).fill(Infinity), from = new Int32Array(size).fill(-1), price = new Float32Array(size), start = near(a), goal = near(b), heap: [number, number][] = [[0, start]]; best[start] = 0
    const push = (e: [number, number]) => { let i = heap.push(e) - 1; while (i) { const up = i - 1 >> 1; if (heap[up][0] <= e[0]) break; heap[i] = heap[up]; i = up } heap[i] = e }
    const pop = () => { const out = heap[0], e = heap.pop()!; if (heap.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[c][0] >= e[0]) break; heap[i] = heap[c]; i = c } heap[i] = e } return out }
    while (heap.length) {
      const [, k] = pop(); if (k === goal) break; if (price[k] < 0) continue; const x = k % w, y = (k - x) / w, now = best[k]; price[k] = -1
      for (let dy = -1; dy < 2; dy++) for (let dx = -1; dx < 2; dx++) {
        const nx = x + dx, ny = y + dy; if (!dx && !dy || nx < 0 || ny < 0 || nx >= w || ny >= h) continue
        const m = ny * w + nx; if (price[m] < 0) continue; if (!price[m]) price[m] = this.cost(spot(m))
        const c = now + price[m] * STEP * (dx && dy ? Math.SQRT2 : 1); if (c < best[m] - 1e-9) { best[m] = c; from[m] = k; push([c + far(spot(m), b), m]) }
      }
    }
    const back: Pt[] = [b]; for (let k = from[goal]; k >= 0 && k !== start; k = from[k]) back.push(spot(k)); back.push(a); back.reverse()
    const sum = [0]; back.forEach((p, i) => { if (i) sum.push(sum[i - 1] + this.line(back[i - 1], p)) })
    const out: Pt[] = [a]
    for (let i = 0; i < back.length - 1;) { let j = back.length - 1; while (j > i + 1 && this.line(back[i], back[j]) > (sum[j] - sum[i]) * 1.04 + .05) j--; out.push(back[j]); i = j }
    return out
  }
  /** Corners as wide as the room allows */
  round(line: Pt[]): Pt[] {
    const out: Pt[] = [line[0]], go = (a: Pt, b: Pt, t: number): Pt => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
    for (let i = 1; i < line.length - 1; i++) {
      const [a, b, c] = [line[i - 1], line[i], line[i + 1]], l = far(a, b), m = far(b, c); if (!l || !m) continue
      for (let r = Math.min(3, l / 2, m / 2); ; r /= 2) {
        const p = go(b, a, r / l), q = go(b, c, r / m), bow = Array.from({ length: 7 }, (_, k) => go(go(p, b, k / 6), go(b, q, k / 6), k / 6))
        if (r < .3 || bow.every(z => this.free(z)) || !this.free(b)) { out.push(...bow); break }
      }
    }
    out.push(line[line.length - 1]); return out.filter((p, i) => !i || far(p, out[i - 1]) > 1e-3)
  }
}

/** Takes the wobble out of a line, but never pushes it over a pin that must stay free */
function calm(line: Pt[], free: (p: Pt) => boolean): Pt[] {
  let now = line
  for (let k = 0; k < 40; k++) now = now.map((p, i) => { if (!i || i === now.length - 1) return p; const a = now[i - 1], b = now[i + 1], q: Pt = [(a[0] + b[0] + 2 * p[0]) / 4, (a[1] + b[1] + 2 * p[1]) / 4]; return free(q) || !free(p) ? q : p })
  return now
}
/** Points at equal distances along a line */
function even(line: Pt[], step: number): { at: Pt; d: number }[] {
  const out = [{ at: line[0], d: 0 }]; let d = 0
  for (let i = 1; i < line.length; i++) { const l = far(line[i - 1], line[i]), n = Math.max(1, Math.round(l / step)); for (let k = 1; k <= n; k++) out.push({ at: [line[i - 1][0] + (line[i][0] - line[i - 1][0]) * k / n, line[i - 1][1] + (line[i][1] - line[i - 1][1]) * k / n], d: d + l * k / n }); d += l }
  return out
}

/** More points close to both pins, where the wire turns from up to sideways */
function ends(line: { at: Pt; d: number }[]) {
  const all = line[line.length - 1].d, extra = [.02, .06, .13], on = (d: number) => { let i = 1; while (i < line.length - 1 && line[i].d < d) i++; const a = line[i - 1], b = line[i], t = (d - a.d) / (b.d - a.d || 1); return { at: [a.at[0] + (b.at[0] - a.at[0]) * t, a.at[1] + (b.at[1] - a.at[1]) * t] as Pt, d } }
  return all < .6 ? line : [line[0], ...extra.map(on), ...line.slice(1, -1), ...extra.map(d => on(all - d)).reverse(), line[line.length - 1]]
}

/** The middle line of one wire: straight up out of its pin, over what is in the way, and straight down into the other */
export function wayOf(map: Heights, a: Spot, b: Spot, bends: Pt[], taken: Pt[]): Spot[] {
  const s: Spot = [a[0], a[1], a[2] + WIRE.sleeve], e: Spot = [b[0], b[1], b[2] + WIRE.sleeve], p0: Pt = [a[0], a[1]], p1: Pt = [b[0], b[1]]
  const way = new Way(map, taken.filter(t => far(t, p0) > APART && far(t, p1) > APART), Math.max(s[2], e[2]) + .5)
  const stops = [p0, ...bends, p1].filter((p, i, all) => !i || i === all.length - 1 || far(p, all[i - 1]) > .01), line = stops.flatMap((p, i) => i ? way.find(stops[i - 1], p).slice(1) : [p])
  const pts = ends(even(calm(even(way.round(line), CELL).map(q => q.at), q => way.free(q)), CELL)), all = pts[pts.length - 1].d, rise = Math.min(3.6, .9 + all * .16)
  if (all < .01) return [s, [s[0], s[1], s[2] + 1], e]
  const must = pts.map(p => map.at(p.at[0], p.at[1])), N = 5
  // The highest within a short distance, then the middle of that: a smooth line that is never too low
  const high = must.map((_, i) => Math.max(...must.slice(Math.max(0, i - N), i + N + 1))), soft = high.map((_, i) => { let sum = 0; for (let k = -N; k <= N; k++) sum += high[Math.min(high.length - 1, Math.max(0, i + k))]; return sum / (2 * N + 1) })
  const z = pts.map(({ d }, i) => { const t = d / all; return Math.max(s[2] + (e[2] - s[2]) * t + rise * Math.sqrt(4 * t * (1 - t)), soft[i], must[i]) })
  // Straight up at both ends as far as needed, with a small round corner
  const n = pts.length - 1, bow = (d: number, foot: number, top: number) => { const c = Math.min(1.2, all / 2); return d >= c || top <= foot ? top : top - Math.min(top - foot, 1.2) * (1 - Math.sqrt(1 - (1 - d / c) ** 2)) }
  const out: Spot[] = [s]
  pts.forEach(({ at, d }, i) => { const h = d < all / 2 ? bow(d, s[2], z[i]) : bow(all - d, e[2], z[i]); out.push([at[0], at[1], i && i < n ? Math.max(h, Math.min(must[i], z[i])) : h]) })
  out.push(e); return thin(out)
}
/** Leaves out points that lie on the line between their neighbours */
function thin(p: Spot[]): Spot[] {
  const out = [p[0]]
  for (let i = 1; i < p.length - 1; i++) {
    const a = out[out.length - 1], q = p[i], c = p[i + 1], u = [q[0] - a[0], q[1] - a[1], q[2] - a[2]], v = [c[0] - q[0], c[1] - q[1], c[2] - q[2]], lu = Math.hypot(...u), lv = Math.hypot(...v)
    if (lu < .02) continue; if (lv > .001 && lu < 3 && (u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / lu / lv > .9985) continue
    out.push(q)
  }
  out.push(p[p.length - 1]); return out
}

export interface Ask { a: Spot; b: Spot; bends: Pt[] }
/** Ways for all the wires. Short ones first, so that they lie low and long ones go over them. */
export function waysOf(map: Heights, wires: (Ask | null)[]): (Spot[] | null)[] {
  const out: (Spot[] | null)[] = wires.map(() => null), long = (w: Ask) => [...w.bends, [w.b[0], w.b[1]] as Pt].reduce((s, p, i, all) => s + far(i ? all[i - 1] : [w.a[0], w.a[1]], p), 0)
  const order = wires.flatMap((w, i) => w ? [{ w, i, l: long(w) }] : []).sort((x, y) => x.l - y.l || x.i - y.i)
  order.forEach(({ w, i }, n) => { const path = wayOf(map, w.a, w.b, w.bends, order.slice(n + 1).flatMap(({ w: o }) => [[o.a[0], o.a[1]], [o.b[0], o.b[1]]] as Pt[])); map.lay(path); out[i] = path })
  return out
}
