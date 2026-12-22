import type { PartDef } from '../parts/def'
import { type Part, type Project, type Pt, type Ref, type Rot, partOf, ref, splitRef } from './types'

export type Defs = Record<string, PartDef>
/** x, y: where the anchor is. deg: any angle for stretch parts. span: distance between the two leads of a stretch part. */
export interface Place { x: number; y: number; deg: number; span?: number }

export const turn = ([x, y]: Pt, deg: number): Pt => {
  if (deg % 90 === 0) { const q = ((deg / 90) % 4 + 4) % 4; return q === 0 ? [x, y] : q === 1 ? [-y, x] : q === 2 ? [-x, -y] : [y, -x] }
  const a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); return [x * c - y * s, x * s + y * c]
}
export const dist = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1])

const pinAt = (def: PartDef, pin: string): Pt | null => {
  let m = cache.get(def); if (!m) cache.set(def, m = new Map(def.pins.map(p => [p.id, p.at])))
  return m.get(pin) ?? null
}
const cache = new WeakMap<PartDef, Map<string, Pt>>()

export function placeOf(p: Project, defs: Defs, part: Part): Place {
  const def = defs[part.type], [x, y] = part.at ?? [0, 0], rot = part.rot ?? 0
  if (!def) return { x, y, deg: rot }
  if (def.mount === 'stretch') {
    const [a, b] = def.pins.map(q => part.leads?.[q.id] && refPos(p, defs, part.leads[q.id]))
    const natural = dist(def.pins[0].at, def.pins[1].at)
    if (a && b) return { x: a[0], y: a[1], deg: Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI, span: dist(a, b) }
    if (a) return { x: a[0], y: a[1], deg: rot, span: natural }
    if (b) { const d = turn([natural, 0], rot); return { x: b[0] - d[0], y: b[1] - d[1], deg: rot, span: natural } }
    return { x, y, deg: rot, span: natural }
  }
  for (const [pin, hole] of Object.entries(part.leads ?? {})) {
    const h = refPos(p, defs, hole), q = pinAt(def, pin)
    if (h && q) { const d = turn([q[0] - def.anchor[0], q[1] - def.anchor[1]], rot); return { x: h[0] - d[0], y: h[1] - d[1], deg: rot } }
  }
  return { x, y, deg: rot }
}

/** Where a pin is on the table, or null if the part or pin does not exist */
export function refPos(p: Project, defs: Defs, r: Ref): Pt | null {
  const [id, pin] = splitRef(r), part = partOf(p, id), def = part && defs[part.type]
  if (!part || !def) return null
  if (def.mount !== 'base' && part.leads?.[pin]) { const h = part.leads[pin]; if (splitRef(h)[0] !== id) return refPos(p, defs, h) }
  const at = pinAt(def, pin); if (!at) return null
  const pl = placeOf(p, defs, part)
  if (def.mount === 'stretch') { const d = turn([pin === def.pins[0].id ? 0 : pl.span!, 0], pl.deg); return [pl.x + d[0], pl.y + d[1]] }
  const d = turn([at[0] - def.anchor[0], at[1] - def.anchor[1]], pl.deg); return [pl.x + d[0], pl.y + d[1]]
}

/** The breadboard hole nearest to a point, if one is close enough */
export function nearestHole(p: Project, defs: Defs, at: Pt, within = 0.6): Ref | null {
  let best: Ref | null = null, d = within
  for (const part of p.parts) {
    const def = defs[part.type]; if (def?.mount !== 'base' || !def.pins[0]?.hole) continue
    const pl = placeOf(p, defs, part), q = turn([at[0] - pl.x, at[1] - pl.y], -pl.deg), local: Pt = [q[0] + def.anchor[0], q[1] + def.anchor[1]]
    if (local[0] < -1 || local[1] < -1 || local[0] > def.size[0] + 1 || local[1] > def.size[1] + 1) continue
    for (const pin of def.pins) { const e = dist(pin.at, local); if (e < d) { d = e; best = ref(part.id, pin.id) } }
  }
  return best
}

/** Holes already filled by a leg or a wire end -> what fills them */
export function usedHoles(p: Project, ignorePart?: string): Map<Ref, string> {
  const m = new Map<Ref, string>()
  for (const part of p.parts) if (part.id !== ignorePart) for (const h of Object.values(part.leads ?? {})) m.set(h, part.id)
  for (const w of p.wires) { m.set(w.from, w.id); m.set(w.to, w.id) }
  return m
}

/** Which hole each leg lands in when the anchor pin is at `at`, or null if any leg misses. Does not look at whether holes are used. */
export function legsAt(p: Project, defs: Defs, type: string, at: Pt, rot: Rot): Record<string, Ref> | null {
  const def = defs[type], out: Record<string, Ref> = {}
  for (const pin of def.pins) {
    const d = turn([pin.at[0] - def.anchor[0], pin.at[1] - def.anchor[1]], rot), h = nearestHole(p, defs, [at[0] + d[0], at[1] + d[1]], 0.5)
    if (!h) return null
    out[pin.id] = h
  }
  return out
}
