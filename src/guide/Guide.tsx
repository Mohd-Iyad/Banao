// The Guide Wire: runs from the current step to the exact thing it means, with a line round it and a short label. Never blocks a click.
// Things in the circuit get a line round their own shape, which the circuit draws (Lit in editor/Table). Buttons and code lines get a box here.
import { useEffect, useRef, useState } from 'preact/hooks'
import { canvasBridge, codeBridge, lit, moved, type Spot } from '../app/bridge'
import { instrumentsOpen, project, run, screen, view } from '../app/store'
import { hand } from '../editor/state'
import { aim } from '../lessons/controller'
import type { Aim } from '../lessons/engine'
import { at, pointed } from '../lessons/state'
import type { Point, Target } from '../lessons/types'
import { splitRef } from '../model/types'
import { PARTS } from '../parts'
import { type Box, dottedRoute, keepWhole, panelRoute, type Placed, placeLabel, type Side, wrap } from './place'

/** `spots`: in the circuit, which draws the mark itself */
interface Ring { box: Box; spots?: Spot[]; tight?: boolean; /** How round the corners of the thing are */ round?: number }
interface Label extends Placed { w: number; h: number; lines: string[] }
interface Drawing { rings: Ring[]; labels: Label[]; solid?: string; dotted?: string }

const FONT = '600 15px "Atkinson Hyperlegible Next", "Segoe UI", sans-serif', MAX = 236, LINE = 19
let pen: CanvasRenderingContext2D | null = null
const width = (s: string) => { pen ??= document.createElement('canvas').getContext('2d')!; pen.font = FONT; return pen.measureText(s).width }

const boxOf = (e: Element | null | undefined): Box | null => { const r = e?.getBoundingClientRect(); return r && r.width ? { x: r.left, y: r.top, w: r.width, h: r.height } : null }
const el = (sel: string) => [...document.querySelectorAll(sel)].map(boxOf).find(Boolean) ?? null
const seen = (sel: string): Ring | null => { for (const e of document.querySelectorAll(sel)) { const box = boxOf(e); if (box) return { box, round: parseFloat(getComputedStyle(e).borderTopLeftRadius) || 0 } } return null }
const onCanvas = (t: Target): t is Exclude<Target, { el: string } | { line: string }> => !('el' in t) && !('line' in t)
const spots = (t: Target): Spot[] => 'refs' in t ? t.refs.map(ref => ({ ref })) : onCanvas(t) ? [t as Spot] : []
const grow = (b: Box, by: number): Box => ({ x: b.x - by, y: b.y - by, w: b.w + 2 * by, h: b.h + 2 * by })

const within = (b: Box, o: Box): Box => { const x = Math.max(b.x, o.x), y = Math.max(b.y, o.y); return { x, y, w: Math.min(b.x + b.w, o.x + o.w) - x, h: Math.min(b.y + b.h, o.y + o.h) - y } }

/** A pin in the upper half of its part: a label above it hides no pin names */
const atTop = (t: Target) => {
  if (!('ref' in t)) return false
  const [id, pin] = splitRef(t.ref), def = PARTS[project.value.parts.find(p => p.id === id)?.type ?? ''], y = def?.pins.find(p => p.id === pin)?.at[1]; return y !== undefined && y < def!.size[1] / 2
}

/** Small parts, like an LED: a label must not lie on the part that the words are about */
const small = () => project.value.parts.length > 12 ? [] : project.value.parts.filter(p => PARTS[p.type]?.mount !== 'base').map(p => canvasBridge.value?.find({ part: p.id })?.box).filter(b => !!b)

interface Found { ring: Ring; sides: Side[]; say: string; /** better not covered by the label */ keep?: Box[] }
function find(p: Point): Found | null {
  const t = p.at
  if ('el' in t) { const ring = seen(`[data-guide="${t.el}"]`); return ring && { ring, say: p.say, sides: t.el === 'run' ? ['left', 'below'] : t.el === 'serial' || t.el === 'volts' || t.el === 'code' ? ['left', 'above'] : ['above', 'below'] } }
  if ('line' in t) { const r = codeBridge.value?.find(t.line, t.to), all = el('.codebox'); return r && all && r.height > 6 ? { ring: { box: { x: all.x + 4, y: r.top + 1, w: all.w - 12, h: r.height - 2 }, tight: true }, say: p.say, sides: ['left', 'below', 'above'] } : null }
  if (view.value === '3d') { const ring = seen('[data-guide="view"]'); return ring && { ring, say: 'Click Wiring to go back', sides: ['below'] } }
  const stage = el('.stage'), c = spots(t).map(s => canvasBridge.value?.find(s)).filter(x => !!x); if (!c.length || !stage) return null
  const x = Math.min(...c.map(s => s.box.x)), y = Math.min(...c.map(s => s.box.y)), w = Math.max(...c.map(s => s.box.x + s.box.w)) - x, h = Math.max(...c.map(s => s.box.y + s.box.h)) - y
  if (x + w / 2 < stage.x || y + h / 2 < stage.y || x + w / 2 > stage.x + stage.w || y + h / 2 > stage.y + stage.h) return null
  return { ring: { box: within(grow({ x, y, w, h }, 3), stage), spots: spots(t) }, keep: [...c.flatMap(s => s.way ?? []), ...'ref' in t ? small() : []], say: p.say, sides: 'wire' in t && h > w ? ['right', 'left', 'below', 'above'] : atTop(t) ? ['above', 'below', 'right', 'left'] : ['below', 'above', 'right', 'left'] }
}

function draw(a: Aim): Drawing | null {
  const screenBox: Box = { x: 0, y: 0, w: innerWidth, h: innerHeight }, lesson = screen.value === 'lesson', panel = lesson ? boxOf(document.querySelector('.left')) : null
  const buttons = [...document.querySelectorAll('.left button, .runbar button, .ed-zoom button, .ed-bar, .ed-panel, .ed-sym, .ed-hint, .ed-tag')].map(boxOf).filter(b => !!b)
  // While a wire is being drawn from one end, only the other end is left to click
  const h = hand.value, begun = h?.kind === 'wire' && !h.move ? a.points.findIndex(p => 'ref' in p.at && p.at.ref === h.from) : -1, two = a.points.length > 1
  const main = a.points.map((p, i) => i === begun && two ? null : find(two ? { ...p, say: `${i + 1}. ${p.say}` } : p)).filter(f => !!f), marks = a.marks.map(find).filter(f => !!f), rings = [...main, ...marks].map(f => f.ring), labels: Label[] = []
  const add = (f: Found, text: string) => {
    const lines = wrap(text, MAX, width), size = { w: Math.ceil(Math.max(...lines.map(width))) + 28, h: lines.length * LINE + 19 }
    const l: Label = { ...placeLabel(f.ring.box, size, screenBox, [...buttons, ...f.keep ?? [], ...[...labels, ...rings.filter(r => r !== f.ring).map(r => r.box)].flatMap(b => [b, b, b, b, b, b])], f.sides), ...size, lines }; labels.push(l); return l
  }
  const named = main.map(f => add(f, f.say)); marks.forEach(f => add(f, f.say))
  const also = a.also && find({ at: a.also, say: '' }); if (also) rings.push(also.ring)
  if (a.ring) { const r = seen(a.ring === 'next' ? '.left [data-next]' : '.left [data-choices]'); if (r) rings.push(r) }
  for (const r of rings) if (!r.spots) r.box = keepWhole(r.box, screenBox)
  const out: Drawing = { rings, labels }, first = main[0]
  if (first) {
    const plug = el('.steps .now .plug'), step = el('.steps .now'), stage = el('.stage'), lane = (stage?.y ?? 48) + 56
    const route = panel && plug && step ? panelRoute(plug, step, panel) : null, problems = pointed.value ? el('[data-guide="problems"]') : null
    const from = route?.out ?? (panel && plug ? { x: panel.x + panel.w - 1, y: Math.max(panel.y + 66, Math.min(panel.y + panel.h - 20, plug.y + 12)) } : problems && { x: problems.x + problems.w, y: problems.y + 4 })
    if (from && first.ring.box.x > from.x) { out.solid = route?.d; out.dotted = dottedRoute(from, first.ring.box, named[0], lane) }
  }
  return rings.length ? out : null
}

export function Guide() {
  const [pic, setPic] = useState<Drawing | null>(null), a: Aim = pointed.value ? { points: [pointed.value], marks: [] } : screen.value === 'lesson' ? aim.value : { points: [], marks: [] }
  const now = useRef(a); now.current = a
  const key = JSON.stringify(a), frame = useRef(0)
  const show = (d: Drawing | null) => { setPic(d); const on = d?.rings.flatMap(r => r.spots ? [r.spots] : []) ?? []; if (JSON.stringify(on) !== JSON.stringify(lit.peek())) lit.value = on }
  const again = () => { cancelAnimationFrame(frame.current); frame.current = requestAnimationFrame(() => show(draw(now.current))) }

  useEffect(() => { // bring the new target into sight, then draw while things settle
    const all = [...now.current.points, ...now.current.marks].map(p => p.at), wires = all.flatMap(spots), line = all.find(t => 'line' in t)
    if (wires.length && view.value === '2d') canvasBridge.value?.reveal(wires, !now.current.points.length)
    if (line && 'line' in line) codeBridge.value?.reveal(line.line, line.to)
    if (all.some(t => 'el' in t && t.el === 'volts')) document.querySelector('[data-guide="volts"]')?.scrollIntoView({ block: 'nearest' })
    again(); const late = [60, 200, 450, 900].map(ms => setTimeout(again, ms)); return () => late.forEach(clearTimeout)
  }, [key, view.value, canvasBridge.value, codeBridge.value])
  useEffect(again, [moved.value, hand.value?.kind, project.value, run.value, at.value, instrumentsOpen.value, screen.value])
  useEffect(() => {
    const app = document.querySelector('.app'), o = new ResizeObserver(again); app?.querySelectorAll('.left, .stage, .code, .steps').forEach(e => o.observe(e))
    const clear = () => { if (pointed.peek()) pointed.value = null }
    addEventListener('resize', again); document.addEventListener('scroll', again, true); document.addEventListener('pointerdown', clear, true); void document.fonts.ready.then(again)
    return () => { o.disconnect(); cancelAnimationFrame(frame.current); removeEventListener('resize', again); document.removeEventListener('scroll', again, true); document.removeEventListener('pointerdown', clear, true) }
  }, [screen.value])

  useEffect(() => () => { lit.value = [] }, [])

  if (!pic) return null
  /** `by`: how far inside the edge the middle of the line runs */
  const shape = ({ box, round = 0 }: Ring, cls: string, by: number) => { const { x, y, w, h } = grow(box, -by); return w > 0 && h > 0 && <rect class={cls} x={x} y={y} width={w} height={h} rx={Math.max(2, (round || 6) - by)} /> }
  return <div class="guide" aria-hidden="true">
    <svg>
      {pic.dotted && <><path class="dots-back" d={pic.dotted} /><path class="dots" d={pic.dotted} /></>}
      {pic.solid && <><path class="cable-edge" d={pic.solid} /><path class="cable" d={pic.solid} /></>}
      {pic.rings.filter(r => !r.spots).map((r, i) => <g key={i} class="mark">{!r.tight && shape(r, 'ring-back', 4)}{shape(r, 'ring', 1.5)}</g>)}
    </svg>
    {pic.labels.map((l, i) => <div key={i} class={`point to-${l.side}`} style={{ left: `${l.x}px`, top: `${l.y}px`, width: `${l.w}px`, height: `${l.h}px`, '--at': `${l.arrow}px` }}>{l.lines.map((t, j) => <div key={j}>{t}</div>)}</div>)}
  </div>
}
