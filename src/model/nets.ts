import type { Defs } from './geometry'
import { type Project, type Ref, ref } from './types'

export interface Nets {
  /** Number of the group a pin belongs to, or -1 if there is no such pin */
  of(r: Ref): number
  /** Every pin in each group, in a fixed order for the same project */
  groups: Ref[][]
  joined(a: Ref, b: Ref): boolean
}

/** Works out what is connected to what, from holes and wires only. The same project always gives the same numbers. */
export function buildNets(p: Project, defs: Defs): Nets {
  const id = new Map<Ref, number>(), up: number[] = [], names: Ref[] = []
  const add = (r: Ref) => { let i = id.get(r); if (i === undefined) { i = up.length; id.set(r, i); up.push(i); names.push(r) } return i }
  const root = (i: number): number => { while (up[i] !== i) i = up[i] = up[up[i]]; return i }
  const join = (a: Ref, b: Ref) => { const x = id.get(a), y = id.get(b); if (x === undefined || y === undefined) return; const m = root(x), n = root(y); up[Math.max(m, n)] = Math.min(m, n) }
  for (const part of p.parts) for (const pin of defs[part.type]?.pins ?? []) add(ref(part.id, pin.id))
  for (const part of p.parts) {
    for (const g of defs[part.type]?.joined ?? []) for (let i = 1; i < g.length; i++) join(ref(part.id, g[0]), ref(part.id, g[i]))
    for (const [pin, hole] of Object.entries(part.leads ?? {})) join(ref(part.id, pin), hole)
  }
  for (const w of p.wires) join(w.from, w.to)
  const num = new Map<number, number>(), groups: Ref[][] = [], net = names.map((r, i) => {
    const k = root(i); let n = num.get(k); if (n === undefined) { n = groups.length; num.set(k, n); groups.push([]) } groups[n].push(r); return n })
  const of = (r: Ref) => { const i = id.get(r); return i === undefined ? -1 : net[i] }
  return { of, groups, joined: (a, b) => of(a) >= 0 && of(a) === of(b) }
}
