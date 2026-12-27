// What the editor is doing right now. None of this is saved: the circuit itself is only in store.project.
import { computed, effect, signal, untracked } from '@preact/signals'
import { nudge, say } from '../app/bridge'
import { controls, edit, frame, faults, mode, project, run, selected } from '../app/store'
import { stopRun } from '../app/actions'
import type { Project, PropValue, Pt, Ref } from '../model/types'
import type { ControlDef } from '../parts/def'
import { isBoard } from '../parts/boards'
import { PARTS } from '../parts'
import { sim } from '../sim/client'
import type { Hit } from './hit'
import { addLoose, addWire, type Clip, copy, moveLead, type Moved, moveParts, moveWireEnd, paste, remove, whyNot } from './ops'
import { routeAll, type Routes } from './route'
import { around, type Box, boxOf, joinBoxes, middle } from './shape'
import { partName, pinName, placeName } from './words'

export type Hand =
  /** Parts being moved. `held`: the mouse button is down. `keys`: arrow keys move it. `fresh`: not in the circuit yet. */
  | { kind: 'carry'; base: Project; ids: string[]; from: Pt; by: Pt; fresh: boolean; held: boolean; keys: boolean; outside: boolean }
  | { kind: 'lead'; base: Project; id: string; pin: string; to: Pt }
  /** A wire being drawn, or one end of a wire being moved. `from` is the end that stays. */
  | { kind: 'wire'; from: Ref; bends: Pt[]; to: Pt; over: Ref | null; held: boolean; move?: { id: string; end: 'from' | 'to' } }
  | { kind: 'bend'; base: Project; id: string; pts: Pt[]; i: number; /** the whole straight piece after corner i moves, along x (0) or y (1) */ piece?: 0 | 1 }
  | { kind: 'box'; a: Pt; b: Pt; also: string[] }

/** Where the table is on the screen: left and top of its zero point in pixels, and pixels per hole */
export const cam = signal({ x: 60, y: 60, k: 14 })
export const size = signal({ w: 0, h: 0 })
export const hand = signal<Hand | null>(null)
export const hover = signal<Hit | null>(null)
/** Pins named in the From / To boxes */
export const marked = signal<Ref[]>([])
/** Moving dots on wires that carry current */
export const showCurrent = signal(true)
effect(() => { showCurrent.value = mode.value === 'advanced' })
export const readOnly = signal(false)
export const popover = signal<'value' | 'color' | 'help' | null>(null)
export const menu = signal<{ x: number; y: number } | null>(null)
export const typing = signal(false)
/** Goes up to put the cursor in the parts drawer's search box */
export const findPart = signal(0)
/** Read aloud by screen readers */
export const spoken = signal('')
export const tell = (text: string) => { spoken.value = spoken.peek() === text ? `${text}\u00a0` : text }

/** What a move would do if it ended here */
export const outcome = computed<Moved | null>(() => {
  const h = hand.value
  if (h?.kind === 'carry') return moveParts(h.base, PARTS, h.ids, h.by)
  if (h?.kind === 'lead') return moveLead(h.base, PARTS, h.id, h.pin, h.to)
  return null
})
/** The circuit as drawn: with the move in progress */
export const shown = computed<Project>(() => {
  const h = hand.value; if (!h) return project.value
  if (h.kind === 'carry') return h.outside ? project.value : outcome.value!.project
  if (h.kind === 'lead') return outcome.value!.project
  if (h.kind === 'bend') return h.base
  if (h.kind === 'wire' && h.move) return remove(project.value, PARTS, [h.move.id])
  return project.value
})
let lastRoutes: Routes | undefined
export const routes = computed(() => lastRoutes = routeAll(shown.value, PARTS, lastRoutes))

export const toWorld = (x: number, y: number): Pt => { const c = cam.peek(); return [(x - c.x) / c.k, (y - c.y) / c.k] }
/** Longest and shortest a hole spacing may look, in pixels */
const ZOOM = [4, 64]
export function zoomAt(by: number, x = size.peek().w / 2, y = size.peek().h / 2) {
  const c = cam.peek(), k = Math.min(ZOOM[1], Math.max(ZOOM[0], c.k * by)), r = k / c.k; fitted = false
  cam.value = { x: x - (x - c.x) * r, y: y - (y - c.y) * r, k }
}
let gliding = 0
/** Lets the view glide to where a button sends it. Anything else that moves the view wins. */
export function glide(go: () => void) {
  const from = cam.peek(); cancelAnimationFrame(gliding); go(); const to = cam.peek(); if (to === from || matchMedia('(prefers-reduced-motion:reduce)').matches) return
  const start = performance.now(); let last: typeof to = from; cam.value = from
  const step = (now: number) => {
    if (cam.peek() !== last) return
    const t = Math.min(1, (now - start) / 200), e = 1 - (1 - t) ** 3; if (t >= 1) { cam.value = to; return }
    cam.value = last = { x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e, k: from.k + (to.k - from.k) * e }; gliding = requestAnimationFrame(step)
  }
  gliding = requestAnimationFrame(step)
}
/** Nothing of the circuit can be seen */
export const lost = computed(() => { const b = everything(shown.value), c = cam.value, { w, h } = size.value; return !!b && w > 0 && (b.x1 * c.k + c.x < 12 || b.y1 * c.k + c.y < 12 || b.x0 * c.k + c.x > w - 12 || b.y0 * c.k + c.y > h - 12) })
export function pan(dx: number, dy: number) { const c = cam.peek(); fitted = false; cam.value = { ...c, x: c.x + dx, y: c.y + dy } }
export const everything = (p: Project): Box | null => {
  const b = joinBoxes(p.parts.map(x => boxOf(p, PARTS, x))), w = around([...routeAll(p, PARTS, lastRoutes).values()].flatMap(r => r.pts))
  return b && w ? joinBoxes([b, w]) : b
}
/** True while the view still shows the whole circuit, so a new window size keeps it whole */
let fitted = true
const EDGE = { top: 60, side: 20, bottom: 58 }
/** Table that must be seen besides the circuit: the space in front of the sensors while a thing can be moved there */
export const room = signal<Box | null>(null)
effect(() => { room.value; untracked(() => { if (fitted) fit() }) })
function show(b: Box, most: number) {
  const { w, h } = size.peek(); if (!w || !h) return
  const k = Math.max(ZOOM[0], Math.min(most, (w - EDGE.side * 2) / Math.max(1, b.x1 - b.x0), (h - EDGE.top - EDGE.bottom) / Math.max(1, b.y1 - b.y0))), c = middle(b)
  cam.value = { k, x: w / 2 - c[0] * k, y: (EDGE.top + h - EDGE.bottom) / 2 - c[1] * k }
}
export function fit() { const all = everything(project.peek()), b = all && room.peek() ? joinBoxes([all, room.peek()!]) : all; if (b) show(b, 24); else cam.value = { x: size.peek().w / 2 - 200, y: 80, k: 14 }; fitted = true }
/** `bars`: height of the buttons at the top and bottom, which may lie over things */
export const inView = (b: Box, bars = 0) => { const c = cam.peek(), { w, h } = size.peek(); return b.x0 * c.k + c.x >= 0 && b.y0 * c.k + c.y >= bars && b.x1 * c.k + c.x <= w && b.y1 * c.k + c.y <= h - bars }
/** The person's own zoom, from before a smaller window made it impossible. It comes back with the size it was made for. */
let own: { cam: typeof cam.value; w: number; h: number; now: typeof cam.value } | null = null
export function resized(w: number, h: number) {
  const s = size.peek(), c = cam.peek(), all = everything(project.peek()), whole = !!all && inView(all); size.value = { w, h }
  if (own && own.now === c && own.w === w && own.h === h) { cam.value = own.cam; fitted = false; own = null; return }
  if (fitted || !s.w) return fit()
  cam.value = { ...c, x: c.x + (w - s.w) / 2, y: c.y + (h - s.h) / 2 }
  if (whole && !inView(all!)) { fit(); own = { cam: c, w: s.w, h: s.h, now: cam.peek() } }
}
/** Moves the view only when some of this cannot be seen */
export function reveal(b: Box, least = 9) {
  const c = cam.peek(), { w, h } = size.peek(), l = b.x0 * c.k + c.x, r = b.x1 * c.k + c.x, t = b.y0 * c.k + c.y, u = b.y1 * c.k + c.y
  if (l >= 8 && t >= EDGE.top - 8 && r <= w - 8 && u <= h - EDGE.bottom + 8 && c.k >= least) return
  fitted = false
  if (r - l > w - EDGE.side * 2 || u - t > h - EDGE.top - EDGE.bottom || c.k < least) return show(b, Math.max(12, c.k))
  const dx = l < EDGE.side ? EDGE.side - l : r > w - EDGE.side ? w - EDGE.side - r : 0, dy = t < EDGE.top ? EDGE.top - t : u > h - EDGE.bottom ? h - EDGE.bottom - u : 0
  cam.value = { ...c, x: c.x + dx, y: c.y + dy }
}
effect(() => { cam.value; size.value; shown.value; untracked(nudge) })

/** May the wiring change now? If not, says what to do beside this place on the page. */
export function mayEdit(at: Element | { x: number; y: number }): boolean {
  if (readOnly.peek()) return false
  if (run.peek() === 'stopped') return true
  say('Stop the circuit to change the wiring', at, { label: 'Stop and edit', do: stopRun })
  return false
}
/** Changes the circuit in one undo step */
export function commit(next: Project, key?: string) { hand.value = null; edit(() => next, key) }

export interface PickUp { id?: string; props?: Record<string, PropValue>; /** arrow keys move it */ keys?: boolean; /** the mouse button is down */ held?: boolean }
/** Puts a new part in the hand. It follows the pointer until it is dropped. */
/** A board that was picked while another one is on the table: the page asks which one stays */
export const wanted = signal<{ type: string; at: Pt; more: PickUp } | null>(null)
/** `second`: the student said that both boards stay */
export function pickUp(type: string, at: Pt, more: PickUp = {}, second = false): boolean {
  if (!second && isBoard(type) && project.peek().parts.some(x => isBoard(x.type))) { wanted.value = { type, at, more }; return false }
  const made = addLoose(project.peek(), PARTS, type, at, more); if (!made.ok) { tell(made.why); return false }
  selected.value = []; popover.value = null; menu.value = null
  hand.value = { kind: 'carry', base: made.project, ids: [made.id], from: at, by: [0, 0], fresh: true, held: !!more.held, keys: !!more.keys, outside: !more.keys }
  tell(`${partName(made.project, PARTS, made.id)} in hand. ${more.keys ? 'Arrow keys move it. Enter drops it.' : ''}`); return true
}
/** Ends a move here. Returns the reason if it cannot. */
export function drop(): string | null {
  const h = hand.peek(), o = outcome.peek(); if (!h || !o || h.kind !== 'carry' && h.kind !== 'lead') return null
  if (o.blocked) return o.blocked
  const ids = h.kind === 'carry' ? h.ids : [h.id]
  if (o.project !== h.base || h.kind === 'carry' && h.fresh) { commit(o.project); if (ids.length === 1) tell(`${partName(o.project, PARTS, ids[0])} placed ${placeName(o.project, PARTS, ids[0])}`); else tell(`${ids.length} parts placed`) } else hand.value = null
  selected.value = ids; return null
}
export function cancel() { if (hand.peek()) { hand.value = null; tell('Cancelled') } }

/** Tries to end the wire in hand on a pin. Returns the reason if it cannot. */
export function endWire(to: Ref): string | null {
  const h = hand.peek(); if (h?.kind !== 'wire') return null
  const p = project.peek(), r = h.move ? moveWireEnd(p, PARTS, h.move.id, h.move.end, to) : addWire(p, PARTS, h.from, to, h.bends); if (!r.ok) return r.why
  commit(r.project); const w = r.project.wires.find(x => x.id === r.id)!
  tell(`Wire from ${pinName(r.project, PARTS, w.from)} to ${pinName(r.project, PARTS, w.to)}`); return null
}
export const whyNotHere = (h: Extract<Hand, { kind: 'wire' }>, to: Ref) => whyNot(project.peek(), PARTS, to, h.move?.id)

let clip: Clip | null = null
export const hasClip = () => !!clip?.parts.length
export function copySelected() { const c = copy(project.peek(), PARTS, selected.peek()); if (c.parts.length) { clip = c; tell(`${c.parts.length} ${c.parts.length === 1 ? 'part' : 'parts'} copied`) } }
/** The copied parts follow the pointer, starting under it */
export function pasteAt(at: Pt | null) {
  if (!clip) return; const made = paste(project.peek(), clip); if (!made.ok) return tell(made.why)
  const c = middle(joinBoxes(made.project.parts.filter(x => made.ids.includes(x.id)).map(x => boxOf(made.project, PARTS, x)))!)
  selected.value = []; hand.value = { kind: 'carry', base: made.project, ids: made.ids, from: c, by: at ? [at[0] - c[0], at[1] - c[1]] : [2, 2], fresh: true, held: false, keys: !at, outside: false }
}
export function deleteSelected() {
  const ids = selected.peek(); if (!ids.length) return; const p = project.peek(), n = ids.length, name = p.parts.some(x => x.id === ids[0]) ? partName(p, PARTS, ids[0]) : 'Wire'
  selected.value = []; popover.value = null; commit(remove(p, PARTS, ids)); tell(n === 1 ? `${name} deleted` : `${n} things deleted`)
}

export const controlValue = (id: string, c: ControlDef): number | boolean => controls.value[`${id}.${c.id}`] ?? (c.kind === 'press' ? false : c.default)
export function setControl(id: string, c: ControlDef, value: number | boolean) {
  const v = c.kind === 'slider' ? Math.min(c.max, Math.max(c.min, Math.round((value as number) / c.step) * c.step)) : value, clean = typeof v === 'number' ? +v.toFixed(6) : v
  if (controls.peek()[`${id}.${c.id}`] === clean) return
  controls.value = { ...controls.peek(), [`${id}.${c.id}`]: clean }; sim.control(id, c.id, clean)
}
/** Swaps a damaged part for a new one */
export function replacePart(id: string) {
  sim.replacePart(id); faults.value = faults.peek().filter(f => !(f.at.part === id && f.level === 'part'))
  const f = frame.peek(); if (f?.parts[id]) frame.value = { ...f, parts: { ...f.parts, [id]: { ...f.parts[id], broken: false } } }
  tell(`${partName(project.peek(), PARTS, id)} replaced`)
}
