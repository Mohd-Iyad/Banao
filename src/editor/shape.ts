// Boxes and points on the table, also for parts of an unknown type.
import { type Defs, placeOf, refPos, turn } from '../model/geometry'
import { type Part, type Project, type Pt, type Ref, partOf, ref, splitRef } from '../model/types'
import type { PartDef } from '../parts/def'

export interface Box { x0: number; y0: number; x1: number; y1: number }
/** Size of the labelled box that stands for a part we do not know */
export const UNKNOWN: Pt = [10, 4]
const known = (defs: Defs, type: string) => Object.hasOwn(defs, type) ? defs[type] : undefined
export const defOf = (defs: Defs, part: Part | undefined) => part && known(defs, part.type)

/** The button of a part that has just one. With more of them you have to aim. */
export const onlyButton = (def: PartDef | undefined) => { const all = def?.controls.filter(c => c.kind === 'press'); return all?.length === 1 ? all[0] : undefined }

/** Corners of the drawing before it is turned, seen from the anchor */
function local(defs: Defs, part: Part, span?: number): Box {
  const def = defOf(defs, part)
  if (!def) return { x0: 0, y0: 0, x1: UNKNOWN[0], y1: UNKNOWN[1] }
  if (def.mount === 'stretch') return { x0: 0, y0: -def.size[1] / 2, x1: span ?? def.size[0], y1: def.size[1] / 2 }
  return { x0: -def.anchor[0], y0: -def.anchor[1], x1: def.size[0] - def.anchor[0], y1: def.size[1] - def.anchor[1] }
}
export function boxOf(p: Project, defs: Defs, part: Part): Box {
  const pl = placeOf(p, defs, part), b = local(defs, part, pl.span)
  return around([[b.x0, b.y0], [b.x1, b.y0], [b.x0, b.y1], [b.x1, b.y1]].map(c => { const t = turn(c as Pt, pl.deg); return [t[0] + pl.x, t[1] + pl.y] }))!
}
export function around(pts: Pt[]): Box | null {
  if (!pts.length) return null
  const b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity }
  for (const [x, y] of pts) { b.x0 = Math.min(b.x0, x); b.y0 = Math.min(b.y0, y); b.x1 = Math.max(b.x1, x); b.y1 = Math.max(b.y1, y) }
  return b
}
export const joinBoxes = (boxes: Box[]) => around(boxes.flatMap(b => [[b.x0, b.y0], [b.x1, b.y1]] as Pt[]))
export const overlap = (a: Box, b: Box, slack = 0.05) => a.x0 + slack < b.x1 && b.x0 + slack < a.x1 && a.y0 + slack < b.y1 && b.y0 + slack < a.y1
export const inside = (b: Box, [x, y]: Pt, more = 0) => x > b.x0 - more && x < b.x1 + more && y > b.y0 - more && y < b.y1 + more
export const middle = (b: Box): Pt => [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2]

/** Where a wire end is drawn. A pin of an unknown part is the middle of its box. */
export function pointOf(p: Project, defs: Defs, r: Ref): Pt | null {
  const at = refPos(p, defs, r); if (at) return at
  const part = partOf(p, splitRef(r)[0])
  return part && !defOf(defs, part) ? middle(boxOf(p, defs, part)) : null
}
/** Where every leg of a part is now */
export function legsOf(p: Project, defs: Defs, part: Part): Record<string, Pt> {
  const out: Record<string, Pt> = {}
  for (const pin of defOf(defs, part)?.pins ?? []) { const at = refPos(p, defs, ref(part.id, pin.id)); if (at) out[pin.id] = at }
  return out
}
/** Pins that are joined inside the part, with the pin itself: the five holes of a breadboard group */
export function groupOf(p: Project, defs: Defs, r: Ref): Ref[] {
  const [id, pin] = splitRef(r), g = defOf(defs, partOf(p, id))?.joined?.find(x => x.includes(pin))
  return g ? g.map(x => ref(id, x)) : [r]
}
/** Way out of a part at one of its pins, in degrees from straight up. A meter tip on that side does not cover the pin's name. */
export function wayOut(p: Project, defs: Defs, r: Ref): number {
  const [id, pin] = splitRef(r), part = partOf(p, id), def = defOf(defs, part), q = def?.pins.find(x => x.id === pin); if (!part || !def || !q || q.hole || def.mount === 'stretch') return 0
  const [x, y] = q.at, [w, h] = def.size, sides: [number, number][] = [[y, 0], [w - x, 90], [h - y, 180], [x, 270]]
  return (sides.reduce((a, b) => b[0] < a[0] ? b : a)[1] + placeOf(p, defs, part).deg) % 360
}
