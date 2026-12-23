// The everyday thing that stands on the table while the circuit runs. Moved in front of a sensor, it works that sensor's control. It is never saved.
import { effect, signal, untracked } from '@preact/signals'
import { project, run } from '../app/store'
import { type Part, partOf, type Pt } from '../model/types'
import { PARTS } from '../parts'
import { boxAt, createTouch, EYES, homeFor, R, reads, sensorsIn, zoneOf } from './seen'
import { around, joinBoxes } from './shape'
import { cam, controlValue, inView, reveal, room, routes, setControl, size, tell, toWorld } from './state'
import { lower, partName } from './words'

export const KINDS = { ball: 'Ball', cup: 'Cup', car: 'Toy car', cat: 'Cat' }
export type Kind = keyof typeof KINDS
export interface Thing { kind: Kind; at: Pt }
export const thing = signal<Thing | null>(null)
/** In the hand, or moved with the keyboard: the areas in front of the sensors are shown */
export const held = signal(false)
/** What it says beside itself */
export const says = signal('')
const controlOf = (name: string) => { const [id, c] = name.split('.'); return { id, c: PARTS[partOf(project.peek(), id)?.type ?? '']?.controls.find(x => x.id === c) } }
const touch = createTouch(name => { const { id, c } = controlOf(name); return c ? controlValue(id, c) : false }, (name, v) => { const { id, c } = controlOf(name); if (c) setControl(id, c, v) })
/** Height of the buttons over the top and the bottom of the table */
const BARS = 46
/** A sensor notices movement only while the thing moves, and a moment longer */
const STILL = 600
let timer = 0, still = 0, found = false

const nameOf = (part: Part) => lower(partName(project.peek(), PARTS, part.id).replace(/ \(.*?\)/, ''))
const invite = () => `Drag me in front of ${sensorsIn(project.peek()).length === 1 ? 'the' : 'a'} sensor`
function look(at: Pt, moving: boolean) {
  const p = project.peek(), words: string[] = [], long: string[] = []
  for (const part of sensorsIn(p)) {
    const v = reads(p, PARTS, part, at), name = `${part.id}.${EYES[part.type].control}`, sees = part.type === 'pir' ? v === true && moving : v
    const news = touch.see(name, sees); if (v) { const say = typeof v === 'number' ? `${v} cm away` : part.type !== 'pir' ? 'It sees me' : moving ? 'It sees me move' : 'I stand still'; found = true; words.push(say); long.push(`In front of the ${nameOf(part)}: ${say}`) }
    if (news && !v) tell(`The ${nameOf(part)} sees nothing`)
  }
  const text = words.join('. ') || (found ? '' : invite()); if (text !== says.peek()) { says.value = text; if (long.length) tell(long.join('. ')) }
}
/** Puts it down here, or as near as the visible table allows */
export function moveThing(to: Pt) {
  const t = thing.peek(); if (!t) return
  const s = size.peek(), k = cam.peek().k, edge = R * k + 8, a = toWorld(edge, BARS + edge), b = toWorld(s.w - edge, s.h - BARS - edge), at: Pt = [Math.max(a[0], Math.min(b[0], to[0])), Math.max(a[1], Math.min(b[1], to[1]))]
  if (Math.hypot(at[0] - t.at[0], at[1] - t.at[1]) < .02) return
  thing.value = { ...t, at }; look(at, true); clearTimeout(still); still = window.setTimeout(() => { const now = thing.peek(); if (now) look(now.at, false) }, STILL)
}

function come() {
  const p = project.peek(); if (run.peek() !== 'running' || !sensorsIn(p).length) return
  // First the view makes room in front of the sensors, then the thing looks for a place in it
  const front = joinBoxes(sensorsIn(p).map(x => around(zoneOf(p, PARTS, x, EYES[x.type].room))!))!; room.value = front
  const names = Object.keys(KINDS) as Kind[], at = homeFor(p, PARTS, routes.peek(), b => !size.peek().w || inView(b, BARS))
  thing.value = { kind: names[Math.floor(Math.random() * names.length)], at }; says.value = invite()
  room.value = joinBoxes([boxAt(at), front])
  if (size.peek().w && !inView(boxAt(at))) reveal(boxAt(at))
}
function leave() { clearTimeout(timer); clearTimeout(still); touch.end(); thing.value = null; held.value = false; says.value = ''; room.value = null; found = false }
// The side panel opens first, so that the thing finds its place on the table that is left
effect(() => { const on = run.value === 'running'; untracked(() => { leave(); if (on) timer = window.setTimeout(come, 150) }) })
