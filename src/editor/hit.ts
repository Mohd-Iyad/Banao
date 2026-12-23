// What is under the pointer. Points are in hole spacings.
import { type Defs, dist, placeOf, turn } from '../model/geometry'
import { type Part, type Project, type Pt, type Ref, partOf, ref, splitRef } from '../model/types'
import { taken } from './ops'
import { type Routes, toLine } from './route'
import { defOf, inside, legsOf } from './shape'

/** A hole attracts the pointer from this far away */
export const REACH = 0.6
export type Hit =
  | { kind: 'pin'; ref: Ref }
  | { kind: 'part'; id: string; /** near the end of this plugged-in lead */ pin?: string }
  | { kind: 'wire'; id: string; end?: 'from' | 'to' }

/** Nearest pin, hole or loose leg. Legs that are plugged in do not count: their hole does. */
export function nearestPin(p: Project, defs: Defs, at: Pt, within = REACH, only?: string): { ref: Ref; d: number } | null {
  let best: { ref: Ref; d: number } | null = null
  const see = (r: Ref, d: number) => { if (d <= within && (!best || d < best.d)) best = { ref: r, d } }
  for (const part of p.parts) {
    if (only && part.id !== only) continue
    const def = defOf(defs, part); if (!def) continue
    if (def.mount !== 'base') { for (const [pin, q] of Object.entries(legsOf(p, defs, part))) if (!part.leads?.[pin]) see(ref(part.id, pin), dist(q, at)); continue }
    const pl = placeOf(p, defs, part), t = turn([at[0] - pl.x, at[1] - pl.y], -pl.deg), q: Pt = [t[0] + def.anchor[0], t[1] + def.anchor[1]]
    if (!inside({ x0: 0, y0: 0, x1: def.size[0], y1: def.size[1] }, q, 1)) continue
    for (const pin of def.pins) see(ref(part.id, pin.id), dist(pin.at, q))
  }
  return best
}
export function nearestWire(routes: Routes, at: Pt, within: number): { id: string; d: number } | null {
  let best: { id: string; d: number } | null = null
  for (const [id, r] of routes) { const { d } = toLine(r.pts, at); if (d <= within && (!best || d <= best.d)) best = { id, d } }
  return best
}
/** `over`: the part whose drawing is under the pointer, if any */
export function pick(p: Project, defs: Defs, routes: Routes, at: Pt, over: string | null): Hit | null {
  const part = over ? partOf(p, over) : undefined, body = part && isBody(defs, part)
  const pin = nearestPin(p, defs, at, REACH, body ? over! : undefined), wire = nearestWire(routes, at, REACH)
  if (pin && (pin.d <= 0.3 || !wire || wire.d > 0.35)) {
    const by = taken(p).get(pin.ref), hole = defOf(defs, partOf(p, splitRef(pin.ref)[0]))
    if (!by) return { kind: 'pin', ref: pin.ref }
    if ('part' in by) return { kind: 'part', id: by.part, pin: by.pin }
    if (hole) return { kind: 'wire', id: by.wire, end: by.end }
  }
  if (wire && wire.d <= (body ? 0.33 : REACH)) return { kind: 'wire', id: wire.id }
  if (!part) return null
  if (body) for (const [k, q] of Object.entries(legsOf(p, defs, part))) if (dist(q, at) <= REACH) return { kind: 'part', id: part.id, pin: k }
  return { kind: 'part', id: part.id }
}
/** A part that lies over holes, rather than a board or something on the table */
const isBody = (defs: Defs, part: Part) => { const d = defOf(defs, part); return !!d && d.mount !== 'base' }
/** The pin a wire would end on. Real parts stand up on their legs, so a hole under a drawing can still be used. */
export const pickPin = (p: Project, defs: Defs, at: Pt): Ref | null => nearestPin(p, defs, at)?.ref ?? null
