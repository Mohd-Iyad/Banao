import type { Defs } from '../model/geometry'
import { buildNets, type Nets } from '../model/nets'
import { partOf, type Project, type Ref, splitRef, type WireColor } from '../model/types'
import { defOf } from './shape'

export const COLORS: { id: WireColor; name: string }[] = [
  { id: 'black', name: 'Black' }, { id: 'red', name: 'Red' }, { id: 'orange', name: 'Orange' }, { id: 'yellow', name: 'Yellow' },
  { id: 'green', name: 'Green' }, { id: 'blue', name: 'Blue' }, { id: 'violet', name: 'Violet' }, { id: 'white', name: 'White' },
]
const SIGNAL: WireColor[] = ['yellow', 'green', 'blue', 'violet', 'white']

/** Black for ground, red for 5 V, orange for 3.3 V. Null for everything else. */
export function powerColor(p: Project, defs: Defs, ends: Ref[], nets: Nets = buildNets(p, defs)): WireColor | null {
  let ground = false, v5 = false, v3 = false, softGround = false, softPower = false
  for (const end of ends) for (const r of nets.groups[nets.of(end)] ?? [end]) {
    const [id, pin] = splitRef(r), def = defOf(defs, partOf(p, id)), role = def?.pins.find(x => x.id === pin)
    if (!def || !role) continue
    const source = def.group === 'Boards' || def.group === 'Power'
    if (role.hole) { if (/^[tb]n\d/.test(pin)) softGround = true; else if (/^[tb]p\d/.test(pin)) softPower = true; continue }
    if (role.role === 'ground') { if (source) ground = true; else softGround = true }
    else if (source && pin === '3V3') v3 = true
    else if (role.role === 'power' && !['AREF', 'RESET'].includes(pin)) { if (source) v5 = true; else softPower = true }
  }
  return ground ? 'black' : v3 ? 'orange' : v5 ? 'red' : softGround ? 'black' : softPower ? 'red' : null
}
export function autoColor(p: Project, defs: Defs, from: Ref, to: Ref, nets?: Nets): WireColor {
  const fixed = powerColor(p, defs, [from, to], nets); if (fixed) return fixed
  const count = (c: WireColor) => p.wires.reduce((n, w) => n + (w.color === c ? 1 : 0), 0)
  return SIGNAL.reduce((best, c) => count(c) < count(best) ? c : best)
}
