// Draws the thing that sensors can see, the areas they look at, and the part whose card is pointed at in the side panel
import type { JSX } from 'preact'
import { useRef } from 'preact/hooks'
import { project } from '../app/store'
import { atCard } from '../instruments/panel'
import { partOf, type Pt } from '../model/types'
import { PARTS } from '../parts'
import { R, reads, sensorsIn, zoneOf } from './seen'
import { boxOf } from './shape'
import { toWorld } from './state'
import { Stick } from './Stick'
import { held, type Kind, KINDS, moveThing, says, thing } from './thing'
import './thing.css'

const INK = { stroke: 'var(--ink)', 'stroke-width': 1.5, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' } as const
/** Each fits in a circle of 20 units round the middle */
const PICTURES: Record<Kind, JSX.Element> = {
  ball: <><circle r="18.5" fill="#E4572E" {...INK} /><path d="M-17.2 -6.8Q0 2 17.2 -6.8L18.4 2Q0 11 -18.4 2z" fill="#FFFAF0" {...INK} /><path d="M-11 -11a15 15 0 0 1 8 -4" fill="none" stroke="#FFFAF0" stroke-width="2.6" stroke-linecap="round" /></>,
  cup: <><path d="M9 -7h4a6.5 6.5 0 0 1 0 14h-5" fill="none" stroke="var(--ink)" stroke-width="6.5" /><path d="M9 -7h4a6.5 6.5 0 0 1 0 14h-5" fill="none" stroke="#2E9C8F" stroke-width="3.5" /><path d="M-16 -13h26l-2.4 26a4 4 0 0 1 -4 3.6h-13.2a4 4 0 0 1 -4 -3.6z" fill="#2E9C8F" {...INK} /><path d="M-14.8 -2h23.6l-.8 8h-22z" fill="#FBDC79" /><ellipse cx="-3" cy="-13" rx="13" ry="3.8" fill="#7A4A2B" {...INK} /></>,
  car: <><path d="M-19 9v-8q0 -3 4 -3.6l3.4 -8.6q1 -2.8 4 -2.8h11q3 0 4.6 2.6l5 8.4q6 .8 6 5v7z" fill="#F2B632" {...INK} /><path d="M-8.6 -3l2.6 -7h5.6v7zM3 -10h4.6l4 7h-8.6z" fill="#DDE5F7" {...INK} /><circle cx="-10" cy="9.5" r="5.2" fill="#2B3040" {...INK} /><circle cx="10" cy="9.5" r="5.2" fill="#2B3040" {...INK} /><circle cx="-10" cy="9.5" r="1.9" fill="#D8D2C4" /><circle cx="10" cy="9.5" r="1.9" fill="#D8D2C4" /></>,
  cat: <><path d="M-15 -2l-1 -15 9.5 5.6a18 18 0 0 1 13 0l9.5 -5.6 -1 15q2 4 0 8.4q-4 9.6 -15 9.6t-15 -9.6q-2 -4.4 0 -8.4z" fill="#F0A35E" {...INK} /><path d="M-3.6 -12.6l1 5M0 -13v5.6M3.6 -12.6l-1 5" {...INK} fill="none" stroke="#B8642A" stroke-width="2" /><circle cx="-6.6" cy="-.6" r="2" fill="var(--ink)" /><circle cx="6.6" cy="-.6" r="2" fill="var(--ink)" /><path d="M-1.8 4.4h3.6l-1.8 2zM0 6.4q-1.6 3 -4 1.8M0 6.4q1.6 3 4 1.8M-10 4.6l-7.6 -1.2M-10 7l-7 1.6M10 4.6l7.6 -1.2M10 7l7 1.6" fill="var(--ink)" fill-opacity=".9" stroke="var(--ink)" stroke-width="1.2" stroke-linecap="round" /></>,
}
const X = (n: number) => Math.round(n * 100) / 10

function CardMark() {
  const p = project.value, part = atCard.value ? partOf(p, atCard.value) : undefined; if (!part) return null
  const b = boxOf(p, PARTS, part); return <rect class="ed-at-card" x={X(b.x0) - 5} y={X(b.y0) - 5} width={X(b.x1 - b.x0) + 10} height={X(b.y1 - b.y0) + 10} rx="7" />
}
const STEP: Record<string, Pt> = { ArrowLeft: [-.5, 0], ArrowRight: [.5, 0], ArrowUp: [0, -.5], ArrowDown: [0, .5] }
/** Goes on top of the drawing. `ed-ui` keeps the circuit's own mouse and keys away from it. */
export function OnTable() {
  const t = thing.value, p = project.value, grab = useRef<Pt | null>(null)
  if (!t) return <CardMark />
  const where = (e: PointerEvent): Pt => { const r = (e.currentTarget as SVGElement).ownerSVGElement!.getBoundingClientRect(); return toWorld(e.clientX - r.left, e.clientY - r.top) }
  const down = (e: PointerEvent) => { if (e.button) return; const w = where(e); grab.current = [t.at[0] - w[0], t.at[1] - w[1]]; (e.currentTarget as Element).setPointerCapture(e.pointerId); held.value = true }
  const up = () => { if (grab.current) { grab.current = null; held.value = false } }
  const move = (e: PointerEvent) => { const g = grab.current; if (!g) return; if (!(e.buttons & 1)) return up(); const w = where(e); moveThing([w[0] + g[0], w[1] + g[1]]) }
  const key = (e: KeyboardEvent) => { const by = STEP[e.key]; if (!by || e.ctrlKey || e.metaKey || e.altKey) return; e.preventDefault(); e.stopPropagation(); held.value = true; const at = thing.peek()!.at, n = e.shiftKey ? 4 : 1; moveThing([at[0] + by[0] * n, at[1] + by[1] * n]) }
  return <><CardMark />
    {held.value && <g class="ed-zones" aria-hidden="true">{sensorsIn(p).map(x => <polygon key={x.id} class={reads(p, PARTS, x, t.at) ? 'on' : ''} points={zoneOf(p, PARTS, x).map(q => q.map(X).join()).join(' ')} />)}</g>}
    <g class={`ed-ui ed-thing${held.value ? ' held' : ''}`} transform={`translate(${X(t.at[0])} ${X(t.at[1])})`} tabindex={0} role="button" aria-roledescription="thing to move" aria-label={`${KINDS[t.kind]}. Arrow keys move it in front of a sensor.`}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onLostPointerCapture={up} onKeyDown={key} onFocusOut={() => { if (!grab.current) held.value = false }}>
      <circle class="ring" r={R * 10 + 3} />{PICTURES[t.kind]}</g></>
}
/** Its words are a page element, so they stay readable at every zoom */
export function Words() {
  const t = thing.value, text = says.value; if (!t || !text) return null
  return <Stick cls="ed-tag ed-says" side="below" gap={6} avoid={() => { const p = project.peek(); return p.parts.map(x => boxOf(p, PARTS, x)) }} box={() => ({ x0: t.at[0] - R, y0: t.at[1] - R, x1: t.at[0] + R, y1: t.at[1] + R })}>{text}</Stick>
}
