// The small drawing of a project: each part as a box where it stands
import { placeOf, refPos, turn, type Defs } from '../model/geometry'
import type { Project, Pt } from '../model/types'
import { PARTS } from '../parts'
import type { Picture } from './db'

const round = ([x, y]: Pt): Pt => [Math.round(x * 10) / 10, Math.round(y * 10) / 10]

export function pictureOf(p: Project, defs: Defs = PARTS): Picture {
  const parts = p.parts.map(part => {
    const def = Object.hasOwn(defs, part.type) ? defs[part.type] : undefined, pl = placeOf(p, defs, part)
    const [w, h] = def ? def.mount === 'stretch' ? [pl.span ?? 4, 1] : def.size : [6, 4], [ax, ay] = !def ? [0, 0] : def.mount === 'stretch' ? [0, 0.5] : def.anchor
    const at = ([[0, 0], [w, 0], [w, h], [0, h]] as Pt[]).map(([x, y]) => { const d = turn([x - ax, y - ay], pl.deg); return round([pl.x + d[0], pl.y + d[1]]) })
    return { at, group: !def ? 'unknown' : def.pins[0]?.hole ? 'Breadboard' : def.group }
  })
  const wires = p.wires.slice(0, 80).flatMap(w => {
    const a = refPos(p, defs, w.from), b = refPos(p, defs, w.to); return a && b ? [{ at: [a, ...w.bends, b].map(round), color: w.color }] : []
  })
  return { parts, wires }
}
