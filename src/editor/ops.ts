// Every change the editor can make to a circuit, as plain functions from one project to the next.
import { tidyCode } from '../model/code'
import { isBoard } from '../parts/boards'
import { type Defs, dist, nearestHole, placeOf, refPos, turn } from '../model/geometry'
import { LIMITS, type Part, type Project, type PropValue, type Pt, type Ref, type Rot, type Wire, type WireColor, partOf, ref, splitRef } from '../model/types'
import { autoColor, powerColor } from './colors'
import { boxOf, defOf, groupOf, inside, legsOf, middle, overlap } from './shape'

export const SAY = {
  used: 'This hole is already used',
  usedPin: 'This pin already has a wire. Use the breadboard to share it',
  miss: 'Some legs do not reach a hole here',
  base: 'Another part is in the way here',
  turn: 'There is no room to turn it here. Move it first',
  same: 'A wire needs two different ends',
  twice: 'These two are already joined by a wire',
  gone: 'That pin is not there any more',
  parts: `A project can have ${LIMITS.parts} parts at most`,
  wires: `A project can have ${LIMITS.wires} wires at most`,
} as const

export type Done = { ok: true; project: Project; id: string } | { ok: false; why: string }
export interface Moved {
  /** What it looks like at this place, also when it is blocked */
  project: Project
  /** Holes the legs go into */
  lands: Ref[]
  /** Holes whose connection to a moved leg is lost */
  breaks: Ref[]
  blocked: string | null
}

const PREFIX: Record<string, string> = { breadboard: 'bb', breadboard63: 'bb', resistor: 'r', capacitor: 'c', ecap: 'c', inductor: 'l', diode: 'd', zener: 'd', potentiometer: 'pot', battery9v: 'bat', hcsr04: 'sonar', dht11: 'dht', dht22: 'dht', encoder: 'knob', button: 'btn' }
export function newId(taken: Iterable<{ id: string }>, stem: string, plainFirst = false) {
  const ids = new Set([...taken].map(x => x.id))
  if (plainFirst && !ids.has(stem)) return stem
  for (let n = plainFirst ? 2 : 1; ; n++) if (!ids.has(stem + n)) return stem + n
}
export const partId = (p: Project, type: string) => newId([...p.parts, ...p.wires], PREFIX[type] ?? (type.replace(/[^a-z0-9]/gi, '') || 'part'), isBoard(type))
const wireId = (p: Project) => newId([...p.parts, ...p.wires], 'w')

const loosen = (part: Part, at: Pt, rot: Rot): Part => { const { leads: _, ...rest } = part; return { ...rest, at, rot } }
const quarter = (deg: number): Rot => ((Math.round(deg / 90) % 4 + 4) % 4 * 90) as Rot
const swapParts = (p: Project, changed: Map<string, Part>): Project => changed.size ? { ...p, parts: p.parts.map(x => changed.get(x.id) ?? x) } : p
const add = (a: Pt, b: Pt): Pt => [a[0] + b[0], a[1] + b[1]]
const isBase = (defs: Defs, part: Part) => { const d = defOf(defs, part); return !d || d.mount === 'base' }

/** Only one leg or wire fits in a breadboard hole or a board's socket. Other pins can hold several wires. */
export function onlyOne(p: Project, defs: Defs, r: Ref) {
  const [id, pin] = splitRef(r), def = defOf(defs, partOf(p, id))
  return !!def && (def.group === 'Boards' || !!def.pins.find(x => x.id === pin)?.hole)
}
export type Taken = { part: string; pin: string } | { wire: string; end: 'from' | 'to' }
/** What fills each hole or pin */
export function taken(p: Project, not?: (id: string) => boolean): Map<Ref, Taken> {
  const m = new Map<Ref, Taken>()
  for (const w of p.wires) if (!not?.(w.id)) { m.set(w.from, { wire: w.id, end: 'from' }); m.set(w.to, { wire: w.id, end: 'to' }) }
  for (const part of p.parts) if (!not?.(part.id)) for (const [pin, h] of Object.entries(part.leads ?? {})) m.set(h, { part: part.id, pin })
  return m
}
const usedText = (p: Project, defs: Defs, r: Ref) => defOf(defs, partOf(p, splitRef(r)[0]))?.pins.find(x => x.id === splitRef(r)[1])?.hole ? SAY.used : SAY.usedPin

/** Puts the legs into the holes under them. All legs or none: a leg never lands between holes. */
function settle(p: Project, defs: Defs, part: Part, legs: Record<string, Pt>, used: Map<Ref, unknown>): { leads: Record<string, Ref> } | { loose: true } | { blocked: string; lands: Ref[] } {
  const leads: Record<string, Ref> = {}, lands: Ref[] = []; let near = 0, taken = false
  const pins = Object.keys(legs), boards = p.parts.filter(x => x.id !== part.id && defOf(defs, x)?.pins[0]?.hole)
  for (const pin of pins) {
    const h = nearestHole(p, defs, legs[pin], 0.45)
    if (h) { near++; if (used.has(h) || lands.includes(h)) taken = true; leads[pin] = h; lands.push(h) }
    else if (boards.some(b => inside(boxOf(p, defs, b), legs[pin], -0.3))) near++
  }
  if (!near) return { loose: true }
  if (taken) return { blocked: SAY.used, lands }
  return lands.length === pins.length ? { leads } : { blocked: SAY.miss, lands }
}

/** Parts that go along when these move: whatever is plugged into them */
export const movesWith = (p: Project, ids: Iterable<string>) => {
  const all = new Set(ids)
  for (const x of p.parts) if (Object.values(x.leads ?? {}).some(h => all.has(splitRef(h)[0]))) all.add(x.id)
  return all
}

/** Move parts by a distance in holes. Snaps to holes and the grid. */
export function moveParts(p: Project, defs: Defs, ids: string[], by: Pt): Moved {
  const set = new Set(ids), rides = (x: Part) => Object.values(x.leads ?? {}).some(h => set.has(splitRef(h)[0]))
  const movers = p.parts.filter(x => set.has(x.id) && !rides(x)), bases = movers.filter(x => isBase(defs, x)), legged = movers.filter(x => !isBase(defs, x))
  if (!movers.length) return { project: p, lands: [], breaks: [], blocked: null }
  const lifted = swapParts(p, new Map(legged.map(x => [x.id, loosen(x, [0, 0], 0)])))
  let d: Pt
  if (bases.length) { const at = bases[0].at ?? [0, 0]; d = [Math.round(at[0] + by[0]) - at[0], Math.round(at[1] + by[1]) - at[1]] }
  else {
    const tip = Object.values(legsOf(p, defs, legged[0]))[0], to = add(tip, by), hole = nearestHole(p, defs, to, 0.75), end = hole ? refPos(p, defs, hole)! : [Math.round(to[0]), Math.round(to[1])]
    d = [end[0] - tip[0], end[1] - tip[1]]
  }
  const changed = new Map<string, Part>(), lands: Ref[] = []; let blocked: string | null = null
  for (const b of bases) changed.set(b.id, { ...b, at: add(b.at ?? [0, 0], d) })
  const table = swapParts(lifted, changed)
  for (const b of bases) {
    const box = boxOf(table, defs, partOf(table, b.id)!)
    if (table.parts.some(x => !set.has(x.id) && isBase(defs, x) && overlap(box, boxOf(table, defs, x)))) blocked = SAY.base
  }
  const used: Map<Ref, unknown> = taken(p, id => set.has(id) && !p.parts.some(x => x.id === id && rides(x)))
  for (const x of legged) {
    const legs = Object.fromEntries(Object.entries(legsOf(p, defs, x)).map(([k, at]) => [k, add(at, d)])), s = settle(table, defs, x, legs, used)
    if ('leads' in s) {
      for (const h of Object.values(s.leads)) { used.set(h, x.id); lands.push(h) }
      const { at: _, ...rest } = x, pl = placeOf(p, defs, x); changed.set(x.id, { ...rest, rot: quarter(pl.deg), leads: s.leads })
    } else {
      if ('blocked' in s) { blocked = s.blocked; lands.push(...s.lands) }
      const pl = placeOf(p, defs, x); changed.set(x.id, loosen(x, add([pl.x, pl.y], d), quarter(pl.deg)))
    }
  }
  const project = moveBends(swapParts(p, changed), movesWith(p, set), at => add(at, d))
  return { project, lands, breaks: brokenBy(p, project, defs, legged.map(x => x.id)), blocked }
}
const moveBends = (p: Project, along: Set<string>, to: (at: Pt) => Pt): Project =>
  p.wires.some(w => w.bends.length && along.has(splitRef(w.from)[0]) && along.has(splitRef(w.to)[0]))
    ? { ...p, wires: p.wires.map(w => w.bends.length && along.has(splitRef(w.from)[0]) && along.has(splitRef(w.to)[0]) ? { ...w, bends: w.bends.map(to) } : w) } : p

/** Holes that were joined to a leg of these parts and no longer are */
function brokenBy(before: Project, after: Project, defs: Defs, ids: string[]): Ref[] {
  const out = new Set<Ref>(), all = taken(before)
  for (const id of ids) for (const [pin, hole] of Object.entries(partOf(before, id)?.leads ?? {})) {
    const now = partOf(after, id)?.leads?.[pin], home = now ? groupOf(after, defs, now) : []
    for (const h of groupOf(before, defs, hole)) {
      const by = all.get(h); if (!by || h === hole || 'part' in by && by.part === id) continue
      const other = 'part' in by ? partOf(after, by.part)?.leads?.[by.pin] : h
      if (!other || !home.includes(other)) out.add(h)
    }
  }
  return [...out]
}

/** A new part lying loose with the middle of its drawing at a point. Follow with moveParts to drop it. */
export function addLoose(p: Project, defs: Defs, type: string, middleAt: Pt, more: { id?: string; props?: Record<string, PropValue>; rot?: Rot } = {}): Done {
  const def = defs[type]; if (!def) return { ok: false, why: SAY.gone }
  if (p.parts.length >= LIMITS.parts) return { ok: false, why: SAY.parts }
  const id = more.id && !partOf(p, more.id) ? more.id : partId(p, type), props = more.props ?? {}
  const part: Part = { id, type, at: [0, 0], rot: more.rot ?? 0, ...(Object.keys(props).length ? { props } : {}) }
  const c = middle(boxOf({ ...p, parts: [part] }, defs, part))
  part.at = [middleAt[0] - c[0], middleAt[1] - c[1]]
  return { ok: true, id, project: { ...p, parts: [...p.parts, part] } }
}
export function addPart(p: Project, defs: Defs, type: string, middleAt: Pt, more?: Parameters<typeof addLoose>[4]): Done {
  const a = addLoose(p, defs, type, middleAt, more); if (!a.ok) return a
  const m = moveParts(a.project, defs, [a.id], [0, 0])
  return m.blocked ? { ok: false, why: m.blocked } : { ok: true, id: a.id, project: m.project }
}

/** Put legs into named holes */
export function plugIn(p: Project, defs: Defs, id: string, leads: Record<string, Ref>): Done {
  const part = partOf(p, id), used = taken(p, x => x === id), holes = Object.values(leads); if (!part) return { ok: false, why: SAY.gone }
  if (holes.some(h => !refPos(p, defs, h))) return { ok: false, why: SAY.gone }
  if (holes.some(h => used.has(h)) || new Set(holes).size < holes.length) return { ok: false, why: SAY.used }
  const { at: _, ...rest } = part
  return { ok: true, id, project: swapParts(p, new Map([[id, { ...rest, leads }]])) }
}

/** Move one lead of a part with two long leads (resistor, diode) */
export function moveLead(p: Project, defs: Defs, id: string, pin: string, to: Pt): Moved {
  const part = partOf(p, id)!, legs = legsOf(p, defs, part), other = Object.keys(legs).find(k => k !== pin)!
  const hole = nearestHole(p, defs, to, 0.75), used = taken(p, x => x === id)
  if (!hole || !part.leads?.[other]) return { project: p, lands: [], breaks: [], blocked: SAY.miss }
  if (used.has(hole) || part.leads[other] === hole) return { project: p, lands: [hole], breaks: [], blocked: SAY.used }
  const project = swapParts(p, new Map([[id, { ...part, leads: { ...part.leads, [pin]: hole } }]]))
  return { project, lands: [hole], breaks: brokenBy(p, project, defs, [id]), blocked: null }
}

/** A quarter turn to the right. Plugged-in parts turn round one of their legs, to the first way that fits. */
export function rotate(p: Project, defs: Defs, id: string): Done {
  const part = partOf(p, id); if (!part) return { ok: false, why: SAY.gone }
  const old = placeOf(p, defs, part)
  if (isBase(defs, part)) {
    const c = middle(boxOf(p, defs, part)), rot = quarter((part.rot ?? 0) + 90), o = turn([old.x - c[0], old.y - c[1]], 90), at: Pt = [Math.round(c[0] + o[0]), Math.round(c[1] + o[1])]
    const changed = new Map<string, Part>([[id, { ...part, at, rot }]]), along = movesWith(p, [id])
    for (const x of p.parts) if (x.id !== id && along.has(x.id)) changed.set(x.id, { ...x, rot: quarter((x.rot ?? 0) + 90) })
    const next = swapParts(p, changed), box = boxOf(next, defs, partOf(next, id)!)
    if (next.parts.some(x => x.id !== id && isBase(defs, x) && overlap(box, boxOf(next, defs, x)))) return { ok: false, why: SAY.turn }
    return { ok: true, id, project: moveBends(next, along, q => { const t = turn([q[0] - old.x, q[1] - old.y], 90); return [t[0] + at[0], t[1] + at[1]] }) }
  }
  const legs = legsOf(p, defs, part), used = taken(p, x => x === id), table = swapParts(p, new Map([[id, loosen(part, [0, 0], 0)]]))
  const pivots = part.leads ? Object.values(legs) : [middle(boxOf(p, defs, part)).map(Math.round) as Pt]
  for (const by of [90, 180, 270]) for (const c of pivots) {
    const moved = Object.fromEntries(Object.entries(legs).map(([k, q]) => { const t = turn([q[0] - c[0], q[1] - c[1]], by); return [k, [Math.round(t[0] + c[0]), Math.round(t[1] + c[1])] as Pt] }))
    const s = settle(table, defs, part, moved, used), rot = quarter(old.deg + by)
    if ('leads' in s) { const { at: _, ...rest } = part; return { ok: true, id, project: swapParts(p, new Map([[id, { ...rest, rot, leads: s.leads }]])) } }
    if ('loose' in s && !part.leads) return { ok: true, id, project: swapParts(p, new Map([[id, loosen(part, Object.values(moved)[0], rot)]])) }
  }
  return { ok: false, why: SAY.turn }
}

function wireProblem(p: Project, defs: Defs, from: Ref, to: Ref, not?: string): string | null {
  if (!refPos(p, defs, from) || !refPos(p, defs, to)) return SAY.gone
  if (from === to) return SAY.same
  const others = p.wires.filter(w => w.id !== not)
  if (others.some(w => w.from === from && w.to === to || w.from === to && w.to === from)) return SAY.twice
  const used = taken(p, id => id === not)
  for (const r of [from, to]) if (used.has(r) && onlyOne(p, defs, r)) return usedText(p, defs, r)
  return null
}
/** Can a wire end here? The reason if not. */
export const whyNot = (p: Project, defs: Defs, r: Ref, not?: string): string | null => taken(p, id => id === not).has(r) && onlyOne(p, defs, r) ? usedText(p, defs, r) : null

export function addWire(p: Project, defs: Defs, from: Ref, to: Ref, bends: Pt[] = [], color?: WireColor): Done {
  if (p.wires.length >= LIMITS.wires) return { ok: false, why: SAY.wires }
  const why = wireProblem(p, defs, from, to); if (why) return { ok: false, why }
  const id = wireId(p); return { ok: true, id, project: { ...p, wires: [...p.wires, { id, from, to, color: color ?? autoColor(p, defs, from, to), bends }] } }
}
const swapWire = (p: Project, id: string, change: (w: Wire) => Wire): Project => ({ ...p, wires: p.wires.map(w => w.id === id ? change(w) : w) })
/** A wire in a power colour changes colour with its new end. Any other colour stays. */
export function moveWireEnd(p: Project, defs: Defs, id: string, end: 'from' | 'to', to: Ref): Done {
  const w = p.wires.find(x => x.id === id); if (!w) return { ok: false, why: SAY.gone }
  if (w[end] === to) return { ok: true, id, project: p }
  const next = { ...w, [end]: to }, why = wireProblem(p, defs, next.from, next.to, id); if (why) return { ok: false, why }
  const rest = { ...p, wires: p.wires.filter(x => x.id !== id) }, was = powerColor(rest, defs, [w.from, w.to]), now = powerColor(rest, defs, [next.from, next.to])
  const color = was === w.color && now !== was ? now ?? autoColor(rest, defs, next.from, next.to) : w.color
  return { ok: true, id, project: swapWire(p, id, () => ({ ...next, color })) }
}
/** Put a corner of a wire somewhere. `bends` is every corner it has now, also the ones we chose for it. */
export const bend = (p: Project, id: string, bends: Pt[]): Project => swapWire(p, id, w => ({ ...w, bends: bends.map(b => [Math.round(b[0] * 2) / 2, Math.round(b[1] * 2) / 2]) }))
export const setColor = (p: Project, ids: string[], color: WireColor): Project => ({ ...p, wires: p.wires.map(w => ids.includes(w.id) ? { ...w, color } : w) })
export const setProp = (p: Project, id: string, prop: string, value: PropValue): Project => swapParts(p, new Map(p.parts.filter(x => x.id === id).map(x => [id, { ...x, props: { ...x.props, [prop]: value } }])))

/** Take parts and wires away. Whatever was plugged into them stays where it was, loose. */
export function remove(p: Project, defs: Defs, ids: string[]): Project {
  const gone = new Set(ids), left = (r: Ref) => !gone.has(splitRef(r)[0])
  const parts = p.parts.filter(x => !gone.has(x.id)).map(x => {
    if (Object.values(x.leads ?? {}).every(left)) return x
    const pl = placeOf(p, defs, x); return loosen(x, [pl.x, pl.y], quarter(pl.deg))
  })
  return tidyCode({ ...p, parts, wires: p.wires.filter(w => !gone.has(w.id) && left(w.from) && left(w.to)) })
}

export interface Clip { parts: Part[]; wires: Wire[] }
/** Copies the parts and the wires that go only between them */
export function copy(p: Project, defs: Defs, ids: string[]): Clip {
  const set = new Set(ids), wires = p.wires.filter(w => set.has(splitRef(w.from)[0]) && set.has(splitRef(w.to)[0]))
  const parts = p.parts.filter(x => set.has(x.id)).map(x => {
    if (x.leads && Object.values(x.leads).every(h => set.has(splitRef(h)[0]))) return x
    const pl = placeOf(p, defs, x); return isBase(defs, x) ? x : loosen(x, [pl.x, pl.y], quarter(pl.deg))
  })
  return structuredClone({ parts, wires })
}
/** Adds copies, still loose and at the same place. Drop them with moveParts. */
export function paste(p: Project, clip: Clip): { ok: true; project: Project; ids: string[] } | { ok: false; why: string } {
  if (!clip.parts.length) return { ok: false, why: SAY.gone }
  if (p.parts.length + clip.parts.length > LIMITS.parts) return { ok: false, why: SAY.parts }
  if (p.wires.length + clip.wires.length > LIMITS.wires) return { ok: false, why: SAY.wires }
  let q = p; const name = new Map<string, string>(), to = (r: Ref) => { const [id, pin] = splitRef(r); return ref(name.get(id)!, pin) }
  for (const x of clip.parts) { const id = partId(q, x.type); name.set(x.id, id); q = { ...q, parts: [...q.parts, { ...x, id }] } }
  const ids = [...name.values()], set = new Set(ids)
  q = { ...q, parts: q.parts.map(x => set.has(x.id) && x.leads ? { ...x, leads: Object.fromEntries(Object.entries(x.leads).map(([k, h]) => [k, to(h)])) } : x) }
  for (const w of clip.wires) q = { ...q, wires: [...q.wires, { ...w, id: wireId(q), from: to(w.from), to: to(w.to) }] }
  return { ok: true, project: q, ids }
}
/** Room for wires between things that stand on the table */
const GAP = 6
/** The free place nearest to where these parts are now. With `plugged`, legs must end up in holes. */
export function findRoom(p: Project, defs: Defs, ids: string[], plugged: boolean, reach = plugged ? 28 : 45): Pt | null {
  const steps: Pt[] = []
  for (let x = -reach; x <= reach; x++) for (let y = -reach; y <= reach; y++) steps.push([x, y])
  steps.sort((a, b) => dist(a, [0, 0]) - dist(b, [0, 0]) || b[1] - a[1] || b[0] - a[0])
  const set = new Set(ids), bases = p.parts.filter(x => set.has(x.id) && isBase(defs, x)).map(x => boxOf(p, defs, x)), others = p.parts.filter(x => !set.has(x.id) && isBase(defs, x)).map(x => boxOf(p, defs, x))
  const crowded = ([x, y]: Pt) => bases.some(b => others.some(o => overlap({ x0: b.x0 + x - GAP, x1: b.x1 + x + GAP, y0: b.y0 + y - GAP, y1: b.y1 + y + GAP }, o)))
  // Best is a place where the legs join nothing by accident; the long power lines and two legs in one group come last
  const busy = new Set([...taken(p, id => set.has(id)).keys()].flatMap(r => groupOf(p, defs, r)))
  const grade = (lands: Ref[]) => { const g = lands.map(r => groupOf(p, defs, r)); return g.some(x => x.length > 5) || new Set(g.map(x => x[0])).size < Math.min(2, g.length) ? 2 : lands.some(r => busy.has(r)) ? 1 : 0 }
  let second: Pt | null = null, best = 3
  for (const by of steps) {
    if (crowded(by)) continue
    const m = moveParts(p, defs, ids, by); if (m.blocked || plugged && !m.lands.length) continue
    const g = plugged ? grade(m.lands) : 0; if (!g) return by
    if (g < best) { best = g; second = by }
  }
  return second
}
/** A copy beside the original, plugged in if the original is */
export function duplicate(p: Project, defs: Defs, ids: string[]): { ok: true; project: Project; ids: string[] } | { ok: false; why: string } {
  const made = paste(p, copy(p, defs, ids)); if (!made.ok) return made
  const plugged = ids.some(id => partOf(p, id)?.leads && !ids.includes(splitRef(Object.values(partOf(p, id)!.leads!)[0])[0]))
  const by = findRoom(made.project, defs, made.ids, plugged) ?? findRoom(made.project, defs, made.ids, false)
  return by ? { ok: true, ids: made.ids, project: moveParts(made.project, defs, made.ids, by).project } : { ok: false, why: SAY.base }
}
