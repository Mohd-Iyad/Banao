import { buildNets } from '../../src/model/nets'
import { emptyProject, type Part, type Project, ref, splitRef, type Wire } from '../../src/model/types'
import { PARTS } from '../../src/parts'
import { isBoard } from '../../src/parts/boards'
import type { Drawing } from '../../src/instruments/schematic/layout'
import { type Box, textBox } from '../../src/instruments/schematic/symbols'
import { isBread } from '../../src/parts/boards'

/** Reads the connections back from what is drawn, as a person would: touching lines, dots, and pins with the same name. Knows nothing about the circuit. */
export function readBack(d: Drawing): (r: string) => number {
  const up = new Map<string, string>(), root = (k: string): string => { const u = up.get(k) ?? k; return u === k ? k : root(u) }, join = (a: string, b: string) => { up.set(root(a), root(b)) }
  const on = ([a, b, c, e]: Box, x: number, y: number) => x >= Math.min(a, c) && x <= Math.max(a, c) && y >= Math.min(b, e) && y <= Math.max(b, e)
  d.wires.forEach((w, i) => { if (w[0] !== w[2] && w[1] !== w[3]) throw new Error('a wire is not straight'); d.wires.forEach((v, j) => {
    if (j <= i) return
    // An end that touches another wire is joined to it. So is a wire lying on top of another one.
    const touch = [[w[0], w[1]], [w[2], w[3]]].some(([x, y]) => on(v, x, y)) || [[v[0], v[1]], [v[2], v[3]]].some(([x, y]) => on(w, x, y))
    if (touch) join(`w${i}`, `w${j}`)
  }) })
  for (const [x, y] of d.dots) { const here = d.wires.flatMap((w, i) => on(w, x, y) ? [i] : []); here.forEach(i => join(`w${i}`, `w${here[0]}`)) }
  for (const s of d.symbols) for (const t of s.terms) { const x = s.x + t.x, y = s.y + t.y; for (const r of t.refs) join(`p${r}`, `t${x} ${y} ${s.id}`); d.wires.forEach((w, i) => { if (on(w, x, y)) join(`w${i}`, `t${x} ${y} ${s.id}`) }) }
  d.flags.forEach((f, k) => { const key = f.kind === 'open' ? `open${k}` : `${f.kind} ${f.text}`; d.wires.forEach((w, i) => { if (on(w, f.x, f.y)) join(`w${i}`, key) }) })
  const n = new Map<string, number>(); return r => { const k = root(`p${r}`); if (!n.has(k)) n.set(k, n.size); return n.get(k)! }
}
/** Where the drawing says something else than the wiring. Empty is right. */
export function wrong(p: Project, d: Drawing): string[] {
  const out: string[] = [], nets = buildNets(p, PARTS), read = readBack(d), shown = d.symbols.flatMap(s => s.terms.flatMap(t => t.refs)), seen = new Set(shown)
  if (seen.size !== shown.length) out.push('a pin is drawn twice')
  const a = new Map<number, number>(), b = new Map<number, number>()
  for (const r of shown) { const x = nets.of(r), y = read(r); if ((a.get(x) ?? y) !== y) out.push(`${r}: a connection is missing`); if ((b.get(y) ?? x) !== x) out.push(`${r}: joined to something it should not be`); a.set(x, y); b.set(y, x) }
  for (const part of p.parts) if (!isBread(part.type) && PARTS[part.type]) {
    if (!d.symbols.some(s => s.id === part.id)) out.push(`${part.id} is not drawn`)
    for (const q of PARTS[part.type].pins) { const r = ref(part.id, q.id); if (seen.has(r)) continue; const others = nets.groups[nets.of(r)].filter(o => { const [id, pin] = splitRef(o); return p.parts.find(x => x.id === id)!.type !== 'breadboard' && !(id === part.id && (pin === q.id || PARTS[part.type].joined?.some(j => j.includes(pin) && j.includes(q.id)))) }); if (others.length || !isBoard(part.type)) out.push(`${r} is used but not drawn`) }
  }
  return out
}
const hit = (a: Box, b: Box, by = 0.5) => a[0] < b[2] - by && b[0] < a[2] - by && a[1] < b[3] - by && b[1] < a[3] - by
/** Symbols, texts and wires that lie on each other. Empty is right. */
export function overlaps(d: Drawing): string[] {
  const out: string[] = [], things: { name: string; own: string; body: boolean; b: Box }[] = []
  for (const s of d.symbols) { things.push({ name: s.id, own: s.id, body: true, b: [s.body[0] + s.x, s.body[1] + s.y, s.body[2] + s.x, s.body[3] + s.y] }); for (const t of s.texts) things.push({ name: `"${t.s}" of ${s.id}`, own: s.id, body: false, b: textBox({ ...t, x: t.x + s.x, y: t.y + s.y }) }) }
  d.flags.forEach((f, i) => things.push({ name: `flag ${f.kind} ${f.text}`, own: `f${i}`, body: false, b: f.box }))
  things.forEach((a, i) => things.slice(i + 1).forEach(b => { if (!(a.own === b.own && (a.body || b.body)) && hit(a.b, b.b)) out.push(`${a.name} on ${b.name}`) }))
  for (const w of d.wires) { const box: Box = [Math.min(w[0], w[2]), Math.min(w[1], w[3]), Math.max(w[0], w[2]), Math.max(w[1], w[3])], line: Box = [box[0] - .6, box[1] - .6, box[2] + .6, box[3] + .6]; for (const t of things) if (hit(line, t.b, 1)) out.push(`a wire on ${t.name}`) }
  return out
}

export function dice(seed: number) { let s = (seed * 48271 + 11) % 2147483647; return () => (s = s * 16807 % 2147483647) / 2147483647 }
/** A random circuit: some legs in a breadboard, the rest joined by loose wires. Nobody would build it, but it must still be drawn right. */
export function randomCircuit(seed: number, most = 16): Project {
  const r = dice(seed); for (let i = 0; i < 5; i++) r()
  const pick = <T,>(a: T[]) => a[Math.floor(r() * a.length)], types = Object.keys(PARTS).filter(t => t !== 'uno' && t !== 'breadboard'), parts: Part[] = [{ id: 'bb1', type: 'breadboard', at: [0, 30] }], used = new Set<string>()
  if (r() < 0.85) parts.push({ id: 'uno', type: 'uno', at: [0, 0] }); if (r() < 0.05) parts.push({ id: 'uno2', type: 'uno', at: [60, 0] })
  const holes = PARTS.breadboard.pins.map(q => q.id), hole = () => { for (;;) { const h = pick(holes); if (!used.has(h) || used.size === holes.length) { used.add(h); return `bb1:${h}` } } }
  const n = 1 + Math.floor(r() * most); for (let i = 0; i < n; i++) { const type = pick(types), def = PARTS[type]; parts.push({ id: `p${i}`, type, at: [i * 5, 60], ...(def.mount !== 'base' && r() < 0.6 && { leads: Object.fromEntries(def.pins.filter(() => r() < 0.95).map(q => [q.id, hole()])) }) }) }
  const pins = parts.filter(x => !isBread(x.type)).flatMap(x => PARTS[x.type].pins.filter(q => !x.leads?.[q.id]).map(q => ref(x.id, q.id))), wires: Wire[] = [], m = Math.floor(n * (1 + r() * 2))
  for (let i = 0; i < m; i++) wires.push({ id: `w${i}`, from: pick(pins) ?? hole(), to: r() < 0.5 ? hole() : pick(pins) ?? hole(), color: 'green', bends: [] })
  return { ...emptyProject(), parts, wires }
}
