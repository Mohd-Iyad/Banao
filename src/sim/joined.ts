// Can what one board does reach the pins of another? Through a wire, or through any part that sits between them. Shared power does not count.
import type { Nets } from '../model/nets'
import { type Project, ref, splitRef } from '../model/types'
import { codePin, isBoard, isBread } from '../parts/boards'

const SUPPLIES = ['battery9v', 'supply']
export const joinedPins = (p: Project, nets: Nets, boards: string[]) => reach(p, nets, boards).some(s => s.size > 1)
/** Pins that another board reaches although the two share no GND: what arrives there means nothing */
export function strangePins(p: Project, nets: Nets, boards: string[]): Set<string> {
  const ground = (id: string) => nets.of(ref(id, 'GND.1'))
  return new Set(reach(p, nets, boards).filter(s => new Set([...s.keys()].map(ground)).size > 1).flatMap(s => [...s.values()].flat()))
}
/** For each group of pins that reach each other: the pins of each board in it */
function reach(p: Project, nets: Nets, boards: string[]): Map<string, string[]>[] {
  if (boards.length < 2) return []
  const types = new Map(p.parts.map(x => [x.id, x.type])), up = nets.groups.map((_, i) => i), top = (i: number): number => up[i] === i ? i : up[i] = top(up[i])
  const power = nets.groups.map(g => g.some(r => { const [id, pin] = splitRef(r), t = types.get(id); return isBoard(t) ? !codePin(t, pin) : SUPPLIES.includes(t!) })), one = new Map<string, number>(), seen = new Map<number, Map<string, string[]>>()
  nets.groups.forEach((g, i) => { if (!power[i]) for (const r of g) { const [id] = splitRef(r), t = types.get(id); if (isBoard(t) || isBread(t)) continue; const n = one.get(id); if (n === undefined) one.set(id, i); else up[top(i)] = top(n) } })
  nets.groups.forEach((g, i) => { if (!power[i]) for (const r of g) { const [id] = splitRef(r); if (boards.includes(id)) { const at = top(i), s = seen.get(at) ?? new Map<string, string[]>(); seen.set(at, s.set(id, [...s.get(id) ?? [], r])) } } })
  return [...seen.values()]
}
