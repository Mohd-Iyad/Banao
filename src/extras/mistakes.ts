// Every small mistake that could be hidden in a circuit, each with its way back, its hints and its answer
import { scan, type Token } from '../compiler/scan'
import { taken, whyNot } from '../editor/ops'
import { groupOf } from '../editor/shape'
import { refPos } from '../model/geometry'
import type { Hint } from '../lessons/types'
import { type Part, type Project, type Pt, type Ref, ref, splitRef, type Wire } from '../model/types'
import { PARTS } from '../parts'
import { ohmsText } from '../parts/resistor-code'
import { type BoardType, is32, isEsp } from '../compiler/boards'
import { boardOf, codePin, isBoard, isBread } from '../parts/boards'
import { espLayout } from '../parts/esp-layout'
import { MEGA } from '../parts/avr-layout'
import { UNO } from '../parts/uno-layout'
import { espPin, SPECS } from '../sim/board/specs'
import { cap, end as endOf, the } from './say'

export type Kind = 'wire-hole' | 'wire-pin' | 'wire-gone' | 'turned' | 'swapped' | 'resistor' | 'code-pin' | 'code-level' | 'code-compare' | 'code-delay'
/** Null means it is not there: a wire that was taken out */
export type Edit = { what: 'wire'; at: number; was: Wire | null; now: Wire | null } | { what: 'part'; at: number; was: Part; now: Part } | { what: 'line'; at: number; was: string; now: string }
export interface Mistake { kind: Kind; edits: Edit[]; hints: [Hint, Hint, Hint]; answer: Hint }

export const LEVELS = {
  easy: [['wire-hole', 'wire-pin', 'wire-gone']],
  medium: [['wire-hole', 'wire-pin', 'wire-gone'], ['turned', 'swapped', 'resistor']],
  hard: [['wire-hole', 'wire-pin', 'wire-gone'], ['turned', 'swapped', 'resistor'], ['code-pin', 'code-level', 'code-compare', 'code-delay']],
} satisfies Record<string, Kind[][]>
export type Level = keyof typeof LEVELS

export function apply(p: Project, edits: Edit[]): Project {
  const wires = [...p.wires], parts = [...p.parts], lines = (p.code[0]?.text ?? '').split('\n')
  for (const e of edits) {
    if (e.what === 'line') lines[e.at] = e.now
    else if (e.what === 'part') parts[e.at] = e.now
    else wires.splice(e.at, e.was ? 1 : 0, ...e.now ? [e.now] : [])
  }
  return { ...p, wires, parts, code: edits.some(e => e.what === 'line') ? [{ ...p.code[0], text: lines.join('\n') }, ...p.code.slice(1)] : p.code }
}
export const reverse = (edits: Edit[]): Edit[] => [...edits].reverse().map(e => ({ ...e, was: e.now, now: e.was }) as Edit)

const COLUMN = /^([a-j])(\d+)$/
const typeOf = (p: Project, r: Ref) => p.parts.find(x => x.id === splitRef(r)[0])?.type
/** Pins that lie side by side on a board. Pins for the computer and for the board's own memory are never the wrong place. */
function strips(type: string | undefined): string[][] {
  if (type && isEsp(type)) return espLayout(type).pins.map(s => s.map(q => codePin(type, q) || /^(3V3|VIN|GND)/.test(q) ? q : ''))
  if (type === 'mega') return [...MEGA.sockets.map(s => s.pins), ...[0, 1].map(k => MEGA.end.pins.filter((_, i) => i % 2 === k))]
  return type === 'uno' ? UNO.sockets.map(s => s.pins) : []
}
const COMPUTER: Record<string, string[]> = { uno: ['0', '1'], nano: ['0', '1'], mega: ['0', '1'], esp32: ['1', '3'], esp8266: ['TX', 'RX'], esp32s3: ['43', '44'], esp32c3: ['20', '21'] }
/** "hole **a5**", "**pin 13**", "the **red wire (+)** of the motor" */
const name = (p: Project, r: Ref) => {
  const alone = p.parts.filter(x => isBread(x.type)).length < 2, [id, pin] = splitRef(r), def = PARTS[p.parts.find(x => x.id === id)?.type ?? '']
  if (def?.pins.find(q => q.id === pin)?.hole) return /^[tb][pn]/.test(pin) ? endOf(p, r) : `hole **${pin}**${alone ? '' : ` on ${the(p, id)}`}`
  return isBoard(def?.type) ? `**${endOf(p, r).replace(' on the board', '')}**` : endOf(p, r)
}
const wire = (p: Project, w: Wire) => `the ${w.color} wire from ${name(p, w.from)} to ${name(p, w.to)}`
/** Corners that were straight above the old end move along with it, so that a bent wire does not give the change away */
function moved(p: Project, w: Wire, end: 'from' | 'to', to: Ref): Wire {
  const a = refPos(p, PARTS, w[end])!, b = refPos(p, PARTS, to)!, bends = w.bends.map(q => [...q] as Pt), i = end === 'from' ? 0 : bends.length - 1
  for (const k of [0, 1] as const) for (let j = i; bends[j] && Math.abs(bends[j][k] - a[k]) < 0.05; j += end === 'from' ? 1 : -1) bends[j][k] = b[k]
  return { ...w, [end]: to, bends }
}
/** The part that this end of a wire is for */
function partAt(p: Project, ...ends: Ref[]): Part | undefined {
  for (const r of ends) { const g = new Set(groupOf(p, PARTS, r)), x = p.parts.find(x => PARTS[x.type]?.group !== 'Boards' && (splitRef(r)[0] === x.id || Object.values(x.leads ?? {}).some(h => g.has(h)))); if (x) return x }
  return undefined
}
const near = (p: Project, x: Part | undefined, what: string): Hint => x ? { say: `Look at ${what} ${the(p, x.id)}.`, point: { at: { part: x.id }, say: 'Look around here' } } : { say: 'Look at the wires between the board and the breadboard.' }

function wires(p: Project): Mistake[] {
  const out: Mistake[] = []
  p.wires.forEach((w, at) => {
    const far = (end: 'from' | 'to') => w[end === 'from' ? 'to' : 'from'], here: Hint = { say: `It is ${wire(p, w)}.`, point: { at: { wire: w.id }, say: 'This wire' } }
    const area = near(p, partAt(p, w.to, w.from), 'the wires around')
    out.push({ kind: 'wire-gone', edits: [{ what: 'wire', at, was: w, now: null }], answer: { say: `A wire was taken out: ${wire(p, w)}. Put it back.`, point: { at: { refs: [w.from, w.to] }, say: 'A wire belongs here' } },
      hints: [area, { say: 'A wire is missing.' }, { say: `One end of the missing wire belongs in ${name(p, w.to)}.`, point: { at: { ref: w.to }, say: 'It ended here' } }] })
    for (const end of ['from', 'to'] as const) {
      const [id, pin] = splitRef(w[end]), m = COLUMN.exec(pin), kind = typeOf(p, w[end]), strip = strips(kind).find(s => s.includes(pin)), hole = PARTS[p.parts.find(x => x.id === id)?.type ?? '']?.pins.find(q => q.id === pin)?.hole
      const to = strip ? [-1, 1].map(d => strip[strip.indexOf(pin) + d]).filter(q => q && !COMPUTER[kind!].includes(q)) : m && hole ? [-1, 1].map(d => `${m[1]}${+m[2] + d}`) : []
      for (const q of to) {
        const now = ref(id, q); if (!refPos(p, PARTS, now) || now === far(end) || whyNot(p, PARTS, now, w.id)) continue
        const next = moved(p, w, end, now)
        out.push({ kind: strip ? 'wire-pin' : 'wire-hole', edits: [{ what: 'wire', at, was: w, now: next }],
          hints: [area, { say: strip ? 'One end of a wire is on the wrong pin of the board.' : 'One end of a wire is in the wrong hole of the breadboard.' }, { ...here, say: `It is ${wire(p, next)}. One of its ends should be one place over.` }],
          answer: { say: `The ${w.color} wire is in ${name(p, now)}. Move that end to ${name(p, w[end])}.`, point: { at: { ref: w[end] }, say: 'It belongs here' } } })
      }
    }
  })
  return out
}

const SENSORS = new Set(['ldr', 'ir', 'hcsr04', 'dht11', 'potentiometer', 'servo', 'lcd1602', 'oled', 'pir', 'soil', 'gas', 'lm35', 'remote', 'neopixel', 'matrix', 'bluetooth', 'joystick', 'fourdigit', 'rtc', 'rfid', 'tilt', 'hc595', 'pcf8574', 'sdcard', 'encoder', 'dht22', 'touch', 'sound', 'speaker', 'flame', 'rain', 'ds18b20', 'bme280', 'lightmeter', 'currentmeter', 'thermistor', 'magnet', 'pulse', 'water', 'vibration', 'gps', 'loadcell', 'slidepot', 'lcd2004', 'neoring', 'a4988', 'l293d', 'pca9685', 'hc165', 'ads1115', 'nokia'])
function parts(p: Project): Mistake[] {
  const out: Mistake[] = []
  p.parts.forEach((x, at) => {
    const n = the(p, x.id), here = { at: { part: x.id }, say: 'This one' }
    if ((x.type === 'led' || x.type === 'diode' || x.type === 'zener') && x.leads?.A && x.leads.K) {
      const now: Part = { ...x, leads: { A: x.leads.K, K: x.leads.A }, ...(x.type === 'led' && { rot: (((x.rot ?? 0) + 180) % 360) as Part['rot'] }) }
      out.push({ kind: 'turned', edits: [{ what: 'part', at, was: x, now }], hints: [near(p, x, 'the parts around'), { say: 'A part is the wrong way round.' }, { say: `It is ${n}. Which way does electricity go through it?`, point: here }],
        answer: { say: `${cap(n)} was turned round. ${x.type === 'led' ? 'Its long leg' : 'Its plain end'} belongs in ${name(p, x.leads.A)}.`, point: { at: { ref: x.leads.A }, say: x.type === 'led' ? 'Long leg here' : 'Plain end here' } } })
    }
    if (x.type === 'resistor') for (const more of [1000, 100]) {
      const was = +(x.props?.ohms ?? 220), ohms = was * more; if (ohms > 1e6) continue
      out.push({ kind: 'resistor', edits: [{ what: 'part', at, was: x, now: { ...x, props: { ...x.props, ohms } } }], hints: [near(p, x, 'the parts around'), { say: 'A part has the wrong value.' }, { say: `It is ${n}. ${ohmsText(ohms)} lets very little electricity through.`, point: here }],
        answer: { say: `${cap(n)} was changed to ${ohmsText(ohms)}. Click it and set it back to ${ohmsText(was)}.`, point: { ...here, say: `Make this ${ohmsText(was)}` } } })
    }
    if (!SENSORS.has(x.type)) return
    const used = taken(p), ends = PARTS[x.type].pins.flatMap(q => {
      const home = x.leads?.[q.id], all = new Set(home ? groupOf(p, PARTS, home) : [ref(x.id, q.id)]), r = [...all].find(h => { const t = used.get(h); return t && 'wire' in t }), t = r && used.get(r)
      return t && 'wire' in t ? [{ pin: q.id, r: r!, ...t }] : []
    })
    ends.forEach((a, i) => ends.slice(i + 1).forEach(b => {
      if (a.wire === b.wire || x.type !== 'potentiometer' && [a.pin, b.pin].includes('GND') && /V/.test(a.pin + b.pin)) return // plus and minus swapped is not safe
      const [i1, i2] = [a, b].map(e => p.wires.findIndex(w => w.id === e.wire)), [w1, w2] = [p.wires[i1], p.wires[i2]]
      out.push({ kind: 'swapped', edits: [{ what: 'wire', at: i1, was: w1, now: moved(p, w1, a.end, b.r) }, { what: 'wire', at: i2, was: w2, now: moved(p, w2, b.end, a.r) }],
        hints: [near(p, x, 'the wires around'), { say: 'Two wires have changed places.' }, { say: `They are two of the wires of ${n}. Read the names of its legs.`, point: here }],
        answer: { say: `The wires for **${a.pin}** and **${b.pin}** of ${n} were swapped. Swap them back: first move one end to an empty hole.`, point: { at: { refs: [a.r, b.r] }, say: 'Swap these two' } } })
    }))
  })
  return out
}

const PIN_FIRST = new Set(['pinMode', 'digitalWrite', 'digitalRead', 'analogRead', 'analogWrite', 'tone', 'noTone', 'pulseIn', 'attach'])
/** The pin numbers before and after this one, of the same sort */
function neighbours(type: BoardType, v: string, used: Set<string>): string[] {
  const sort = (q: string) => q[0] === 'A' || (type === 'esp32' ? +q > 33 : is32(type) && espPin(type, +q).analog), all = SPECS[type].pins.filter(q => !COMPUTER[type].includes(q) && sort(q) === sort(v)), i = all.indexOf(v)
  return i < 0 ? [] : [all[i - 1], all[i + 1]].filter(q => q && !used.has(q))
}
const OPPOSITE: Record<string, string> = { '<': '>', '>': '<', '<=': '>=', '>=': '<=', '==': '!=', '!=': '==' }

function code(p: Project): Mistake[] {
  const text = p.code[0]?.text, board = boardOf(p); if (!text || !board) return []
  const type = board.type as BoardType, isPin = (v: string) => codePin(type, v)
  const { tokens: T, pair } = scan(text), lines = text.split('\n'), out: Mistake[] = [], v = (i: number) => T[i]?.v ?? '', area: Hint = { say: 'The wiring is fine. Look at the code.', point: { at: { el: 'code' }, say: 'Look here' } }
  const add = (kind: Kind, t: { line: number; col: number; end: number }, to: string, what: string) => {
    const was = lines[t.line - 1], now = was.slice(0, t.col) + to + was.slice(t.end), old = was.slice(t.col, t.end), at = { at: { line: now.trim() }, say: 'Look at this line' }
    out.push({ kind, edits: [{ what: 'line', at: t.line - 1, was, now }], hints: [area, { say: what }, { say: `It is on line ${t.line} of the code.`, point: at }], answer: { say: `On line ${t.line}, change \`${to}\` back to \`${old}\`.`, point: { ...at, say: `Change ${to} to ${old}` } } })
  }
  const names = new Set<string>(), used = new Set<string>(), spots: Token[] = []
  T.forEach((t, i) => { if (t.k === 'w' && (PIN_FIRST.has(t.v) || v(i - 1) === 'DHT') && v(i + 1) === '(') { const a = T[i + 2]; if (a && isPin(a.v)) spots.push(a); else if (a?.k === 'w') names.add(a.v) } })
  T.forEach((t, i) => {
    if (t.k === 'w' && names.has(t.v) && v(i + 1) === '=' && isPin(v(i + 2)) && v(i + 3) === ';') spots.push(T[i + 2])
    const d = t.k === '#' && /^(#\s*define\s+(\w+)\s+)([AD]?\d+)$/.exec(t.v); if (d && names.has(d[2]) && isPin(d[3])) spots.push({ ...t, v: d[3], col: t.col + d[1].length })
  })
  spots.forEach(s => used.add(s.v))
  for (const s of spots) for (const to of neighbours(type, s.v, used)) add('code-pin', s, to, 'A pin number in the code does not fit the wiring.')
  T.forEach((t, i) => {
    if (t.k === 'w' && (t.v === 'HIGH' || t.v === 'LOW')) add('code-level', t, t.v === 'HIGH' ? 'LOW' : 'HIGH', 'The code says HIGH or LOW in one place where it should say the other.')
    if (t.k === 'w' && t.v === 'delay' && v(i + 1) === '(' && /^\d+$/.test(v(i + 2)) && v(i + 3) === ')') {
      const n = +v(i + 2); for (const to of n >= 300 ? [Math.round(n / 10), ...n <= 1000 ? [n * 5] : []] : n >= 10 ? [n * 10] : []) add('code-delay', T[i + 2], `${to}`, 'The code waits too long or too short in one place.')
    }
    if ((t.v === 'if' || t.v === 'while') && v(i + 1) === '(') for (let j = i + 2; j < (pair.get(i + 1) ?? 0); j++) if (T[j].k === 'p' && OPPOSITE[T[j].v]) add('code-compare', T[j], OPPOSITE[T[j].v], 'The code asks a question the wrong way round.')
  })
  return out
}

export const mistakes = (p: Project): Mistake[] => [...wires(p), ...parts(p), ...code(p)]
