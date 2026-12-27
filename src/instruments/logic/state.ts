// The logic analyser's settings, its recording, and how it talks to the simulation
import { computed, effect, signal } from '@preact/signals'
import { frame, instrumentsOpen, nets, project, run } from '../../app/store'
import { boardOf } from '../../parts/boards'
import { type Ref, ref } from '../../model/types'
import { sim } from '../../sim/client'
import { logicPoints as points } from '../probe'
import { tab } from '../tabs'
import { DIVS } from '../scope/wave'
import { Capture } from './capture'
import { after, cut, type Item, type Read, readI2C, readSerial, readSpi, type Style, type Wave } from './decode'

export { points }
export const TIMES = [1e-6, 2e-6, 5e-6, 10e-6, 20e-6, 50e-6, 100e-6, 200e-6, 500e-6, 1e-3, 2e-3, 5e-3, 10e-3, 20e-3, 50e-3, 100e-3, 200e-3, 500e-3]
export const LINES = 8
/** Seconds in one square */
export const square = signal(1e-3)
/** The moment at the left edge while the picture is held, or null while it follows the circuit */
export const held = signal<number | null>(null)
export type Kind = 'off' | 'serial' | 'i2c' | 'spi'
/** Which line has which job. -1: none. */
export const reader = signal({ kind: 'off' as Kind, style: 'letters' as Style, speed: 9600, wire: 0, data: 0, clock: 1, spiClock: 0, spiData: 1, select: -1, up: true, top: true })
export const setReader = (r: Partial<typeof reader.value>) => { reader.value = { ...reader.value, ...r } }
/** Stop at the next time a line changes */
export const stopper = signal<{ on: boolean; line: number; up: boolean }>({ on: false, line: 0, up: false })
export const lines = signal<{ on: boolean; at: [number, number] }>({ on: false, at: [3, 7] })
export const setPoint = (i: number, r: Ref | null) => { points.value = points.value.map((x, k) => k === i ? r : x) }
export const there = computed(() => points.value.map(r => !!r && nets.value.of(r) >= 0))

const capture = new Capture()
/** Goes up when the recording has something new */
export const news = signal(0)
let since = 0, hit: number | null = null

/** The moment at the left edge now */
export function left(): number {
  if (held.value !== null) return held.value
  news.value; const wide = square.value * DIVS, last = capture.newest
  // When it is quiet, the picture stays on the last thing that happened
  return last !== null && capture.to - last > wide * .9 ? last - wide * .9 : capture.to - wide
}
/** What the page shows while the picture moves: it changes only a few times a second, so that people can read it */
export const seen = { from: null as number | null }
const edge = () => held.peek() ?? seen.from ?? left()
export const hold = () => { if (held.peek() === null) held.value = edge() }
export const follow = () => { capture.clear(); held.value = null; news.value = news.peek() + 1 }
export function zoom(by: 1 | -1, at = .5) {
  const old = square.peek(), i = TIMES.indexOf(old), next = TIMES[Math.min(TIMES.length - 1, Math.max(0, i + by))]; if (next === old) return
  if (held.peek() !== null || run.peek() !== 'running') held.value = edge() + (old - next) * DIVS * at
  square.value = next
}
export function move(squares: number) {
  hold(); const wide = square.peek() * DIVS, want = held.peek()! + squares * square.peek(); held.value = Math.min(Math.max(want, capture.from - wide * .1), Math.max(capture.from, capture.to - wide * .1))
}
/** Go to the next or the last change that cannot be seen now */
export function jump(way: 1 | -1) {
  const from = edge(), wide = square.peek() * DIVS; let best: number | null = null
  for (let i = 0; i < LINES; i++) { const w = capture.wave(i); if (!w) continue; const c = way > 0 ? cut(w, from + wide, Infinity).edges[0] : Array.from(cut(w, -Infinity, from).edges).at(-1); if (c !== undefined && (best === null || (way > 0 ? c < best : c > best))) best = c }
  if (best !== null) held.value = way > 0 ? best - wide * .1 : best - wide * .9
}
export const arm = (on: boolean) => { stopper.value = { ...stopper.peek(), on }; if (on) follow(); since = capture.to; hit = null }

export const view = computed(() => { news.value; const from = left(), to = from + square.value * DIVS; return { from, to, waves: points.value.map((r, i) => r ? capture.wave(i) : null).map(w => w && w.to > w.from ? cut(w, from, to) : null), begin: capture.from, end: capture.to, loose: capture.loose, empty: capture.empty } })

/** At most this many changes are read at a time, or the page would get slow */
const READ = 24_000, EARLIER = 1500
/** What the reader makes of the part on screen, and of a bit before it, so that it can find its place */
export function read(): { read: Read; items: Item[]; busy: boolean } {
  const r = reader.value, v = view.value, need = r.kind === 'serial' ? [r.wire] : r.kind === 'i2c' ? [r.data, r.clock] : r.kind === 'spi' ? [r.spiClock, r.spiData, ...(r.select >= 0 ? [r.select] : [])] : []
  const w = need.map(i => points.value[i] ? capture.wave(i) : null), none = { read: { is: 'none' } as Read, items: [], busy: false }; if (!need.length || w.some(x => !x)) return none
  let from = v.from; const busy = Math.max(...w.map(x => cut(x!, v.from, v.to).edges.length))
  if (w.every(x => x!.edges.length < READ)) from = capture.from
  else for (const x of w) { const before = cut(x!, -Infinity, v.from).edges; if (before.length) from = Math.min(from, before[Math.max(0, before.length - EARLIER)] - 1e-9) }
  // Everything seen so far counts when it is short: a wrong speed shows sooner that way
  const to = Math.max(v.to, capture.to), all = w.map(x => cut(x!, from, to)) as Wave[]
  if (busy > READ) return { ...none, busy: true }
  const some = all.map(x => x.edges.length > READ ? cut(x, from, v.to) : x), end = Math.min(...some.map(x => x.to)), part = some.map(x => ({ ...x, to: end }))
  const got = r.kind === 'serial' ? readSerial(part[0], r.speed) : r.kind === 'i2c' ? readI2C(part[0], part[1]) : readSpi(part[0], part[1], part[2] ?? null, r)
  return { read: got, items: got.is === 'ok' ? got.items.filter(x => x.to >= v.from && x.from <= v.to) : [], busy: false }
}

/** The simulation only records while the logic analyser can be seen and the picture follows it */
export function startLogic() {
  const stops = [
    effect(() => { const on = instrumentsOpen.value && tab.value === 'logic' && held.value === null && there.value.some(Boolean), set = { on, points: points.value.map((r, i) => there.value[i] ? r : null) }; sim.logic(set) }),
    effect(() => { if (run.value === 'compiling') { capture.clear(); held.value = null; hit = null; since = 0; news.value = news.peek() + 1 } }),
    effect(() => {
      const c = frame.value?.logic; if (!c || held.peek() !== null) return
      capture.add(c); const s = stopper.peek()
      if (s.on) {
        hit ??= capture.find(s.line, s.up, Math.max(since, capture.from)); const wide = square.peek() * DIVS
        // Wait until the rest of the picture is there too
        if (hit !== null && capture.to >= hit + wide * .9) { held.value = hit - wide * .1; stopper.value = { ...s, on: false }; hit = null }
      }
      news.value = news.peek() + 1
    }),
  ]
  return () => { stops.forEach(f => f()); sim.logic({ on: false, points: [] }) }
}
/** The pins that each board uses for this: the sender of Serial, data and clock of I2C, clock, data and select of SPI */
const PINS: Record<string, Record<Exclude<Kind, 'off'>, string[]>> = {
  uno: { serial: ['1'], i2c: ['A4', 'A5'], spi: ['13', '11', '10'] }, nano: { serial: ['1'], i2c: ['A4', 'A5'], spi: ['13', '11', '10'] }, mega: { serial: ['1'], i2c: ['20', '21'], spi: ['52', '51', '53'] },
  esp32: { serial: ['1'], i2c: ['21', '22'], spi: ['18', '23', '5'] }, esp8266: { serial: ['TX'], i2c: ['D2', 'D1'], spi: ['D5', 'D7', 'D8'] },
  esp32s3: { serial: ['43'], i2c: ['8', '9'], spi: ['12', '11', '10'] }, esp32c3: { serial: ['21'], i2c: ['8', '9'], spi: ['4', '6', '7'] },
}
/** Choose what to read. While no line is picked yet, the usual pins of the board are picked. */
export function choose(kind: Kind) {
  const b = boardOf(project.peek()), pins = b && kind !== 'off' ? PINS[b.type]?.[kind] : undefined
  if (b && pins && !points.peek().some(Boolean)) points.value = Array.from({ length: LINES }, (_, i) => pins[i] ? ref(b.id, pins[i]) : null)
  // Lines that already are on those pins, or on a wire that goes there, get their job
  const on = (pins ?? []).map(pin => points.peek().findIndex(r => r && (r === ref(b!.id, pin) || nets.peek().joined(r, ref(b!.id, pin))))), [x, y, z] = on
  if (kind === 'serial' && x >= 0) setReader({ wire: x }); if (kind === 'i2c' && x >= 0 && y >= 0) setReader({ data: x, clock: y }); if (kind === 'spi' && x >= 0 && y >= 0) setReader({ spiClock: x, spiData: y, select: z })
  setReader({ kind, style: kind === 'serial' ? 'letters' : 'hex' })
}
/** The pulse of a line at this moment: HIGH or LOW, and how long it lasts if both ends are known */
export function pulse(i: number, t: number): { high: boolean; long: number | null } | null {
  const w = capture.wave(i); if (!w || t < w.from || t > w.to) return null
  const k = after(w.edges, t); return { high: k % 2 === 0 ? w.start : !w.start, long: k > 0 && k < w.edges.length ? w.edges[k] - w.edges[k - 1] : null }
}
