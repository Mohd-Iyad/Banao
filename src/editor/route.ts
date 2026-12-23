// Where each wire runs. Wires with corners chosen by a person follow those; the others leave the board on its nearest side, keep to their own lane and never cross a board's labels if there is a way round.
import { type Defs, dist } from '../model/geometry'
import { partOf, type Project, type Pt, splitRef, type Wire } from '../model/types'
import { type Box, boxOf, defOf, pointOf } from './shape'

export interface Route { pts: Pt[]; /** SVG path, 10 units per hole */ d: string }
type Side = 'top' | 'bottom' | 'left' | 'right'
interface Table { id: string; box: Box; holes: boolean; sideways: boolean }
interface End { at: Pt; on: Table | null; side: Side; slip: number }
interface Job { wire: Wire; a: End; b: End; lane: Record<Side, number> }

const BASE = 1.3, STEP = 1.1, SIDES: Side[] = ['top', 'bottom', 'left', 'right']
const n = (v: number) => Math.round(v * 100) / 10
/** Straight lines with rounded corners */
export function rounded(pts: Pt[], r = 0.9): string {
  let d = `M${n(pts[0][0])} ${n(pts[0][1])}`
  for (let i = 1; i < pts.length - 1; i++) {
    const [a, b, c] = [pts[i - 1], pts[i], pts[i + 1]], la = dist(a, b) || 1, lc = dist(b, c) || 1, k = Math.min(r, la / 2, lc / 2)
    d += `L${n(b[0] + (a[0] - b[0]) * k / la)} ${n(b[1] + (a[1] - b[1]) * k / la)}Q${n(b[0])} ${n(b[1])} ${n(b[0] + (c[0] - b[0]) * k / lc)} ${n(b[1] + (c[1] - b[1]) * k / lc)}`
  }
  const z = pts.at(-1)!; return `${d}L${n(z[0])} ${n(z[1])}`
}
/** A short jumper between two holes of one breadboard: straight, or a slight bow so it does not hide the holes between */
function jumper(a: Pt, b: Pt): Route {
  const len = dist(a, b); if (len < 2.5 || a[0] === b[0] && len < 5) return { pts: [a, b], d: rounded([a, b]) }
  let nx = -(b[1] - a[1]) / len, ny = (b[0] - a[0]) / len; if (ny > 0 || ny === 0 && nx < 0) { nx = -nx; ny = -ny }
  const h = Math.min(1.8, len * 0.16) * 2, c: Pt = [(a[0] + b[0]) / 2 + nx * h, (a[1] + b[1]) / 2 + ny * h], pts: Pt[] = []
  for (let i = 0; i <= 10; i++) { const t = i / 10, u = 1 - t; pts.push([u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]]) }
  return { pts, d: `M${n(a[0])} ${n(a[1])}Q${n(c[0])} ${n(c[1])} ${n(b[0])} ${n(b[1])}` }
}

function sideOf(at: Pt, t: Table): Side {
  const d: Record<Side, number> = { top: at[1] - t.box.y0, bottom: t.box.y1 - at[1], left: at[0] - t.box.x0, right: t.box.x1 - at[0] }
  const can = !t.holes ? SIDES : t.sideways ? (['left', 'right'] as Side[]) : (['top', 'bottom'] as Side[])
  return can.reduce((x, y) => d[y] < d[x] - 1e-6 ? y : x)
}
const flat = (s: Side) => s === 'top' || s === 'bottom'

/** Gives wires that leave the same side of a part lanes of their own, so that they nest instead of crossing */
function lanes(jobs: Job[], tables: Table[]) {
  const by = new Map<string, Job[]>()
  for (const j of jobs) if (j.a.on) { const k = j.a.on.id; by.set(k, [...by.get(k) ?? [], j]) }
  for (const t of tables) {
    const mine = by.get(t.id); if (!mine) continue
    const count: Record<Side, number> = { top: 0, bottom: 0, left: 0, right: 0 }, rank = new Map<Job, number>()
    for (const side of SIDES) {
      const ax = flat(side) ? 0 : 1, group = mine.filter(j => j.a.side === side), back = (j: Job) => j.b.at[ax] < j.a.at[ax]
      group.sort((x, y) => +back(y) - +back(x) || (back(x) ? 1 : -1) * (x.a.at[ax] - y.a.at[ax]))
      const full: [number, number][][] = []
      for (const j of group) {
        const lo = Math.min(j.a.at[ax], j.b.at[ax]) - 0.6, hi = Math.max(j.a.at[ax], j.b.at[ax]) + 0.6
        let k = full.findIndex(l => l.every(([x, y]) => hi < x || lo > y)); if (k < 0) { k = full.length; full.push([]) }
        full[k].push([lo, hi]); rank.set(j, k)
      }
      count[side] = full.length
    }
    for (const side of SIDES) {
      const room = Math.min(...tables.filter(o => o !== t).map(o => {
        const across = flat(side) ? o.box.x0 < t.box.x1 && o.box.x1 > t.box.x0 : o.box.y0 < t.box.y1 && o.box.y1 > t.box.y0
        const gap = side === 'top' ? t.box.y0 - o.box.y1 : side === 'bottom' ? o.box.y0 - t.box.y1 : side === 'left' ? t.box.x0 - o.box.x1 : o.box.x0 - t.box.x1
        return across && gap >= 0 ? gap : Infinity
      })), all = mine.map(j => rank.get(j)! + (j.a.side === side ? 0 : count[side])), most = Math.max(...all)
      const base = Math.min(BASE, room / (most + 2)), step = most ? Math.min(STEP, (room - base * 2) / most) : 0
      mine.forEach((j, i) => { j.lane[side] = base + step * all[i] })
    }
  }
}

/** Cheapest way along a few straight lines. Going over a board costs a lot, over a breadboard only a little along its columns. */
function path(from: Pt, to: Pt, j: Job, tables: Table[]): Pt[] {
  const near = tables.filter(t => t === j.a.on || t === j.b.on || t.box.x0 < Math.max(from[0], to[0]) && t.box.x1 > Math.min(from[0], to[0]) && t.box.y0 < Math.max(from[1], to[1]) && t.box.y1 > Math.min(from[1], to[1])).slice(0, 6)
  const line = (vals: number[]) => [...new Set(vals)].sort((a, b) => a - b)
  // In the space between two boards only the lanes of the one the wire leaves count
  const o = j.a.on?.box, between = (v: number, edge: number, lo?: number, hi?: number) => lo !== undefined && hi !== undefined && (edge > hi && v > hi && v < edge || edge < lo && v < lo && v > edge)
  const sides = (t: Table, lo: number, hi: number, less: number, more: number, a?: number, b?: number) => t.box === o ? [lo - less, hi + more] : [...between(lo - less, lo, a, b) ? [] : [lo - less], ...between(hi + more, hi, a, b) ? [] : [hi + more]]
  const xs = line([from[0], to[0], ...near.flatMap(t => sides(t, t.box.x0, t.box.x1, j.lane.left, j.lane.right, o?.x0, o?.x1))]), ys = line([from[1], to[1], ...near.flatMap(t => sides(t, t.box.y0, t.box.y1, j.lane.top, j.lane.bottom, o?.y0, o?.y1))])
  const W = xs.length, N = W * ys.length, cost = new Float64Array(N * 2).fill(Infinity), back = new Int32Array(N * 2).fill(-1), done = new Uint8Array(N * 2)
  const step = (x0: number, y0: number, x1: number, y1: number) => {
    const level = y0 === y1, len = Math.abs(x1 - x0) + Math.abs(y1 - y0); let c = len
    for (const t of near) {
      const b = t.box, over = level ? (y0 > b.y0 && y0 < b.y1 ? Math.min(b.x1, Math.max(x0, x1)) - Math.max(b.x0, Math.min(x0, x1)) : 0) : (x0 > b.x0 && x0 < b.x1 ? Math.min(b.y1, Math.max(y0, y1)) - Math.max(b.y0, Math.min(y0, y1)) : 0)
      if (over > 0) c += over * (!t.holes ? 8 : level === t.sideways ? 0.35 : 4)
    }
    return c
  }
  const start = xs.indexOf(from[0]) + W * ys.indexOf(from[1]), goal = xs.indexOf(to[0]) + W * ys.indexOf(to[1]); cost[start * 2] = cost[start * 2 + 1] = 0
  for (;;) {
    let u = -1; for (let i = 0; i < N * 2; i++) if (!done[i] && cost[i] < Infinity && (u < 0 || cost[i] < cost[u])) u = i
    if (u < 0) break
    done[u] = 1; const at = u >> 1, way = u & 1, x = at % W, y = (at - x) / W; if (at === goal) { back[goal * 2] = back[u]; break }
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= W || Y >= ys.length) continue
      const v = (X + W * Y) * 2 + (dy ? 1 : 0), c = cost[u] + step(xs[x], ys[y], xs[X], ys[Y]) + (at !== start && way !== (dy ? 1 : 0) ? 1.5 : 0)
      if (c < cost[v] - 1e-9) { cost[v] = c; back[v] = u }
    }
  }
  const out: Pt[] = []; for (let i = goal * 2; i >= 0; i = back[i]) { const at = i >> 1; out.push([xs[at % W], ys[Math.floor(at / W)]]) }
  return simple(out.reverse())
}
/** Leaves out points that are not corners */
export const simple = (pts: Pt[]) => pts.filter((p, i) => {
  const a = pts[i - 1], b = pts[i + 1]; if (a && dist(a, p) < 1e-6) return false
  return !a || !b || Math.abs((p[0] - a[0]) * (b[1] - p[1]) - (p[1] - a[1]) * (b[0] - p[0])) > 1e-6
})

/** The way every wire runs. Pass the last answer back in: unchanged wires keep the same object. */
export function routeAll(p: Project, defs: Defs, last?: Routes): Routes {
  const tables: Table[] = p.parts.filter(x => { const d = defOf(defs, x); return !d || d.mount === 'base' }).map(x => ({ id: x.id, box: boxOf(p, defs, x), holes: !!defOf(defs, x)?.pins[0]?.hole, sideways: (x.rot ?? 0) % 180 !== 0 }))
  const byId = new Map(tables.map(t => [t.id, t])), out: Routes = new Map(), jobs: Job[] = [], ends = new Map<string, number[]>()
  const keep = (id: string, key: string, make: () => Route) => { const old = last?.get(id); out.set(id, old?.key === key ? old : { ...make(), key }) }
  const end = (at: Pt, id: string): End => { const on = byId.get(partOf(p, id) ? id : '') ?? null; return { at, on, side: on ? sideOf(at, on) : 'bottom', slip: 0 } }
  for (const wire of p.wires) {
    const [ia, ib] = [splitRef(wire.from)[0], splitRef(wire.to)[0]], a = pointOf(p, defs, wire.from), b = pointOf(p, defs, wire.to); if (!a || !b) continue
    if (wire.bends.length) { const pts = [a, ...wire.bends, b]; keep(wire.id, `b${pts}`, () => ({ pts, d: rounded(pts) })); continue }
    if (ia === ib && byId.get(ia)?.holes) { keep(wire.id, `j${a}:${b}`, () => jumper(a, b)); continue }
    const A = end(a, ia), B = end(b, ib), swap = A.on?.holes !== false && B.on?.holes === false
    jobs.push({ wire, a: swap ? B : A, b: swap ? A : B, lane: { top: BASE, bottom: BASE, left: BASE, right: BASE } })
  }
  lanes(jobs, tables)
  // Wires that end in the same column of a breadboard would lie on top of each other: the later ones run beside it
  const column = (e: End) => { const ax = flat(e.side) ? 0 : 1; return `${e.on!.id}|${e.side}|${e.at[ax]}` }, depth = (e: End) => Math.abs(flat(e.side) ? e.at[1] : e.at[0])
  for (const w of p.wires) for (const r of [w.from, w.to]) { const at = pointOf(p, defs, r), t = byId.get(splitRef(r)[0]); if (at && t?.holes) { const k = column(end(at, t.id)); ends.set(k, [...ends.get(k) ?? [], depth(end(at, t.id))]) } }
  for (const j of jobs) for (const e of [j.a, j.b]) if (e.on?.holes) {
    const inWay = ends.get(column(e))!.filter(d => e.side === 'top' || e.side === 'left' ? d < depth(e) : d > depth(e)).length
    e.slip = inWay ? inWay % 2 ? 0.5 : -0.5 : 0
  }
  for (const j of jobs) {
    const beside = (e: End): Pt => { if (!e.slip) return e.at; const out = e.side === 'top' || e.side === 'left' ? -0.8 : 0.8; return flat(e.side) ? [e.at[0] + e.slip, e.at[1] + out] : [e.at[0] + out, e.at[1] + e.slip] }
    const a = beside(j.a), b = beside(j.b), boxes = tables.map(t => `${t.box.x0},${t.box.y0},${t.box.x1},${t.box.y1}`).join(';')
    keep(j.wire.id, `r${j.a.at}|${a}|${j.b.at}|${b}|${SIDES.map(s => j.lane[s].toFixed(2))}|${boxes}|${j.wire.from}`, () => {
      const pts = path(a, b, j, tables); if (j.a.slip) pts.unshift(j.a.at); if (j.b.slip) pts.push(j.b.at)
      if (dist(pts[0], pointOf(p, defs, j.wire.from)!) > 1e-6) pts.reverse()
      return { pts, d: rounded(pts) }
    })
  }
  return out
}
export type Routes = Map<string, Route & { key: string }>

/** How far a point is from a line of points, and between which two */
export function toLine(pts: Pt[], at: Pt): { d: number; i: number; near: Pt } {
  let best = { d: Infinity, i: 0, near: pts[0] }
  for (let i = 1; i < pts.length; i++) {
    const [a, b] = [pts[i - 1], pts[i]], l = dist(a, b) ** 2, t = l ? Math.max(0, Math.min(1, ((at[0] - a[0]) * (b[0] - a[0]) + (at[1] - a[1]) * (b[1] - a[1])) / l)) : 0
    const near: Pt = [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])], d = dist(near, at); if (d < best.d) best = { d, i: i - 1, near }
  }
  return best
}
/** Middle of a line, and which way it goes there */
export function along(pts: Pt[], share = 0.5): { at: Pt; deg: number } {
  const total = pts.reduce((s, p, i) => i ? s + dist(pts[i - 1], p) : 0, 0); let left = total * share
  for (let i = 1; i < pts.length; i++) { const l = dist(pts[i - 1], pts[i]); if (left <= l || i === pts.length - 1) { const t = l ? Math.min(1, left / l) : 0, [a, b] = [pts[i - 1], pts[i]]; return { at: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], deg: Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI } } left -= l }
  return { at: pts[0], deg: 0 }
}
/** Where a still arrow on a wire goes, for people who prefer no movement */
export const arrow = (pts: Pt[], share: number, back: boolean) => { const a = along(pts, share); return `translate(${n(a.at[0])} ${n(a.at[1])}) rotate(${Math.round(a.deg + (back ? 180 : 0))})` }
