// On the workbench a circuit may have two boards, each with its own program, and one of them may have Wi-Fi. When there are too many the student says which one stays.
import { isAvr } from '../compiler/boards'
import { type Part, type Project, type Ref, splitRef } from '../model/types'
import { PARTS } from '../parts'
import { isBoard } from '../parts/boards'
import { addLoose, findRoom, moveParts, onlyOne, remove, taken } from './ops'
import { boxOf } from './shape'

export const boardsOf = (p: Project): Part[] => p.parts.filter(x => isBoard(x.type))
const MOST = 2
/** Can these kinds of board be in one circuit? */
export const together = (types: string[], bench: boolean) => types.length < 2 || bench && types.length <= MOST && types.filter(t => !isAvr(t)).length < 2

/** Keeps this board and takes the others away. Their wires go to the same pins of this one, where both boards are of the same family. */
export function keepBoard(p: Project, id: string): { project: Project; /** Wires that had no place any more */ lost: number } {
  const keep = p.parts.find(x => x.id === id)!, gone = boardsOf(p).filter(x => x.id !== id), pins = new Set(PARTS[keep.type].pins.map(q => q.id)); let q = p
  const to = (r: Ref): Ref => { const [at, pin] = splitRef(r), old = gone.find(x => x.id === at); return old && (old.type === keep.type || isAvr(old.type) && isAvr(keep.type)) && pins.has(pin) ? `${id}:${pin}` : r }
  for (const w of p.wires) {
    const from = to(w.from), end = to(w.to); if (from === w.from && end === w.to || from === end) continue
    const full = taken(q, x => x === w.id), free = (r: Ref, was: Ref) => r === was || !full.has(r) || !onlyOne(q, PARTS, r)
    if (free(from, w.from) && free(end, w.to)) q = { ...q, wires: q.wires.map(x => x.id === w.id ? { ...x, from, to: end, bends: [] } : x) }
  }
  const project = remove(q, PARTS, gone.map(x => x.id)); return { project, lost: p.wires.length - project.wires.length }
}

/** Takes this board from the parts and puts it where the old one is */
export function changeBoard(p: Project, type: string): { project: Project; lost: number } | null {
  const old = boardsOf(p)[0], middle = (x: Part) => { const b = boxOf(p, PARTS, x); return [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2] as [number, number] }, plugs = PARTS[type].mount !== 'base', bread = p.parts.find(x => PARTS[x.type]?.pins[0]?.hole)
  const place = (at: [number, number], plugged: boolean) => {
    const a = addLoose(p, PARTS, type, at); if (!a.ok) return null
    const kept = keepBoard(a.project, a.id), by = findRoom(kept.project, PARTS, [a.id], plugged), m = by && moveParts(kept.project, PARTS, [a.id], by)
    return m && !m.blocked ? { project: m.project, lost: kept.lost } : null
  }
  return (plugs && bread ? place(middle(old), true) ?? place(middle(bread), true) : null) ?? place(middle(old), false)
}
