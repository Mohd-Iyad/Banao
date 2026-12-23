// How much current goes through each wire. Holes and legs that are joined count as one point, and each wire as the same small resistance.
import type { Defs } from '../model/geometry'
import { buildNets } from '../model/nets'
import type { Project, Ref } from '../model/types'

/** `amps(ref)` is the current going into a part at that pin. Returns amps from `from` to `to`, by wire id. */
export function wireFlow(p: Project, defs: Defs): (into: Map<Ref, number>) => Record<string, number> {
  const strips = buildNets({ ...p, wires: [] }, defs), whole = buildNets(p, defs)
  const groups = new Map<number, { points: Map<number, number>; wires: { id: string; a: number; b: number }[] }>()
  for (const w of p.wires) {
    const g = whole.of(w.from), a = strips.of(w.from), b = strips.of(w.to); if (a < 0 || b < 0) continue
    let x = groups.get(g); if (!x) groups.set(g, x = { points: new Map(), wires: [] })
    for (const n of [a, b]) if (!x.points.has(n)) x.points.set(n, x.points.size)
    x.wires.push({ id: w.id, a: x.points.get(a)!, b: x.points.get(b)! })
  }
  const solvers = [...groups.values()].map(({ points, wires }) => {
    const n = points.size - 1, m = Array.from({ length: n }, (_, i) => Float64Array.from({ length: 2 * n }, (_, j) => j === n + i ? 1 : 0))
    for (const { a, b } of wires) if (a !== b) for (const [i, j] of [[a, b], [b, a]]) if (i < n) { m[i][i] += 1; if (j < n) m[i][j] -= 1 }
    for (let i = 0; i < n; i++) {
      let k = i; for (let r = i + 1; r < n; r++) if (Math.abs(m[r][i]) > Math.abs(m[k][i])) k = r
      const swap = m[i]; m[i] = m[k]; m[k] = swap
      const d = m[i][i]; for (let j = 0; j < 2 * n; j++) m[i][j] /= d
      for (let r = 0; r < n; r++) if (r !== i && m[r][i] !== 0) { const f = m[r][i]; for (let j = 0; j < 2 * n; j++) m[r][j] -= f * m[i][j] }
    }
    return { points, wires, inverse: m.map(r => r.slice(n)) }
  })
  const zero = Object.fromEntries(p.wires.map(w => [w.id, 0]))
  return into => {
    const taken = new Map<number, number>()
    for (const [r, amps] of into) { const n = strips.of(r); if (n >= 0) taken.set(n, (taken.get(n) ?? 0) + amps) }
    const out = { ...zero }
    for (const { points, wires, inverse } of solvers) {
      const want = new Float64Array(points.size); let any = false
      for (const [n, i] of points) { const t = taken.get(n); if (t) { want[i] = -t; any = true } }
      if (!any) continue
      const v = new Float64Array(points.size)
      inverse.forEach((row, i) => { let s = 0; for (let j = 0; j < row.length; j++) s += row[j] * want[j]; v[i] = s })
      for (const w of wires) out[w.id] = v[w.a] - v[w.b]
    }
    return out
  }
}
