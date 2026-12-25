// Small helpers so a lesson file reads like a parts list, a wire list and a story.
import { refPos } from '../../model/geometry'
import { type Part, type Project, type Pt, type PropValue, type Ref, ref, type Rot, splitRef, type Wire, type WireColor } from '../../model/types'
import { PARTS } from '../../parts'
import type { EspBoard } from '../../compiler/boards'
import type { Check, CheckStep, Expect, Point, Step } from '../types'

type Fix = Extract<Step, { kind: 'fix' }>
type Task = Extract<Step, { kind: 'build' }>['tasks'][number]

/** A breadboard hole: h('a5'), or a rail hole: h('tn15') */
export const h = (hole: string): Ref => ref('bb1', hole)
export const u = (pin: string): Ref => ref('uno', pin)
/** A pin of the ESP board, in projects that start from ESP32 */
export const e = (pin: string): Ref => ref('esp', pin)

/** The board, and the breadboard below it. Column 16 is right under 5V, column 17 under the first GND. */
export const BOARD: Part[] = [{ id: 'uno', type: 'uno', at: [0, 0], rot: 0 }, { id: 'bb1', type: 'breadboard', at: [-2, 28], rot: 0 }]
/** The same place on the table with an ESP32. Its lower pins are right above columns 9 (3V3) to 23. */
export const ESP32: Part[] = [{ id: 'esp', type: 'esp32', at: [4, 8], rot: 0 }, BOARD[1]]

/** Two legs that reach any two holes: resistor, diode */
export const reach = (type: string, id: string, a: string, b: string, props?: Record<string, PropValue>): Part =>
  ({ id, type, leads: { [PARTS[type].pins[0].id]: h(a), [PARTS[type].pins[1].id]: h(b) }, ...(props && { props }) })
export const resistor = (id: string, a: string, b: string, ohms = 220) => reach('resistor', id, a, b, { ohms })

/** A part with fixed legs. `holes` are in the order of its pins. Turned half round, so its body hangs below its legs and the holes above stay free for wires. */
export const plug = (type: string, id: string, holes: string[], props?: Record<string, PropValue>, rot: Rot = 180): Part =>
  ({ id, type, rot, leads: Object.fromEntries(PARTS[type].pins.map((p, i) => [p.id, h(holes[i])])), ...(props && { props }) })
export const led = (id: string, long: string, short: string, color = 'red') => plug('led', id, [long, short], { color })
/** Across the middle gap, left side in column c, right side in column c + 2 */
export const button = (id: string, c: number) => plug('button', id, [`f${c}`, `e${c}`, `f${c + 2}`, `e${c + 2}`], undefined, 0)
export const stand = (type: string, id: string, at: Pt, props?: Record<string, PropValue>): Part => ({ id, type, at, rot: 0, ...(props && { props }) })

/** [from, to, colour, bends]. Without bends, wires from the board find their own way round it. */
export type W = [from: Ref, to: Ref, color?: WireColor, bends?: Pt[]]
const SIGNAL: WireColor[] = ['yellow', 'green', 'blue', 'violet', 'white']

export function project(title: string, code: string, parts: Part[], wires: W[], board = BOARD): Project {
  const p: Project = {
    format: 'banao', formatVersion: 1, meta: { title, author: 'Banao', notes: '' }, parts: [...board, ...parts], wires: [],
    code: [{ name: 'sketch.ino', text: code }], view: { mode: '2d', center: [14, 24], zoom: 1 },
  }
  let next = 0
  p.wires = wires.map(([from, to, color, bends], i): Wire => {
    const pins = [from, to].map(r => splitRef(r)), has = (re: RegExp) => pins.some(([id, pin]) => (id === board[0].id ? re.test(pin) : /^[tb]/.test(pin) && re.test(pin[1] === 'n' ? 'GND' : '5V')))
    return { id: `w${i + 1}`, from, to, color: color ?? (has(/^GND/) ? 'black' : has(/^(5V|3V3|VIN)$/) ? 'red' : SIGNAL[next++ % SIGNAL.length]), bends: bends ?? [] }
  })
  const free = p.wires.filter((_, i) => !wires[i][3])
  const bent = new Map(route(p, free).map(([w, b]) => [w.id, b]))
  p.wires = p.wires.map(w => bent.has(w.id) ? { ...w, bends: bent.get(w.id)! } : w)
  return p
}

/** Lanes for wires that start at the board: pins on its far side go round the right-hand end, so no wire lies on the board */
function route(p: Project, wires: Wire[]): [Wire, Pt[]][] {
  const LANE = 0.9, board = p.parts[0], top = board.at![1], middle = top + PARTS[board.type].size[1] / 2
  const from = wires.filter(w => splitRef(w.from)[0] === board.id).map(w => ({ w, a: refPos(p, PARTS, w.from)!, b: refPos(p, PARTS, w.to)! }))
  const near = from.filter(x => x.a[1] > middle).sort((x, y) => Math.sign(x.b[0] - x.a[0]) * x.a[0] - Math.sign(y.b[0] - y.a[0]) * y.a[0] || x.a[0] - y.a[0])
  const far = from.filter(x => x.a[1] <= middle).sort((x, y) => y.a[0] - x.a[0])
  const out: [Wire, Pt[]][] = [], lanes: [number, number][][] = []
  for (const { w, a, b } of near) {
    if (Math.abs(a[0] - b[0]) < 0.1) continue
    const lo = Math.min(a[0], b[0]) - 0.6, hi = Math.max(a[0], b[0]) + 0.6
    let i = lanes.findIndex(l => l.every(([p, q]) => q < lo || p > hi)); if (i < 0) i = lanes.push([]) - 1
    lanes[i].push([lo, hi]); const y = 22 + i * LANE; out.push([w, [[a[0], y], [b[0], y]]])
  }
  far.forEach(({ w, a, b }, i) => {
    const y = 22 + (lanes.length + i) * LANE, x = 28 + i * LANE
    out.push([w, [[a[0], top - 1 - i * LANE], [x, top - 1 - i * LANE], [x, y], [b[0], y]]])
  })
  return out
}

/** The same, with an ESP board in place of the Uno. Its wires find their own way. */
export function esp(type: EspBoard, title: string, code: string, parts: Part[], wires: W[]): Project {
  const p = project(title, code, parts, wires.map(([a, b, color]): W => [a, b, color, []]))
  return { ...p, parts: p.parts.map(x => x.id === 'uno' ? { id: 'esp', type, at: [4, 8], rot: 0 } : x) }
}

/** One wire for the student to add. The page points at both ends. */
export const add = (say: string, from: Ref, to: Ref, here = 'Click here first', there = 'Then click here'): Task =>
  ({ say, need: { joined: [from, to] }, from: { at: { ref: from }, say: here }, to: { at: { ref: to }, say: there }, wire: [from, to] })
/** The circuit after the student has added every wire in the build step. `bends` can shape the wire of a task, by its number from 0. */
export const withTasks = (p: Project, tasks: Task[], bends: Record<number, Pt[]> = {}): Project =>
  project(p.meta.title, p.code[0].text, p.parts.slice(BOARD.length), [...p.wires.map(again), ...tasks.flatMap((t, i): W[] => t.wire ? [[...t.wire, undefined, bends[i]]] : [])], p.parts.slice(0, BOARD.length))
/** Wires from the board to the breadboard find their way again. The others keep their shape. */
const again = (w: Wire): W => [w.from, w.to, w.color, ['uno', 'esp'].includes(splitRef(w.from)[0]) && splitRef(w.to)[0] === 'bb1' ? undefined : w.bends]
/** The same circuit with some parts or wires changed */
export function vary(p: Project, change: { part?: Part; wire?: [id: string, from: Ref, to: Ref]; without?: string }): Project {
  const parts = p.parts.filter(x => x.id !== change.without).map(x => x.id === change.part?.id ? change.part : x).slice(BOARD.length)
  const wires = p.wires.filter(w => w.id !== change.without).map((w): W => {
    return again(change.wire?.[0] === w.id ? { ...w, from: change.wire[1], to: change.wire[2] } : w)
  })
  return project(p.meta.title, p.code[0].text, parts, wires, p.parts.slice(0, BOARD.length))
}

export const wait = (seconds: number): CheckStep => ({ wait: seconds })
export const set = (values: Record<string, number | boolean>): CheckStep => ({ set: values })
/** Types text for the board into the box under the Serial monitor, and clicks Send */
export const send = (text: string): CheckStep => ({ send: text })
/** Clicks Restart */
export const restart: CheckStep = { restart: true }
/** Moves controls and goes on counting blinks and text */
export const also = (values: Record<string, number | boolean>): CheckStep => ({ set: values, keep: true })
export const see = (what: Expect, otherwise: string): CheckStep => ({ expect: what, else: otherwise })
export const at = (say: string, target: Point['at']): Point => ({ at: target, say })
export const hints = (...x: Fix['hints']): Fix['hints'] => x

/** Fully on, on at all, and off, for the lights in these lessons (1 is what a 220 ohm resistor gives) */
export const full = (id: string): Expect => ({ part: id, key: 'bright', above: 0.6 })
export const lit = (id: string): Expect => ({ part: id, key: 'bright', above: 0.05 })
export const dark = (id: string): Expect => ({ part: id, key: 'bright', below: 0.02 })
export const sounds = (id: string): Expect => ({ part: id, key: 'hz', above: 20 })
/** What a screen with two lines shows: its 32 letters, first line and then second line */
export const shows = (id: string, like: string): Expect => ({ part: id, key: 'text', like })
export const quiet = (id: string): Expect => ({ part: id, key: 'hz', below: 20 })

/** The part of a program that a guided edit starts from */
export const swap = (code: string, from: string, to: string): string => {
  if (!code.includes(from)) throw new Error(`The code has no "${from}"`)
  return code.replace(from, () => to)
}
/** Light level (0 to 1) that makes the light sensor give about this number (0 to 1023). The sensor's number falls when it gets brighter. */
export const lightFor = (value: number) => Math.round((1 - value / 1023) * 100) / 100
export type { Check }
