// Names of pins, holes and parts inside a sentence
import { defOf } from '../editor/shape'
import { lower, partName } from '../editor/words'
import { type Project, type Ref, partOf, splitRef } from '../model/types'
import { PARTS } from '../parts'
import { isBoard, isBread } from '../parts/boards'

/** "LED 2", "distance sensor" */
export const short = (p: Project, id: string) => lower(partName(p, PARTS, id)).replace(/ \([^)]*\)/, '')
/** "the LED", but "LED 2" */
export const the = (p: Project, id: string) => { const n = short(p, id); return /\d$/.test(partName(p, PARTS, id)) && p.parts.filter(x => x.type === partOf(p, id)?.type).length > 1 ? n : `the ${n}` }

const RAIL = /^([tb])([pn])(\d+)$/
/** "pin 13 on the board", "j4 on the breadboard", "the red wire (+) of the DC motor" */
export function end(p: Project, r: Ref): string {
  const [id, pin] = splitRef(r), part = partOf(p, id), def = defOf(PARTS, part), q = def?.pins.find(x => x.id === pin); if (!q || !def) return `${pin} on ${the(p, id)}`
  const alone = p.parts.filter(x => x.type === part!.type).length < 2, where = isBoard(def.type) ? alone ? 'the board' : `board ${partName(p, PARTS, id).split(' ').at(-1)}` : isBread(def.type) ? the(p, id) : ''
  if (q.hole) { const m = RAIL.exec(pin); return m ? `the ${m[1] === 't' ? 'top' : 'bottom'} ${m[2] === 'p' ? '+' : '-'} line (hole ${m[3]})${alone ? '' : ` on ${where}`}` : `${pin} on ${where}` }
  return where ? `${lower(q.name)} on ${where}` : /^(\w+ ){0,3}(wire|leg|end|side)\b/i.test(q.name) ? `the ${lower(q.name)} of ${the(p, id)}` : `${q.name.replace(/ \(.*/, '')} on ${the(p, id)}`
}
export const cap = (s: string) => s && s[0].toUpperCase() + s.slice(1)
/** The same at the start of a sentence. Hole names keep their small letter. */
export const start = (p: Project, r: Ref) => { const t = end(p, r); return /^[a-j]\d/.test(t) ? `Hole ${t}` : cap(t) }
