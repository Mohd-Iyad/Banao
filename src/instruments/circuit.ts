// Plain questions about the wiring, for the meter, the oscilloscope and the schematic.
import { isBoard, isBread } from '../parts/boards'
import type { Defs } from '../model/geometry'
import type { Nets } from '../model/nets'
import { type Project, type Ref, partOf, ref, splitRef } from '../model/types'

/** Sides of a part with nothing between them, not even inside */
const APART: Record<string, string[][]> = { relay: [['VCC', 'GND', 'IN'], ['COM', 'NO', 'NC']] }
const onBread = (p: Project, r: Ref) => isBread(partOf(p, splitRef(r)[0])?.type)
/** Pins of real parts in the same group as this point */
export const partPins = (p: Project, nets: Nets, r: Ref): Ref[] => (nets.groups[nets.of(r)] ?? []).filter(x => !onBread(p, x))

/** Number of the separate circuit each group belongs to. A volt can only be measured inside one circuit. */
export function islands(p: Project, defs: Defs, nets: Nets): number[] {
  const up = nets.groups.map((_, i) => i), root = (i: number): number => up[i] === i ? i : up[i] = root(up[i])
  for (const part of p.parts) {
    const def = defs[part.type]; if (!def || isBread(part.type)) continue
    for (const side of APART[part.type] ?? [def.pins.map(q => q.id)]) for (const q of side) up[root(nets.of(ref(part.id, q)))] = root(nets.of(ref(part.id, side[0])))
  }
  return up.map((_, i) => root(i))
}
/** The usual place for the black tip: the board's ground, or the - side of the power */
export function groundPoint(p: Project, defs: Defs): Ref | null {
  const all = p.parts.flatMap(x => (isBread(x.type) ? [] : defs[x.type]?.pins ?? []).map(q => ({ part: x, q, r: ref(x.id, q.id) })))
  const uno = all.filter(x => isBoard(x.part.type) && x.q.role === 'ground'), wired = new Set(p.wires.flatMap(w => [w.from, w.to]))
  return (uno.find(x => wired.has(x.r)) ?? all.find(x => !isBoard(x.part.type) && x.q.id === '-' && x.q.role === 'ground') ?? uno[0])?.r ?? null
}
