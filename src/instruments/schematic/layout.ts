// Turns the wiring into a circuit drawing: what goes where, which wires are drawn, and which points only share a name.
import { isBoard, plusPins, isBread } from '../../parts/boards'
import type { Defs } from '../../model/geometry'
import { buildNets } from '../../model/nets'
import { type Part, type Project, type Ref, partOf, ref } from '../../model/types'
import { type End, G, Grid } from './route'
import { block, type Box, CHAR, endsOf, isTwo, mirror, nameOf, type Shape, shapeOf, type Side, type Term, type Text, textBox, two, valueOf } from './symbols'

/** A name on a pin instead of a wire. The same kind and text means the same connection. `open`: joined to nothing. */
export interface Flag { kind: 'power' | 'ground' | 'label' | 'open'; text: string; x: number; y: number; side: Side; box: Box }
export interface Drawn extends Shape { id: string; name: string; x: number; y: number }
/** Everything on the drawing, in places on the page */
export interface Drawing { symbols: Drawn[]; wires: Box[]; dots: [number, number][]; flags: Flag[]; box: Box }

const DIR: Record<Side, number> = { r: 0, b: 1, l: 2, t: 3 }, STEP: Record<Side, [number, number]> = { r: [1, 0], b: [0, 1], l: [-1, 0], t: [0, -1] }
const up = (v: number) => Math.ceil(v / G - 1e-6) * G
const move = (b: Box, x: number, y: number): Box => [b[0] + x, b[1] + y, b[2] + x, b[3] + y]
const around = (list: Box[]): Box => list.reduce((a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])], [Infinity, Infinity, -Infinity, -Infinity])
const stub = (t: Term): [number, number] => [t.x + STEP[t.side][0] * G, t.y + STEP[t.side][1] * G]

type Kind = 'power' | 'ground' | 'signal' | 'open'
interface Net { kind: Kind; text: string }

/** What each group of pins is: a supply, a ground, a signal between parts, or nothing */
function kinds(p: Project, defs: Defs, of: (r: Ref) => number, terms: Map<number, number>): Map<number, Net> {
  const out = new Map<number, Net>(), taken = new Set<string>(), named = new Map<number, Net>()
  const once = (text: string) => { let t = text, i = 2; while (taken.has(t)) t = `${text || 'GND'} ${i++}`; taken.add(t); return t }
  const give = (r: Ref, kind: Kind, text: string) => { const n = of(r); if (n >= 0 && !named.has(n)) named.set(n, { kind, text: once(text) }) }
  const of_ = (type: string) => p.parts.filter(x => x.type === type && defs[type]), boards = p.parts.filter(x => isBoard(x.type) && defs[x.type]), battery = of_('battery9v'), supply = of_('supply'), wave = of_('siggen')
  for (const u of boards) give(ref(u.id, 'GND.1'), 'ground', '')
  for (const s of [...battery, ...supply, ...wave]) give(ref(s.id, '-'), 'ground', '')
  for (const u of boards) if (isBoard(u.type)) for (const q of plusPins(u.type)) give(ref(u.id, q), 'power', q === '3V3' ? '3.3V' : q)
  for (const s of battery) give(ref(s.id, '+'), 'power', '9V')
  for (const s of supply) give(ref(s.id, '+'), 'power', 'V+')
  let next = 1
  for (const [n, count] of terms) out.set(n, count < 2 ? { kind: 'open', text: '' } : named.get(n) ?? { kind: 'signal', text: '' })
  for (const [n, net] of out) if (net.kind === 'signal') {
    const pin = boards.length === 1 && defs[boards[0].type].pins.find(q => of(ref(boards[0].id, q.id)) === n)?.id; net.text = once(pin ? /^\d/.test(pin) ? `Pin ${pin}` : pin : `Net ${next++}`)
  }
  return out
}

interface Item { id: string; name: string; shape: Shape; /** Space it needs, from its own zero point */ room: Box; col: number; right: boolean; x: number; y: number; order: number }

export function drawSchematic(p: Project, defs: Defs): Drawing {
  const nets = buildNets(p, defs), of = nets.of, parts = p.parts.filter(x => defs[x.type] && !isBread(x.type)), main = parts.find(x => isBoard(x.type))
  // Which board pins are used: joined to anything but themselves
  const own = (part: Part) => { const seen = new Set<string>(), out: string[][] = []; for (const q of defs[part.type].pins) if (!seen.has(q.id)) { const g = defs[part.type].joined?.find(j => j.includes(q.id)) ?? [q.id]; g.forEach(x => seen.add(x)); out.push(g) } return out }
  const terms = new Map<number, number>()
  for (const part of parts) for (const g of own(part)) { const n = of(ref(part.id, g[0])); terms.set(n, (terms.get(n) ?? 0) + 1) }
  const kind = kinds(p, defs, of, terms), kindOf = (r: Ref) => kind.get(of(r))!, isWire = (r: Ref) => kindOf(r).kind === 'signal'
  const pinsOf = (part: Part) => own(part).filter(g => !isBoard(part.type) || kindOf(ref(part.id, g[0])).kind !== 'open')

  // --- Which side and column: signals go away from the board, sensors on its left, everything else on its right ---
  const onNet = new Map<number, Set<string>>(); for (const part of parts) for (const g of pinsOf(part)) { const r = ref(part.id, g[0]); if (isWire(r)) onNet.set(of(r), (onNet.get(of(r)) ?? new Set()).add(part.id)) }
  const place = new Map<string, { col: number; right: boolean; via: number }>(), wiresOf = (part: Part) => [...new Set(pinsOf(part).map(g => ref(part.id, g[0])).filter(isWire).map(of))], order: string[] = []
  const senses = (id: string) => ['Inputs', 'Sensors'].includes(defs[partOf(p, id)!.type].group)
  const spread = (from: string[]) => { for (let i = 0; i < from.length; i++) { const at = place.get(from[i])!; for (const n of wiresOf(partOf(p, from[i])!)) for (const id of onNet.get(n)!) if (!place.has(id)) { place.set(id, { col: at.col + 1, right: at.right, via: n }); order.push(id); from.push(id) } } }
  if (main) {
    place.set(main.id, { col: 0, right: true, via: -1 }); const first: string[] = []
    for (const n of wiresOf(main)) { const right = ![...onNet.get(n)!].some(senses); for (const id of onNet.get(n)!) if (!place.has(id)) { place.set(id, { col: 1, right, via: n }); order.push(id); first.push(id) } }
    spread(first)
  }
  const count = (right: boolean) => [...place.values()].filter(x => x.col && x.right === right).length
  for (const part of [...parts].sort((a, b) => Number(isTwo(a.type)) - Number(isTwo(b.type)) || wiresOf(a).length - wiresOf(b).length)) if (!place.has(part.id)) { place.set(part.id, { col: 1, right: count(true) <= count(false) || !main, via: -1 }); order.push(part.id); spread([part.id]) }

  // --- The symbols, turned so that supplies are above and grounds below ---
  const label = (g: string[]) => g.includes('5V') ? '5V' : g[0] === '3V3' ? '3.3V' : g[0].replace(/\.\d$/, '')
  const boardShape = (part: Part, sides: Record<Side, { pins: string[]; label: string }[]>, ys: { l: number[]; r: number[] }): Shape => {
    const name = nameOf(p.parts, part), all = [0, ...ys.l, ...ys.r], s = block(part.id, name, sides, ys, Math.max(180, up(Math.max(sides.t.length, sides.b.length) * 70 + 20)))
    s.texts.push({ s: name, x: s.body[2] / 2, y: Math.round((Math.min(...all) + Math.max(...all)) / 2) + 5, anchor: 'middle', kind: 'name' }); return s
  }
  const sideOf = (g: string[], other: Side): Side => /GND/.test(g[0]) ? 'b' : /^(5V|3V3|VIN|IOREF)$/.test(g[0]) ? 't' : other
  const make = (part: Part): Shape => {
    if (isBoard(part.type)) { const sides: Record<Side, { pins: string[]; label: string }[]> = { l: [], r: [], t: [], b: [] }; for (const g of pinsOf(part)) sides[sideOf(g, 'l')].push({ pins: g, label: label(g) }); const s = boardShape(part, sides, { l: sides.l.map((_, i) => i * 20), r: [] }); return place.get(part.id)!.right ? s : mirror(s) }
    const def = defs[part.type], name = nameOf(p.parts, part, def), value = valueOf(part, def), at = place.get(part.id)!, face = (s: Shape) => at.right ? s : mirror(s)
    if (!isTwo(part.type)) return face(shapeOf(part, def, name, value))
    const [a, b] = endsOf(part.type).map(e => kindOf(ref(part.id, e[0])).kind), [na, nb] = endsOf(part.type).map(e => of(ref(part.id, e[0]))), rank = { power: 0, signal: 1, open: 2, ground: 3 }
    const upright = a === 'power' || b === 'power' || a === 'ground' || b === 'ground' || part.type === 'battery9v' || part.type === 'supply' || part.type === 'siggen'
    return face(two(part, name, value, upright, upright ? rank[b] < rank[a] : a === 'open' && b === 'signal' || b === 'signal' && nb === at.via && na !== at.via))
  }
  const shapes = new Map(order.map(id => [id, make(partOf(p, id)!)]))
  const labels = new Set<number>(); for (const [n, net] of kind) if (net.kind === 'signal' && terms.get(n)! > 9) labels.add(n)
  for (;;) { const d = attempt(labels); if (d) return d }

  /** Lays everything out with these nets shown as names. Returns null after adding nets that could not be drawn as wires. */
  function attempt(labels: Set<number>): Drawing | null {
    const asFlag = (t: Term) => { const n = of(t.refs[0]), k = kind.get(n)!; return k.kind !== 'signal' || labels.has(n) }
    const flagOf = (t: Term, x: number, y: number): Flag => {
      const k = kindOf(t.refs[0]), type = k.kind === 'signal' ? 'label' : k.kind, [dx, dy] = STEP[t.side], sx = x + dx * G, sy = y + dy * G, w = type === 'open' ? 8 : Math.max(22, k.text ? k.text.length * CHAR + 10 : 0), tall = type === 'open' ? 8 : type === 'ground' && !k.text ? 16 : type === 'label' ? 20 : 30
      const box: Box = dx ? dx > 0 ? [sx, sy - 9, sx + (type === 'open' ? 8 : w + 14), sy + 9] : [sx - (type === 'open' ? 8 : w + 14), sy - 9, sx, sy + 9] : dy < 0 ? [sx - w / 2, sy - tall, sx + w / 2, sy] : [sx - w / 2, sy, sx + w / 2, sy + tall]
      return { kind: type, text: k.text, x: sx, y: sy, side: t.side, box }
    }
    const roomOf = (s: Shape): Box => around([s.body, ...s.texts.map(textBox), ...s.terms.map((t): Box => { const [x, y] = stub(t); return asFlag(t) ? around([flagOf(t, t.x, t.y).box, [t.x, t.y, x, y]]) : [Math.min(t.x, x - 5), Math.min(t.y, y - 5), Math.max(t.x, x + 5), Math.max(t.y, y + 5)] })])
    const items: Item[] = order.map((id, i) => { const s = shapes.get(id)!, at = place.get(id)!; return { id, name: nameOf(p.parts, partOf(p, id)!, defs[partOf(p, id)!.type]), shape: s, room: roomOf(s), col: at.col, right: at.right, x: 0, y: 0, order: i } })
    const columns = new Map<number, Item[]>(); for (const it of items) { const k = it.right ? it.col : -it.col; columns.set(k, [...columns.get(k) ?? [], it]) }

    // --- Heights: each column keeps its order and its gaps, and otherwise moves to make wires straight ---
    const pinY = (n: number, near: Item[]) => { const ys: number[] = []; for (const o of near) for (const t of o.shape.terms) if (of(t.refs[0]) === n) ys.push(o.y + stub(t)[1]); return ys }
    const linksOf = (s: Shape) => s.terms.filter(t => isWire(t.refs[0]) && !labels.has(of(t.refs[0])))
    const settle = (list: Item[], wish: (it: Item) => number | null) => {
      const sums: { v: number; n: number; k: number }[] = [], off: number[] = []; let o = 0
      list.forEach((it, i) => { if (i) o += up(list[i - 1].room[3] - it.room[1] + G); off.push(o) })
      list.forEach((it, i) => { const w = wish(it), weight = w === null ? 0.01 : 1; let b = { v: ((w ?? it.y) - off[i]) * weight, n: weight, k: 1 }; while (sums.length && sums.at(-1)!.v / sums.at(-1)!.n > b.v / b.n) { const a = sums.pop()!; b = { v: a.v + b.v, n: a.n + b.n, k: a.k + b.k } } sums.push(b) })
      let i = 0; for (const b of sums) { const y = Math.round(b.v / b.n / G) * G; for (let k = 0; k < b.k; k++, i++) list[i].y = y + off[i] }
    }
    const wishFrom = (...near: (Item[] | undefined)[]) => (it: Item) => { const all: number[] = []; for (const t of linksOf(it.shape)) for (const y of pinY(of(t.refs[0]), near.flatMap(x => x ?? []))) all.push(y - stub(t)[1]); return all.length ? all.reduce((a, b) => a + b) / all.length : null }
    const keys = [...columns.keys()].sort((a, b) => Math.abs(b) - Math.abs(a)), inner = (k: number) => columns.get(k > 0 ? k - 1 : k + 1), outer = (k: number) => columns.get(k > 0 ? k + 1 : k - 1)
    for (const k of [...keys].reverse()) settle(columns.get(k)!, () => null)
    for (let round = 0; round < 4; round++) { for (const k of [...keys].reverse()) settle(columns.get(k)!, wishFrom(inner(k), outer(k))); for (const k of keys) settle(columns.get(k)!, wishFrom(outer(k)) ) }

    // --- The board stretches, so its pins meet the parts straight on ---
    if (main) {
      const pins: Record<Side, { pins: string[]; label: string }[]> = { l: [], r: [], t: [], b: [] }, wish = new Map<string, number>()
      for (const g of pinsOf(main)) {
        const n = of(ref(main.id, g[0])), q = { pins: g, label: label(g) }, right = !(place.size > 1 && [...onNet.get(n) ?? []].some(id => id !== main.id && senses(id)))
        const side = sideOf(g, right ? 'r' : 'l'); pins[side].push(q)
        if (side === 'l' || side === 'r') { const ys = pinY(n, columns.get(side === 'r' ? 1 : -1) ?? []); wish.set(g[0], ys.length ? Math.min(...ys) : 1e6) }
      }
      const ys = { l: [] as number[], r: [] as number[] }
      for (const s of ['l', 'r'] as const) {
        pins[s].sort((a, b) => wish.get(a.pins[0])! - wish.get(b.pins[0])!)
        const list = pins[s].map(q => ({ id: '', name: '', shape: null as never, room: [0, 0, 0, 10] as Box, col: 0, right: true, x: 0, y: 0, order: 0, want: wish.get(q.pins[0])! })), top = list.find(x => x.want < 1e6)?.want ?? 0; let last = top
        for (const it of list) { if (it.want === 1e6) it.want = last + 20; last = it.want }
        settle(list, it => (it as typeof list[number]).want); ys[s] = list.map(x => x.y)
      }
      const base = Math.min(...ys.l, ...ys.r, Infinity), y0 = Number.isFinite(base) ? base : 0, s = boardShape(main, pins, { l: ys.l.map(y => y - y0), r: ys.r.map(y => y - y0) })
      items.unshift({ id: main.id, name: nameOf(p.parts, main), shape: s, room: roomOf(s), col: 0, right: true, x: 0, y: y0, order: -1 })
    }

    // --- Widths: room between columns for every wire that turns there ---
    const lanes = (k: number) => { const all = new Set<number>(); for (const it of columns.get(k) ?? []) for (const t of linksOf(it.shape)) all.add(of(t.refs[0])); return 20 + Math.min(12, all.size) * G }
    const board = items[0]?.order === -1 ? items[0] : null; let right = board ? board.room[2] : 0, left = board ? board.room[0] : 0
    for (const k of [...columns.keys()].sort((a, b) => Math.abs(a) - Math.abs(b))) {
      const list = columns.get(k)!, r = around(list.map(i => i.room))
      if (k > 0) { const x = up(right + lanes(k) - r[0]); list.forEach(i => { i.x = x }); right = x + r[2] } else { const x = -up(-(left - lanes(k) - r[2])); list.forEach(i => { i.x = x }); left = x + r[0] }
    }

    // --- Names first, then wires round them ---
    const flags: Flag[] = [], wires: Box[] = [], dots: [number, number][] = [], ends = new Map<number, End[]>(), whole = around(items.map(i => move(i.room, i.x, i.y))), grid = new Grid(items.length ? whole : [0, 0, 0, 0])
    for (const it of items) { grid.block(move(it.shape.body, it.x, it.y)); for (const t of it.shape.texts) grid.block(move(textBox(t), it.x, it.y)) }
    for (const it of items) for (const t of it.shape.terms) {
      const n = of(t.refs[0]), x = it.x + t.x, y = it.y + t.y, [sx, sy] = [x + STEP[t.side][0] * G, y + STEP[t.side][1] * G]; wires.push([x, y, sx, sy])
      if (asFlag(t)) { const f = flagOf(t, x, y); flags.push(f); grid.block(f.box) } else { const e = { x: sx, y: sy, dir: DIR[t.side] }; grid.hold(e, n + 1); ends.set(n, [...ends.get(n) ?? [], e]) }
    }
    const long = (e: End[]) => { const b = around(e.map((q): Box => [q.x, q.y, q.x, q.y])); return b[2] - b[0] + b[3] - b[1] }, failed: number[] = []
    for (const [n, e] of [...ends].sort((a, b) => long(a[1]) - long(b[1]))) { const r = grid.route(n + 1, e, 3, 160); if (r) { wires.push(...r.segs); dots.push(...r.dots) } else failed.push(n) }
    if (failed.length) { failed.forEach(n => labels.add(n)); return null }
    return { symbols: items.map(i => ({ ...i.shape, id: i.id, name: i.name, x: i.x, y: i.y })), wires, dots, flags, box: items.length ? around([whole, ...wires]) : [0, 0, 0, 0] }
  }
}

export const textsOf = (s: Drawn): Text[] => s.texts.map(t => ({ ...t, x: t.x + s.x, y: t.y + s.y }))
