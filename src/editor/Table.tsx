// The drawing: boards, parts, wires and the marks on top of them. Each piece redraws only when it changes itself.
import { computed, effect } from '@preact/signals'
import { Component, createRef } from 'preact'
import { useEffect, useMemo, useState } from 'preact/hooks'
import { lit, type Spot } from '../app/bridge'
import { frame, nets, project, run, selected } from '../app/store'
import { type Edge, edgeOf, type Pose } from '../guide/outline'
import { placeOf, type Place, turn } from '../model/geometry'
import type { Part, Project, Pt, Ref, WireColor } from '../model/types'
import { probes } from '../instruments/probe'
import { PARTS } from '../parts'
import { autoColor } from './colors'
import { dress, forget } from './live'
import { around, type Box, groupOf, defOf, legsOf, pointOf, UNKNOWN, wayOut } from './shape'
import { rounded, type Route, simple } from './route'
import { cam, hand, hover, marked, outcome, routes, shown } from './state'
import { taken } from './ops'
import { partName, placeName, wireName } from './words'

const X = (n: number) => Math.round(n * 1000) / 100
const defaults = (part: Part) => Object.fromEntries((defOf(PARTS, part)?.props ?? []).map(d => [d.id, d.default]))
/** The words a part's drawing depends on */
const looks = (part: Part) => ({ ...defaults(part), ...part.props })
const spin = (part: Part, pl: Place) => {
  const d = defOf(PARTS, part), a = !d || d.mount === 'stretch' ? [0, 0] : d.anchor
  return `translate(${X(pl.x)} ${X(pl.y)})${pl.deg ? ` rotate(${Math.round(pl.deg * 1000) / 1000})` : ''}${a[0] || a[1] ? ` translate(${-X(a[0])} ${-X(a[1])})` : ''}`
}
/** Text from a file is only ever shown as text */
const plain = (s: string) => s.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`)
const unknown = (type: string) => `<rect x="1" y="1" width="${UNKNOWN[0] * 10 - 2}" height="${UNKNOWN[1] * 10 - 2}" rx="4" fill="#FFFAF0" stroke="#847353" stroke-width="1.5" stroke-dasharray="4 3"/><text x="${UNKNOWN[0] * 5}" y="17" text-anchor="middle" font-size="9" font-weight="600" fill="#141A2C">Unknown part</text><text x="${UNKNOWN[0] * 5}" y="29" text-anchor="middle" font-size="8" fill="#4A5063">${plain(type.slice(0, 18))}</text>`

interface PartProps { id: string; type: string; move: string; look: string; span?: number; name: string }
class PartView extends Component<PartProps> {
  g = createRef<SVGGElement>()
  override shouldComponentUpdate(n: Readonly<PartProps>) { const p = this.props; return p.move !== n.move || p.look !== n.look || p.span !== n.span || p.name !== n.name || p.type !== n.type }
  override componentDidMount() { dress(this.props.id, this.g.current!) }
  override componentDidUpdate(was: PartProps) { if (was.look !== this.props.look || was.span !== this.props.span) dress(this.props.id, this.g.current!) }
  override componentWillUnmount() { forget(this.props.id) }
  render({ id, type, move, look, span, name }: PartProps) {
    return <g data-part={id} transform={move} tabindex={0} role="button" aria-label={name}><Drawing type={type} look={look} span={span} box={this.g} /></g>
  }
}
const markup = (type: string, look: string, span?: number) => { const d = Object.hasOwn(PARTS, type) ? PARTS[type] : null; return d ? d.draw(JSON.parse(look), span) : unknown(type) }
function Drawing({ type, look, span, box }: { type: string; look: string; span?: number; box: { current: SVGGElement | null } }) {
  const html = useMemo(() => markup(type, look, span), [type, look, span])
  return <g ref={box} dangerouslySetInnerHTML={{ __html: html }} />
}
export function Parts() {
  const p = shown.value, base = (x: Part) => { const d = defOf(PARTS, x); return !d || d.mount === 'base' ? 0 : 1 }
  return <g>{[...p.parts].sort((a, b) => base(a) - base(b)).map(part => {
    const pl = placeOf(p, PARTS, part)
    return <PartView key={part.id} id={part.id} type={part.type} move={spin(part, pl)} look={JSON.stringify(looks(part))} span={pl.span} name={`${partName(p, PARTS, part.id)}, ${placeName(p, PARTS, part.id)}`} />
  })}</g>
}

const Plug = ({ at, color }: { at: Pt; color: string }) => <circle cx={X(at[0])} cy={X(at[1])} r="3.6" fill={color} stroke="var(--ink)" stroke-width="1.5" />
export const Strand = ({ d, color, ends }: { d: string; color: WireColor; ends: Pt[] }) => <>
  <path class="ed-out" d={d} /><path class="ed-in" d={d} stroke={`var(--w-${color})`} />{color === 'black' && <path class="ed-shine" d={d} />}
  {ends.map((at, i) => <Plug key={i} at={at} color={`var(--w-${color})`} />)}</>
interface WireProps { id: string; route: Route; color: WireColor; name: string }
class WireView extends Component<WireProps> {
  override shouldComponentUpdate(n: Readonly<WireProps>) { return n.route !== this.props.route || n.color !== this.props.color || n.name !== this.props.name }
  render({ id, route, color, name }: WireProps) { return <g data-wire={id} tabindex={0} role="button" aria-label={name}><Strand d={route.d} color={color} ends={[route.pts[0], route.pts.at(-1)!]} /></g> }
}
export function Wires() {
  const p = shown.value, r = routes.value
  return <g class="ed-wires">{p.wires.map(w => { const route = r.get(w.id); return route && <WireView key={w.id} id={w.id} route={route} color={w.color} name={wireName(p, PARTS, w)} /> })}</g>
}

const Rings = ({ at, r, cls }: { at: (Pt | null)[]; r: number; cls: string }) => <g class={cls}>{at.map((q, i) => q && <circle key={i} cx={X(q[0])} cy={X(q[1])} r={r} />)}</g>

/** Everything joined to what is pointed at. Its wires get a halo underneath, so that they keep their colour. */
const joined = computed(() => {
  const h = hover.value, held = hand.value, m = marked.value, p = project.value; if (held && held.kind !== 'wire') return null
  const from: Ref[] = m.length ? m : held?.kind === 'wire' ? [held.over ?? held.from] : h?.kind === 'pin' ? [h.ref] : h?.kind === 'wire' ? [p.wires.find(w => w.id === h.id)?.from ?? ''] : h?.kind === 'part' && h.pin ? [`${h.id}:${h.pin}`] : []
  const n = nets.value, pins = [...new Set(from.map(r => n.of(r)).filter(i => i >= 0))].flatMap(i => n.groups[i]), set = new Set(pins)
  return pins.length ? { from, pins, wires: p.wires.filter(w => set.has(w.from)).map(w => w.id) } : null
})
export const Halo = () => <g class="ed-halo">{joined.value?.wires.map(id => <path key={id} d={routes.value.get(id)?.d ?? ''} />)}</g>
export function Joined() {
  const j = joined.value, p = project.value; if (!j) return null
  let d = ''; for (const r of j.pins) { const at = pointOf(p, PARTS, r); if (at) d += `M${X(at[0]) - 4} ${X(at[1])}a4 4 0 1 0 8 0a4 4 0 1 0 -8 0` }
  return <g class="ed-joined"><path d={d} /><Rings cls="here" r={5.6} at={j.from.map(r => pointOf(p, PARTS, r))} /></g>
}

/** Legs that are not in a hole and have no wire */
export function Loose() {
  const p = shown.value, at = useMemo(() => { const used = taken(p); return p.parts.flatMap(x => { const d = defOf(PARTS, x); return !d || d.mount === 'base' ? [] : Object.entries(legsOf(p, PARTS, x)).filter(([k]) => !x.leads?.[k] && !used.has(`${x.id}:${k}`)).map(([, q]) => q) }) }, [p])
  return <Rings cls="ed-loose" r={3.6} at={at} />
}

/** Turning pieces that reach outside the body, and the ghost of a fast fan. Read from the drawing, in steps of 6 degrees, so that there are few different shapes. */
const TURNS = ['p-horn', 'p-fan', 'p-blur']
function poseOf(id: string): Pose {
  const g = document.querySelector(`.ed-svg [data-part="${CSS.escape(id)}"]`), out: Pose = {}
  for (const cls of TURNS) {
    const e = g?.querySelector(`.${cls}`), m = e && /rotate\(([-\d.]+) ([-\d.]+) ([-\d.]+)\)/.exec(e.getAttribute('transform') ?? ''); if (!e) continue
    if (cls === 'p-blur') { if (Number(e.getAttribute('opacity')) > 0.2) return { [cls]: [0, 0, 0] } } else if (m) out[cls] = [Math.round(+m[1] / 6) * 6, +m[2], +m[3]]
  }
  return out
}
const turning = (type: string) => type === 'servo' || type === 'motor'
/** The line round a part, in its own drawing units */
function edge(p: Project, part: Part, pose: Pose = turning(part.type) ? poseOf(part.id) : {}): Edge | null {
  const def = defOf(PARTS, part), span = placeOf(p, PARTS, part).span, [w, h] = def?.size ?? UNKNOWN
  return edgeOf(markup(part.type, JSON.stringify(looks(part)), span), span === undefined ? { x0: 0, y0: 0, x1: w * 10, y1: h * 10 } : { x0: -5, y0: -h * 5, x1: span * 10 + 5, y1: h * 5 }, pose)
}
/** The box round what is really drawn of a part, on the table */
export function drawnBox(p: Project, part: Part): Box | null {
  const e = edge(p, part), pl = placeOf(p, PARTS, part), d = defOf(PARTS, part), a = !d || d.mount === 'stretch' ? [0, 0] : d.anchor
  return e && around(e.pts.map(q => { const t = turn([q[0] / 10 - a[0], q[1] / 10 - a[1]], pl.deg); return [t[0] + pl.x, t[1] + pl.y] }))
}
const Line = ({ d, cls, move }: { d: string; cls: string; move?: string }) => <g class={`ed-edge ${cls}`} transform={move}><path class="back" d={d} /><path class="line" d={d} /></g>
function PartLine({ part, cls }: { part: Part; cls: string }) {
  const p = shown.value, moves = turning(part.type), [pose, setPose] = useState('')
  // The drawing changes without rendering, so the line looks again after it: only when the arm or fan has reached the next step
  useEffect(() => moves ? effect(() => { frame.value; run.value; queueMicrotask(() => setPose(JSON.stringify(poseOf(part.id)))) }) : undefined, [part.id, moves])
  const e = edge(p, part, pose ? JSON.parse(pose) : undefined)
  return e && <Line d={e.d} cls={cls} move={spin(part, placeOf(p, PARTS, part))} />
}
function Outline({ id, cls }: { id: string; cls: string }) {
  const part = shown.value.parts.find(x => x.id === id); if (part) return <PartLine part={part} cls={cls} />
  const r = routes.value.get(id); return r ? <path class={`${cls} strand`} d={r.d} /> : null
}
/** The line round a whole wire with its two plugs */
function WireLine({ id, cls }: { id: string; cls: string }) {
  const r = routes.value.get(id); if (!r) return null
  const b = around(r.pts)!, e = edgeOf(`<path d="${r.d}" fill="none" stroke="#000" stroke-width="6.6"/>` + [r.pts[0], r.pts.at(-1)!].map(q => `<circle cx="${X(q[0])}" cy="${X(q[1])}" r="4.4"/>`).join(''), { x0: X(b.x0), y0: X(b.y0), x1: X(b.x1), y1: X(b.y1) })
  return e && <Line d={e.d} cls={cls} />
}

/** Radius of the mark on a pin or hole, in pixels: just round it, but never too small to see */
export const markSize = (k: number) => Math.max(7, k * 0.46)
/** Pins and holes: a ring on each. Neighbours in one line get one tight box together. */
function PinMarks({ refs, cls }: { refs: Ref[]; cls: string }) {
  const p = shown.value, k = cam.value.k, r = markSize(k) / k * 10, at = refs.map(x => pointOf(p, PARTS, x)).filter(q => !!q), b = around(at); if (!b) return null
  const row = at.length > 1 && (b.x1 - b.x0 < 0.1 || b.y1 - b.y0 < 0.1) && b.x1 - b.x0 + b.y1 - b.y0 < at.length - 0.9
  const all = row ? [b] : at.map(q => ({ x0: q[0], y0: q[1], x1: q[0], y1: q[1] }))
  return <g class={`ed-edge ${cls}`}>{['back', 'line'].map(c => all.map((q, i) => <rect key={c + i} class={c} x={X(q.x0) - r} y={X(q.y0) - r} width={X(q.x1 - q.x0) + 2 * r} height={X(q.y1 - q.y0) + 2 * r} rx={r} />))}</g>
}
/** What the guide points at */
export const Lit = () => <>{lit.value.map((group: Spot[], i) => {
  const refs = group.flatMap(s => 'ref' in s ? [s.ref] : [])
  return <g key={i} class="ed-lit">{refs.length > 0 && <PinMarks refs={refs} cls="lit" />}{group.map(s => 'part' in s ? <Outline key={s.part} id={s.part} cls="lit" /> : 'wire' in s ? <WireLine key={s.wire} id={s.wire} cls="lit" /> : null)}</g>
})}</>
export function Chosen() {
  const ids = selected.value, h = hand.value, p = shown.value, only = ids.length === 1 && !h ? p.wires.find(w => w.id === ids[0]) : undefined, r = only && routes.value.get(only.id)
  return <>{h?.kind !== 'carry' && ids.filter(id => p.parts.some(x => x.id === id)).map(id => <Outline key={id} id={id} cls="ed-chosen" />)}
    {r && <g class="ed-handles"><circle cx={X(r.pts[0][0])} cy={X(r.pts[0][1])} r="5.5" /><circle cx={X(r.pts.at(-1)![0])} cy={X(r.pts.at(-1)![1])} r="5.5" />{only!.bends.map((b, i) => <circle key={i} class="bend" cx={X(b[0])} cy={X(b[1])} r="3.6" />)}</g>}</>
}
/** Chosen wires get a halo underneath */
export const ChosenWires = () => <>{selected.value.filter(id => routes.value.has(id)).map(id => <Outline key={id} id={id} cls="ed-chosen" />)}</>
export function Focused({ id }: { id: string | null }) { return id ? <Outline id={id} cls="ed-focus" /> : null }

/** While something is moved: the holes it will use, the connections that will be lost, and whether it fits */
export function Landing() {
  const h = hand.value, o = outcome.value; if (!h || !o || h.kind !== 'carry' && h.kind !== 'lead' || h.kind === 'carry' && h.outside) return null
  const at = (rs: Ref[]) => rs.map(r => pointOf(o.project, PARTS, r)), ids = h.kind === 'carry' ? h.ids : [h.id]
  const groups = new Set(o.lands.flatMap(r => groupOf(o.project, PARTS, r)))
  return <g>{o.blocked ? ids.map(id => <Outline key={id} id={id} cls="ed-blocked" />) : null}
    <Rings cls="ed-near" r={4} at={at([...groups])} /><Rings cls={o.blocked ? 'ed-no' : 'ed-land'} r={5.2} at={at(o.lands)} /><Rings cls="ed-break" r={6} at={at(o.breaks)} />
    {h.kind === 'lead' && o.blocked && <Rings cls="ed-no" r={5.2} at={[h.to]} />}</g>
}
/** The wire being drawn */
export function InHand() {
  const h = hand.value, p = project.value
  if (h?.kind === 'box') return <rect class="ed-box" x={X(Math.min(h.a[0], h.b[0]))} y={X(Math.min(h.a[1], h.b[1]))} width={X(Math.abs(h.a[0] - h.b[0]))} height={X(Math.abs(h.a[1] - h.b[1]))} />
  if (h?.kind === 'bend') { const w = p.wires.find(x => x.id === h.id); return w ? <g class="ed-wires"><Strand d={rounded(simple(h.pts))} color={w.color} ends={[h.pts[0], h.pts.at(-1)!]} /></g> : null }
  if (h?.kind !== 'wire') return null
  const from = pointOf(p, PARTS, h.from), to = h.over ? pointOf(p, PARTS, h.over) ?? h.to : h.to; if (!from) return null
  const moving = h.move && p.wires.find(w => w.id === h.move!.id), pts: Pt[] = [from, ...(h.move?.end === 'from' ? [...h.bends].reverse() : h.bends), to]
  return <g class="ed-wires ed-new"><Strand d={rounded(pts)} color={moving ? moving.color : autoColor(p, PARTS, h.from, h.over ?? h.from, nets.value)} ends={[from, to]} />{h.over && <circle class="ed-target" cx={X(to[0])} cy={X(to[1])} r="6.5" />}</g>
}

const LEAN = { red: 24, black: -24, a: 24, b: -24, ground: 150 }
/** Tips of the meter, the oscilloscope and the logic analyser, on the pins they touch */
export function Probes() {
  const p = shown.value
  return <g class="ed-probes">{probes.value.map(t => {
    const at = pointOf(p, PARTS, t.ref), lean = (LEAN[t.want as keyof typeof LEAN] ?? (+t.label % 2 ? 24 : -24)) + wayOut(p, PARTS, t.ref); if (!at) return null
    const dark = t.want === 'black' || t.want === 'ground' || t.want === 'red'
    return <g key={t.want} transform={`translate(${X(at[0])} ${X(at[1])}) rotate(${lean})`}><path d="M0 0L-1.2 -9H1.2z" fill="var(--metal)" /><path d="M-1.8 -9H1.8L5 -15V-31a5 5 0 0 0 -10 0V-15z" fill={t.color} /><text transform={`translate(0 -23) rotate(${-lean})`} y="3.2" font-size={t.label.length > 1 ? 5 : 9} fill={dark ? 'var(--panel)' : 'var(--ink)'}>{t.label}</text></g>
  })}</g>
}
