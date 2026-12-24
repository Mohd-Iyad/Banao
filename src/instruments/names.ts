import { isBread } from '../parts/boards'
import { project } from '../app/store'
import { pinName } from '../editor/words'
import { type Ref, splitRef } from '../model/types'
import { PARTS } from '../parts'

/** What to type for this point: "uno A0", "a10", "led1 A" */
export function typed(r: Ref): string {
  const [id, pin] = splitRef(r), p = project.value, part = p.parts.find(x => x.id === id)
  return isBread(part?.type) && p.parts.filter(x => isBread(x.type)).length === 1 ? pin : `${id} ${pin}`
}
/** How to say it in a sentence: "A0", "hole a10", "LED, long leg (+)" */
export const said = (r: Ref) => { const p = project.value; return `${isBread(p.parts.find(x => x.id === splitRef(r)[0])?.type) ? 'hole ' : ''}${pinName(p, PARTS, r)}` }
