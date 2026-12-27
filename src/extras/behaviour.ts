// What a circuit does, as a person would notice it: lights, sounds, movement and printed text while its controls are used.
// Two recordings are compared with room for small differences, so every correct repair counts and every hidden fault can be seen.
import type { Program } from '../compiler/types'
import type { Project } from '../model/types'
import { PARTS } from '../parts'
import { isBoard } from '../parts/boards'
import { GATES } from '../parts/chips'
import type { PartState } from '../parts/def'
import { pixel, PIXELS } from '../parts/more-lights'
import type { Frame } from '../sim/protocol'
import { HZ, World } from '../sim/world'

export type Controls = Record<string, number | boolean>
/** One stretch of time after some controls were changed */
export interface Phase { set: Controls; seconds: number }
/** `tol`: the biggest difference that still counts as the same */
interface Stat { value: number; tol: number }
export interface Recording {
  stats: Record<string, Stat>
  /** For each stretch of time: each signal as a row of on and off */
  rows: Record<string, boolean[]>[]
  /** Something can be seen or heard */
  alive: boolean
  /** What went wrong, in plain words. `danger`: a part is damaged or could be. */
  troubles: string[]; danger: boolean
}

/** Every recording starts at the same moment, so a clock always shows the same */
const START = Date.UTC(2026, 0, 15, 10, 25)
const LOOK = 0.02, DARK = 0.2
/** Two recordings this far apart (in tolerances) are clearly different for a person */
export const PLAIN_TO_SEE = 2

/** Everything a person can operate, moved one after the other from where it is now */
export function script(p: Project, now: Controls = {}): Phase[] {
  const text = p.code[0]?.text ?? '', waits = [...text.matchAll(/\bdelay\s*\(\s*(\d+)\s*\)/g)].reduce((s, m) => s + +m[1] / 1000, 0)
  // Waits inside a loop add up to more than the numbers in the code say
  const first = Math.min(14, Math.max(/\b(for|while)\b/.test(text) ? 7 : 2.5, waits * 1.15 + 0.8)), each = Math.min(5, Math.max(1.2, waits + 0.4)), out: Phase[] = [{ set: now, seconds: first }]
  for (const part of p.parts) for (const c of PARTS[part.type]?.controls ?? []) {
    // The keys of a keypad come quickly one after the other
    const name = `${part.id}.${c.id}`, was = now[name] ?? (c.kind === 'press' ? false : c.default)
    if (c.kind === 'press') out.push({ set: { [name]: true }, seconds: 0.4 }, { set: { [name]: false }, seconds: PARTS[part.type].controls.length > 3 ? 0.4 : each })
    else if (c.kind === 'switch') out.push({ set: { [name]: !was }, seconds: each }, { set: { [name]: was }, seconds: 0.2 })
    else if (part.type !== 'supply' && part.type !== 'siggen') {
      const ends = part.type === 'hcsr04' ? [8, 35, 200] : [c.min + (c.max - c.min) * 0.06, c.max - (c.max - c.min) * 0.06]
      for (const v of ends) out.push({ set: { [name]: +v.toFixed(3) }, seconds: each })
      out.push({ set: { [name]: was }, seconds: 0.2 })
    }
  }
  // A gate may wait for two buttons at the same time
  const buttons = p.parts.filter(x => x.type === 'button').map(x => `${x.id}.down`), all = (down: boolean) => Object.fromEntries(buttons.map(b => [b, down]))
  if (buttons.length > 1 && p.parts.some(x => x.type in GATES)) out.push({ set: all(true), seconds: 0.4 }, { set: all(false), seconds: each })
  return out
}

/** How many lights a hex digit switches on */
const ones = (hex: string) => [0, 1, 1, 2, 1, 2, 2, 3, 1, 2, 2, 3, 2, 3, 3, 4][parseInt(hex, 16)]
/** [name, value, how much counts as on] for everything on a part that people notice */
function signals(id: string, type: string, s: PartState): [string, number, number][] {
  const n = (k: string) => Number(s[k]) || 0
  switch (type) {
    case 'led': return [[id, Math.sqrt(n('bright')), DARK]]
    case 'rgbled': return ['r', 'g', 'b'].map(k => [`${id}.${k}`, Math.sqrt(n(k)), DARK])
    case 'speaker': return [[id, n('loud') > 0.05 ? 1 : 0, 0.5]]
    case 'buzzer': return [[id, n('loud') > 0.05 ? n('hz') : 0, 20]]
    case 'servo': return [[id, n('angle'), Infinity]]
    case 'motor': return [[id, Math.abs(n('rpm')), 300]]
    case 'relay': return [[id, +!!s.on, 0.5]]
    case 'sevenseg': return ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'dp'].map(k => [`${id}.${k}`, Math.sqrt(n(k)), DARK])
    case 'oled': return [[`${id}.dots`, [...String(s.dots ?? '')].filter(c => c.charCodeAt(0) !== 256).length, 0.5]]
    case 'lcd1602': case 'lcd2004': return [[`${id}.light`, +!!s.light, 0.5], [`${id}.text`, String(s.text ?? '').replace(/\s/g, '').length, 0.5]]
    case 'lcd16': return [[`${id}.light`, Math.sqrt(n('light')), DARK], [`${id}.text`, n('ink') > 0.2 ? String(s.text ?? '').replace(/\s/g, '').length : 0, 0.5]]
    case 'neopixel': return PIXELS.flatMap((_, i) => pixel(s, i).map((v, k): [string, number, number] => [`${id}.${i}${'rgb'[k]}`, Math.sqrt(v), DARK]))
    case 'neoring': return Array.from({ length: 16 }, (_, i) => pixel(s, i).map((v, k): [string, number, number] => [`${id}.${i}${'rgb'[k]}`, Math.sqrt(v), DARK])).flat()
    case 'ledbar': return Array.from({ length: 10 }, (_, i): [string, number, number] => [`${id}.b${i + 1}`, Math.sqrt(n(`b${i + 1}`)), DARK])
    case 'matrix': return [[`${id}.dots`, [...String(s.rows ?? '')].reduce((a, c) => a + ones(c), 0), 0.5]]
    case 'fourdigit': return [[`${id}.bars`, n('bright') ? [...String(s.segs ?? '')].reduce((a, c) => a + ones(c), 0) : 0, 0.5]]
    case 'nokia': return [[`${id}.dots`, [...String(s.dots ?? '')].filter(c => c.charCodeAt(0) !== 256).length, 0.5]]
    case 'stepper': case 'nema': { const a = n('angle') * Math.PI / 180; return [[`${id}.x`, 90 * Math.cos(a), Infinity], [`${id}.y`, 90 * Math.sin(a), Infinity]] }
    case 'bluetooth': return [[`${id}.said`, String(s.said ?? '').replace(/\s/g, '').length, 0.5]]
    case 'uno': case 'nano': case 'mega': case 'esp32': case 'esp8266': return [[`${id}.L`, Math.sqrt(n('L')), DARK]]
    case 'esp32s3': case 'esp32c3': return pixel(s, 0).map((v, k) => [`${id}.L${'rgb'[k]}`, Math.sqrt(v), DARK])
    default: return []
  }
}
const room: Record<string, (v: number) => number> = {
  led: () => 0.2, rgbled: () => 0.2, uno: () => 0.2, nano: () => 0.2, mega: () => 0.2, esp32: () => 0.2, esp8266: () => 0.2, esp32s3: () => 0.2, esp32c3: () => 0.2, sevenseg: () => 0.2, lcd1602: () => 2, lcd2004: () => 2, neoring: () => 0.2, ledbar: () => 0.2, oled: () => 8, nokia: () => 8, nema: () => 7, lcd16: () => 2, neopixel: () => 0.2, matrix: () => 2, fourdigit: () => 2, stepper: () => 7, bluetooth: () => 2, relay: () => 0.4, buzzer: v => 5 + v * 0.05, servo: () => 7, motor: v => 300 + v * 0.1,
}
const mean = (x: number[]) => x.length ? x.reduce((a, b) => a + b, 0) / x.length : 0

export function record(p: Project, program: Program | null, phases: Phase[], seed = 1): Recording {
  const w = new World(p, program, { seed, controls: phases[0]?.set, clock: START }), stats: Recording['stats'] = {}, rows: Recording['rows'] = [], troubles = new Set<string>()
  const type = new Map(p.parts.map(x => [x.id, x.type]))
  // The small light on the board only counts when there is nothing else to look at
  const others = p.parts.some(x => !isBoard(x.type) && x.type in room), counts = (t: string) => !isBoard(t) || !others; let danger = false, alive = false, tail = ''
  const look = (f: Frame) => {
    for (const x of f.faults) { troubles.add(x.symptom); danger ||= x.level === 'part' }
    for (const s of Object.values(f.parts)) danger ||= !!s.broken
  }
  phases.forEach((ph, i) => {
    for (const [name, v] of Object.entries(ph.set)) { const k = name.indexOf('.'); w.control(name.slice(0, k), name.slice(k + 1), v) }
    const seen: Record<string, { type: string; edge: number; v: number[] }> = {}, end = w.cycle + Math.round(ph.seconds * HZ); let text = tail
    while (w.cycle < end && !w.stuck) {
      w.run(Math.min(end, w.cycle + LOOK * HZ)); const f = w.frame(); text += f.serial; look(f)
      for (const [id, s] of Object.entries(f.parts)) for (const [name, v, edge] of signals(id, type.get(id)!, s)) (seen[name] ??= { type: type.get(id)!, edge, v: [] }).v.push(v)
    }
    if (w.stuck) { danger = true; w.faults().forEach(x => troubles.add(x.symptom)); return }
    const row: Record<string, boolean[]> = {}
    for (const [name, { type: t, edge, v }] of Object.entries(seen)) {
      const put = (what: string, value: number, tol: number) => { stats[`${i} ${name} ${what}`] = { value, tol } }
      if (edge === Infinity) { put('mean', mean(v), room[t](0)); put('low', Math.min(...v), room[t](0)); put('high', Math.max(...v), room[t](0)); alive ||= Math.max(...v) - Math.min(...v) > 10; continue }
      const on = v.map(x => x > edge), lit = v.filter(x => x > edge), rises = on.filter((x, k) => x && !on[k - 1]).length; row[name] = on; alive ||= lit.length > 1 && counts(t)
      put('on', lit.length / v.length, Math.max(0.1, 0.12 / ph.seconds)); // a tenth of a second late is nothing to notice
      put('ever', +(lit.length > 1), 0.45); put('rises', rises, Math.max(1, rises * 0.2))
      if (lit.length > 2) put('level', mean(lit), room[t](mean(lit)))
    }
    rows.push(row)
    const lines = text.split('\n'); tail = lines.pop()!.slice(-500); if (i === phases.length - 1 && tail.trim()) lines.push(tail)
    words(lines.map(l => l.trim()).filter(Boolean), i, stats); alive ||= lines.some(l => l.trim())
  })
  return { stats, rows, alive, troubles: [...troubles], danger }
}

/** Printed lines: how many, which kinds, and the numbers in them */
function words(lines: string[], i: number, stats: Recording['stats']) {
  stats[`${i} text count`] = { value: lines.length, tol: Math.max(1.5, lines.length * 0.25) }
  const kinds = new Map<string, number[][]>()
  for (const l of lines) { const n: number[] = [], k = l.replace(/-?\d+(\.\d+)?/g, x => { n.push(+x); return '#' }).slice(0, 80); kinds.set(k, [...kinds.get(k) ?? [], n]) }
  for (const [k, all] of kinds) {
    stats[`${i} text "${k}" share`] = { value: all.length / lines.length, tol: 0.2 }
    all[0].forEach((_, c) => { const m = mean(all.map(n => n[c])); stats[`${i} text "${k}" number ${c} level`] = { value: m, tol: Math.max(2, Math.abs(m) * 0.05) } })
  }
}

export interface Gap { key: string; by: number; /** More than in the original */ more: boolean }
/** Everything that differs from the original, in tolerances. Up to 1 is the same. `base` holds the original with different noise. */
export function gaps(base: Recording[], r: Recording): Gap[] {
  const out: Gap[] = []
  for (const key of new Set([...base.flatMap(b => Object.keys(b.stats)), ...Object.keys(r.stats)])) {
    const all = base.map(b => b.stats[key]), known = all.filter(x => !!x), mine = r.stats[key], level = key.endsWith(' level')
    if (level && (!known.length || !mine)) continue // it was never on: "ever" and "share" tell that
    const lo = Math.min(...all.map(x => x?.value ?? (level ? Infinity : 0))), hi = Math.max(...all.map(x => x?.value ?? (level ? -Infinity : 0))), v = mine?.value ?? 0
    out.push({ key, more: v > hi, by: Math.max(lo - v, v - hi, 0) / Math.max(mine?.tol ?? 0, ...known.map(x => x.tol)) })
  }
  return out
}
export const difference = (base: Recording[], r: Recording) => gaps(base, r).reduce((most, g) => Math.max(most, g.by), 0)

/** Share of the time that two rows disagree, at the best shift in time. Order matters: red, green, yellow is not red, yellow, green. */
function outOfStep(a: Record<string, boolean[]>, b: Record<string, boolean[]>): number {
  const names = Object.keys(a).filter(k => b[k]), n = Math.min(...names.map(k => Math.min(a[k].length, b[k].length))); if (!names.length || n < 10) return 0
  let best = 1
  for (let s = 0; s <= Math.min(100, n >> 1) && best > 0; s++) for (const by of s ? [s, -s] : [0]) {
    let bad = 0, all = 0
    for (let t = Math.max(0, -by); t < n && t + by < n; t++) { all++; if (names.some(k => { const x = a[k][t], y = b[k], at = t + by; return y[at] !== x && y[at - 3] !== x && y[at + 3] !== x })) bad++ }
    best = Math.min(best, bad / all)
  }
  return best
}
export const inStep = (a: Recording, b: Recording) => a.rows.every((r, i) => !b.rows[i] || outOfStep(r, b.rows[i]) < 0.12)

export const isSame = (base: Recording[], r: Recording) => !r.danger && difference(base, r) <= 1 && (!base.every(b => inStep(base[0], b)) || inStep(base[0], r))
export const isPlainlyDifferent = (base: Recording[], r: Recording) => difference(base, r) >= PLAIN_TO_SEE
