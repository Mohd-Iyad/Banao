// Names people read and type: parts, pins and values.
import { isEsp } from '../compiler/boards'
import { boardOf, isBoard } from '../parts/boards'
import type { Defs } from '../model/geometry'
import { type Part, type Project, type Ref, type Wire, partOf, ref, splitRef } from '../model/types'
import { onlyOne, SAY, taken } from './ops'
import { defOf, groupOf } from './shape'

const alike = (p: Project, part: Part) => p.parts.filter(x => x.type === part.type)
/** "LED", or "LED 2" when there are more */
export function partName(p: Project, defs: Defs, id: string): string {
  const part = partOf(p, id); if (!part) return 'Something'
  const name = defOf(defs, part)?.name ?? `Unknown part "${part.type}"`, all = alike(p, part)
  return all.length > 1 ? `${name} ${all.indexOf(part) + 1}` : name
}
/** "Pin 13", "a5", "LED, long leg (+)" */
export function pinName(p: Project, defs: Defs, r: Ref): string {
  const [id, pin] = splitRef(r), part = partOf(p, id), def = defOf(defs, part), q = def?.pins.find(x => x.id === pin); if (!part || !def || !q) return pin
  if (q.hole) return alike(p, part).length > 1 ? `${pin} on ${partName(p, defs, id)}` : pin
  if (def.group === 'Boards' && alike(p, part).length < 2) return q.name
  return `${partName(p, defs, id)}, ${lower(q.name)}`
}
export const wireName = (p: Project, defs: Defs, w: Wire) => `${w.color[0].toUpperCase()}${w.color.slice(1)} wire from ${pinName(p, defs, w.from)} to ${pinName(p, defs, w.to)}`
/** "in c5 and c10", "not plugged in" */
export function placeName(p: Project, defs: Defs, id: string): string {
  const part = partOf(p, id), holes = Object.values(part?.leads ?? {}).map(h => pinName(p, defs, h)), def = defOf(defs, part)
  if (holes.length) return `in ${list(holes)}`
  return def && def.mount !== 'base' ? 'not plugged in' : 'on the table'
}
/** A name inside a sentence: "the resistor", but "the LED" */
export const lower = (s: string) => /^[A-Z][a-z]/.test(s) && !s.startsWith('Uno') ? s[0].toLowerCase() + s.slice(1) : s
export const list = (x: string[]) => x.length < 2 ? x.join('') : `${x.slice(0, -1).join(', ')} and ${x.at(-1)}`

const squash = (s: string) => s.toLowerCase().replace(/\b(pin|hole|the|on|in|of)\b/g, ' ').replace(/3\.3\s*v/g, '3v3').replace(/ground/g, 'gnd').replace(/[^a-z0-9+\-]/g, '')
interface Known { ref: Ref; pins: string[]; parts: string[]; board: boolean; hole: boolean; label: string; name: string }
function everyPin(p: Project, defs: Defs): Known[] {
  return p.parts.flatMap(part => {
    const def = defOf(defs, part); if (!def) return []
    const name = partName(p, defs, part.id), short = isBoard(part.type) ? part.id : name.split(',')[0].toLowerCase(), board = def.group === 'Boards'
    const parts = [...new Set([part.id, part.type, def.name, name, ...def.words, ...(def.pins[0]?.hole ? ['breadboard', 'bb'] : board ? ['board', 'arduino'] : [])].map(squash))].filter(Boolean)
    const alone = alike(p, part).length < 2
    return def.pins.map(q => ({ ref: ref(part.id, q.id), pins: [...new Set([squash(q.id), squash(q.name), squash(q.id.replace(/\.\d$/, '')), ...(/\bleg\b/i.test(q.name) ? [squash(q.name).replace(/[+\-]+$/, '')] : [])])], parts, board: board && !q.hole, hole: !!q.hole, label: q.hole && alone ? q.id : `${short} ${q.id}`, name: q.name }))
  })
}
export type Found = { ok: true; ref: Ref } | { ok: false; why: string }
/** A pin name to show as an example: "uno 13", "esp32 4" */
export const samplePin = (p: Project) => { const b = boardOf(p); return `${b?.id ?? 'uno'} ${b && isEsp(b.type) ? b.type === 'esp32' ? '4' : 'D5' : '13'}` }
/** Understands "uno 13", "13", "a10", "breadboard 2 a10", "led long leg", "gnd" */
export function findPin(p: Project, defs: Defs, text: string): Found {
  const q = squash(text), said = text.trim(); if (!q) return { ok: false, why: `Type a pin, like "${samplePin(p)}" or "a10"` }
  const all = everyPin(p, defs), used = taken(p), free = (k: Known) => !used.has(k.ref) || !onlyOne(p, defs, k.ref)
  const full = all.filter(k => k.parts.some(a => k.pins.some(b => a + b === q))), bare = all.filter(k => k.pins.includes(q))
  // "A1" is the analog pin, "a1" is the breadboard hole
  const boardPins = bare.filter(k => k.board), holes = bare.filter(k => k.hole)
  for (const set of [full, ...(/^a\d/.test(said) ? [holes, boardPins] : [boardPins]), bare]) {
    if (!set.length) continue
    const owners = new Set(set.map(k => splitRef(k.ref)[0])); if (owners.size === 1) { const order = [...set].sort((a, b) => a.ref < b.ref ? -1 : 1); return { ok: true, ref: (order.find(free) ?? order[0]).ref } }
    return { ok: false, why: `There is more than one "${said}". Add the part's name, like "${set[0].label}"` }
  }
  const hole = /^(?:.*?)([a-j]|tp|tn|bp|bn)(\d+)$/.exec(q), boards = all.filter(k => k.hole)
  if (/^[a-j]\d+$/.test(q) && hole) {
    if (!boards.length) return { ok: false, why: 'There is no breadboard yet' }
    const last = Math.max(...boards.map(k => +(/\d+$/.exec(k.ref)?.[0] ?? 0))); return { ok: false, why: `There is no hole ${q}. The numbers go from 1 to ${last}` }
  }
  const part = p.parts.find(x => all.some(k => splitRef(k.ref)[0] === x.id && !k.hole && k.parts.some(a => a.length > 1 && q.startsWith(a))))
  if (part) { const pins = defOf(defs, part)!.pins; return { ok: false, why: `The ${partName(p, defs, part.id)} has no such pin. It has ${list(pins.length > 8 ? [...pins.slice(0, 4).map(x => x.id), 'more'] : pins.map(x => x.id))}` } }
  return { ok: false, why: `Nothing here is called "${said}". Try "${samplePin(p)}" or "a10"` }
}
/** Up to six pins that start with what was typed */
export function suggest(p: Project, defs: Defs, text: string, most = 6): { ref: Ref; label: string; name: string }[] {
  const q = squash(text), used = taken(p), score = (k: Known) => {
    if (used.has(k.ref) && onlyOne(p, defs, k.ref)) return 99
    if (!q) return k.board ? 5 : 99
    const best = Math.min(...k.pins.map(b => b === q ? 0 : b.startsWith(q) ? 2 : 99), ...k.parts.flatMap(a => k.pins.map(b => a + b === q ? 0 : (a + b).startsWith(q) ? 3 : 99)))
    return best + (k.hole ? 0.5 : 0) + (k.board ? 0 : 0.2)
  }
  return everyPin(p, defs).map((k, i) => ({ k, i, s: score(k) })).filter(x => x.s < 99).sort((a, b) => a.s - b.s || a.i - b.i).slice(0, most).map(({ k }) => ({ ref: k.ref, label: k.label, name: k.hole ? 'Breadboard hole' : k.name }))
}
/** A hole or pin a wire can really go into: the leg of a plugged-in part gives the free hole beside it */
export function openPin(p: Project, defs: Defs, r: Ref): Found {
  const [id, pin] = splitRef(r), hole = partOf(p, id)?.leads?.[pin]; if (!hole) return { ok: true, ref: r }
  const used = taken(p), free = groupOf(p, defs, hole).find(h => !used.has(h)); return free ? { ok: true, ref: free } : { ok: false, why: SAY.used }
}

const STEPS: [number, string][] = [[1e6, 'M'], [1e3, 'k'], [1, ''], [1e-3, 'm'], [1e-6, 'µ'], [1e-9, 'n'], [1e-12, 'p']]
const scaled = (unit: string) => /^(Ω|ohms?|F|H|Hz)$/i.test(unit)
const num = (v: number) => String(+v.toPrecision(4))
/** 4700 -> "4.7 kΩ" */
export function showValue(v: number, unit: string): string {
  const u = /^ohms?$/i.test(unit) ? 'Ω' : unit; if (!scaled(unit) || !v) return `${num(v)}${u ? ` ${u}` : ''}`
  const [by, sign] = STEPS.find(([s]) => Math.abs(v) >= s * 0.9999) ?? STEPS.at(-1)!; return `${num(v / by)} ${sign}${u}`
}
/** "4.7k", "10 uF", "220 ohm" -> a number in the part's own unit, or null */
export function readValue(text: string, unit: string): number | null {
  const m = /^\s*(-?\d*[.,]?\d+)\s*([a-zA-ZµμΩ°%]*)\s*$/.exec(text); if (!m) return null
  const v = parseFloat(m[1].replace(',', '.')), typed = m[2].replace(/ohms?|Ω|farads?|henr(y|ies)/i, ''), own = STEPS.find(([, s]) => s && unit.length > 1 && unit.startsWith(s) && /[FHVAΩ]$/.test(unit))
  const bare = typed.replace(/(Hz|F|H|V|A)$/, ''); if (!bare || typed === unit) return typed && own && typed !== unit ? v / own[0] : v
  const sign = bare === 'u' || bare === 'μ' ? 'µ' : bare === 'K' ? 'k' : bare, by = STEPS.find(([, s]) => s === sign); if (!by) return null
  return +(v * by[0] / (own?.[0] ?? 1)).toPrecision(12)
}
