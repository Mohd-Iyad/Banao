// What the sensors make of a thing on the table: plain geometry, and the rules for working their controls.
// Points are in hole spacings. "Ahead" is the way a sensor looks, away from its legs.
import { type Defs, placeOf, turn } from '../model/geometry'
import type { Part, Project, Pt } from '../model/types'
import { type Routes, toLine } from './route'
import { around, type Box, boxOf, defOf, joinBoxes, overlap } from './shape'

/** Half the size of the thing */
export const R = 2
/** Centimetres for each hole spacing in front of the distance sensor */
export const CM = 20

/** Where a sensor looks: x and y are the middle of its face on the drawing, half its width there. It gets wider by `spread` for each step ahead. `room`: what a person needs in front of it to try it. */
interface Eye { control: string; x: number; y: number; half: number; spread: number; depth: number; room: number }
export const EYES: Record<string, Eye> = {
  ir: { control: 'near', x: 3, y: .2, half: 2.4, spread: .15, depth: 3.5, room: 5 },
  pir: { control: 'move', x: 5, y: .4, half: 4, spread: .5, depth: 11, room: 5 },
  hcsr04: { control: 'cm', x: 9.5, y: .1, half: 7, spread: .2, depth: 20, room: 9.5 },
}
const eyeOf = (part: Part): Eye | undefined => Object.hasOwn(EYES, part.type) ? EYES[part.type] : undefined
export const sensorsIn = (p: Project) => p.parts.filter(eyeOf)

/** A point on the table as the sensor sees it: steps ahead of its face, and to the side */
export function seenFrom(p: Project, defs: Defs, part: Part, at: Pt): { ahead: number; side: number } {
  const e = EYES[part.type], a = defOf(defs, part)!.anchor, pl = placeOf(p, defs, part), q = turn([at[0] - pl.x, at[1] - pl.y], -pl.deg)
  return { ahead: e.y - q[1] - a[1], side: q[0] + a[0] - e.x }
}
/** The other way round: a point ahead of a sensor, on the table */
export function aheadOf(p: Project, defs: Defs, part: Part, ahead: number, side = 0): Pt {
  const e = EYES[part.type], a = defOf(defs, part)!.anchor, pl = placeOf(p, defs, part), q = turn([side + e.x - a[0], e.y - ahead - a[1]], pl.deg)
  return [q[0] + pl.x, q[1] + pl.y]
}
/** What a sensor makes of the thing standing here. Distance: 0 is nothing there. The others: is it in front? */
export function reads(p: Project, defs: Defs, part: Part, at: Pt): number | boolean {
  const e = EYES[part.type], { ahead, side } = seenFrom(p, defs, part, at), gap = Math.max(0, ahead - R), hit = ahead > 0 && gap <= e.depth + 1e-6 && Math.abs(side) <= e.half + ahead * e.spread
  return e.control === 'cm' ? hit ? Math.max(2, Math.round(gap * CM)) : 0 : hit
}
/** Corners of the area a sensor looks at */
export function zoneOf(p: Project, defs: Defs, part: Part, depth = EYES[part.type].depth + R): Pt[] {
  const { half, spread } = EYES[part.type], far = half + depth * spread
  return [[0, -half], [depth, -far], [depth, far], [0, half]].map(([a, s]) => aheadOf(p, defs, part, a, s))
}
export const boxAt = ([x, y]: Pt, more = 0): Box => ({ x0: x - R - more, y0: y - R - more, x1: x + R + more, y1: y + R + more })

/** A free place near the sensors: on no part, and seen by no sensor. `visible`: prefer what is on the screen now. */
export function homeFor(p: Project, defs: Defs, ways: Routes, visible: (b: Box) => boolean = () => true): Pt {
  const eyes = sensorsIn(p), parts = p.parts.map(x => boxOf(p, defs, x)), all = joinBoxes([...parts, ...eyes.map(x => around(zoneOf(p, defs, x, EYES[x.type].room))!)])!
  let best: Pt = [all.x1 + R + 1, all.y1 - R], least = Infinity
  for (let y = Math.floor(all.y0) - 5; y <= all.y1 + 5; y++) for (let x = Math.floor(all.x0) - 5; x <= all.x1 + 5; x++) {
    const at: Pt = [x, y], box = boxAt(at, .5); if (parts.some(b => overlap(b, box))) continue
    const seen = eyes.map(e => ({ e: EYES[e.type], ...seenFrom(p, defs, e, at) }))
    if (seen.some(({ e, ahead, side }) => ahead > -R && ahead - R < e.depth + 1 && Math.abs(side) < e.half + Math.max(0, ahead) * e.spread + R + .5)) continue
    const out = Math.max(0, all.x0 - box.x0, box.x1 - all.x1) + Math.max(0, all.y0 - box.y0, box.y1 - all.y1)
    const cost = Math.min(...seen.map(s => Math.hypot(s.ahead - 4, s.side))) + out * 4 + (visible(boxAt(at)) ? 0 : 100) + ([...ways.values()].some(r => toLine(r.pts, at).d < R + .7) ? 12 : 0)
    if (cost < least) { least = cost; best = at }
  }
  return best
}

type Value = number | boolean
/** Works controls for the thing. It writes only when what a sensor sees changes, so the person's own slider always counts until then. */
export function createTouch(read: (name: string) => Value, write: (name: string, v: Value) => void) {
  /** `ours`: this value was put there by the thing. `before`: what the person had set. */
  const all = new Map<string, { seen: Value; before: Value; ours: boolean }>()
  return {
    see(name: string, v: Value): boolean {
      const was = all.get(name), last = was?.seen ?? (typeof v === 'number' ? 0 : false); if (v === last) return false
      const now = read(name), before = was?.ours && now === last ? was.before : now
      if (typeof v === 'number') { write(name, v); all.set(name, { seen: v, before, ours: true }) }
      else if (v) { if (now !== true) write(name, true); all.set(name, { seen: v, before, ours: now !== true }) }
      // Switched on by the person already: it stays on
      else { if (was?.ours && now === true) write(name, false); all.set(name, { seen: v, before, ours: false }) }
      return true
    },
    /** The thing is gone: what it had set goes back, unless the person has changed it since */
    end() { for (const [name, t] of all) if (t.ours && read(name) === t.seen) write(name, t.before); all.clear() },
  }
}
