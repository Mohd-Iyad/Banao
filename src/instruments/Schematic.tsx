// The circuit drawing: made from the wiring by itself, to look at and not to change.
import { computed } from '@preact/signals'
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import { nets, project, selected } from '../app/store'
import { PARTS } from '../parts'
import { type Drawing, drawSchematic, type Flag } from './schematic/layout'
import './schematic.css'

/** Only what the drawing depends on, so moving a part on the table does not draw it again */
let last: { key: string; d: Drawing } | null = null
export const drawing = computed(() => {
  const p = project.value, key = JSON.stringify([p.parts.map(x => [x.id, x.type, x.props]), nets.value.groups])
  if (last?.key !== key) last = { key, d: drawSchematic(p, PARTS) }
  return last.d
})

const TURN = { b: 0, l: 90, t: 180, r: 270 }
function Mark({ f }: { f: Flag }) {
  const [x0, y0, x1, y1] = f.box, flat = f.side === 'l' || f.side === 'r', t = `translate(${f.x} ${f.y}) rotate(${TURN[f.side]})${flat ? ' scale(.7 1)' : ''}`
  if (f.kind === 'open') return <g><title>Not connected to anything</title><circle cx={flat ? (x0 + x1) / 2 : f.x} cy={flat ? f.y : (y0 + y1) / 2} r="3.5" class="loose" /></g>
  if (f.kind === 'label') return <g class="tag"><title>Every "{f.text}" is joined</title><rect x={x0} y={y0} width={x1 - x0} height={y1 - y0} rx="4" /><text x={(x0 + x1) / 2} y={(y0 + y1) / 2 + 4.5} text-anchor="middle">{f.text}</text></g>
  const words = f.text && <text class="net" x={flat ? f.side === 'l' ? x0 + 1 : x1 - 1 : f.x} y={flat ? f.y + 4.5 : f.side === 't' ? f.y - (f.kind === 'ground' ? 16 : 7) : f.y + (f.kind === 'ground' ? 26 : 17)} text-anchor={flat ? f.side === 'l' ? 'start' : 'end' : 'middle'}>{f.text}</text>
  return <g><title>{f.kind === 'ground' ? `Ground${f.text ? ` (${f.text})` : ''}: all of these are joined` : `${f.text}: all of these are joined`}</title><path transform={t} d={f.kind === 'ground' ? 'M-10 0H10M-6.5 4.5H6.5M-3 9H3' : 'M-9 0H9'} />{words}</g>
}

const PAD = 14
export function Schematic() {
  const d = drawing.value, box = useRef<HTMLDivElement>(null), [cam, setCam] = useState({ x: 0, y: 0, k: 1 }), size = useRef({ w: 0, h: 0 }), touched = useRef(false), w = d.box[2] - d.box[0], h = d.box[3] - d.box[1]
  const middle = (k: number) => ({ k, x: size.current.w / 2 - (d.box[0] + w / 2) * k, y: size.current.h / 2 - (d.box[1] + h / 2) * k })
  const fitK = () => Math.min((size.current.w - PAD * 2) / Math.max(1, w), (size.current.h - PAD * 2) / Math.max(1, h), 1.3)
  /** All of it, if that is still big enough to read. Otherwise it starts at the board. */
  const start = () => { const k = Math.max(.65, fitK()), c = middle(k), s = d.symbols[0]; if (s && w * k > size.current.w) c.x = Math.min(PAD - d.box[0] * k, Math.max(size.current.w - PAD - d.box[2] * k, size.current.w / 2 - (s.x + (s.body[0] + s.body[2]) / 2) * k)); if (h * k > size.current.h) c.y = PAD - d.box[1] * k; setCam(c) }
  const zoom = (by: number, x = size.current.w / 2, y = size.current.h / 2) => { touched.current = true; setCam(c => { const k = Math.min(3, Math.max(0.25, c.k * by)), r = k / c.k; return { k, x: x - (x - c.x) * r, y: y - (y - c.y) * r } }) }
  useLayoutEffect(() => {
    const watch = new ResizeObserver(() => { size.current = { w: box.current!.clientWidth, h: box.current!.clientHeight }; if (!touched.current) start() }); watch.observe(box.current!)
    const wheel = (e: WheelEvent) => { e.preventDefault(); const b = box.current!.getBoundingClientRect(); if (e.ctrlKey) zoom(Math.exp(-e.deltaY / 300), e.clientX - b.left, e.clientY - b.top); else { touched.current = true; const [dx, dy] = e.shiftKey ? [e.deltaY, 0] : [e.deltaX, e.deltaY]; setCam(c => ({ ...c, x: c.x - dx, y: c.y - dy })) } }
    box.current!.addEventListener('wheel', wheel, { passive: false }); const el = box.current!
    return () => { watch.disconnect(); el.removeEventListener('wheel', wheel) }
  }, [d])
  // A part chosen on the circuit comes into view here
  const mine = d.symbols.find(s => selected.value.includes(s.id))
  useEffect(() => {
    if (!mine || !size.current.w) return
    setCam(c => { const x0 = (mine.x + mine.body[0]) * c.k + c.x, x1 = (mine.x + mine.body[2]) * c.k + c.x, y0 = (mine.y + mine.body[1]) * c.k + c.y, y1 = (mine.y + mine.body[3]) * c.k + c.y, { w, h } = size.current; if (x1 > 20 && y1 > 20 && x0 < w - 20 && y0 < h - 20) return c; touched.current = true; return { ...c, x: c.x + w / 2 - (x0 + x1) / 2, y: c.y + h / 2 - (y0 + y1) / 2 } })
  }, [mine?.id])
  const hold = useRef<{ x: number; y: number; far: boolean } | null>(null)
  if (!d.symbols.length) return <p class="in-empty">The circuit drawing appears here when there are parts on the table.</p>
  return <div class="sk" ref={box} onPointerDown={e => { if (!(e.target as Element).closest('.sk-zoom')) hold.current = { x: e.clientX, y: e.clientY, far: false } }}
    onPointerMove={e => { const q = hold.current; if (!q || !(e.buttons & 1)) { hold.current = null; return } const dx = e.clientX - q.x, dy = e.clientY - q.y; if (!q.far && Math.hypot(dx, dy) < 4) return; if (!q.far) box.current!.setPointerCapture(e.pointerId); hold.current = { x: e.clientX, y: e.clientY, far: true }; touched.current = true; setCam(c => ({ ...c, x: c.x + dx, y: c.y + dy })) }}
    onClick={e => { const far = hold.current?.far; hold.current = null; if (far || (e.target as Element).closest('.sk-zoom')) return; const id = (e.target as Element).closest<SVGGElement>('[data-part]')?.dataset.part; selected.value = id ? [id] : [] }}>
    <svg width="100%" height="100%" role="group" aria-label="Circuit drawing"><g transform={`translate(${cam.x} ${cam.y}) scale(${cam.k})`}>
      <path class="wires" d={d.wires.map(([a, b, c, e]) => `M${a} ${b}L${c} ${e}`).join('')} />
      {d.dots.map(([x, y]) => <circle key={`${x} ${y}`} cx={x} cy={y} r="3.6" class="dot" />)}
      {d.flags.map((f, i) => <Mark key={i} f={f} />)}
      {d.symbols.map(s => { const on = selected.value.includes(s.id), [x0, y0, x1, y1] = s.body; return <g key={s.id} data-part={s.id} class={`sym${on ? ' on' : ''}`} transform={`translate(${s.x} ${s.y})`} tabIndex={0} role="button" aria-pressed={on} aria-label={`${s.name}, show it on the circuit`} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); selected.value = on ? [] : [s.id] } }}>
        <rect class="back" x={x0 - 5} y={y0 - 3} width={x1 - x0 + 10} height={y1 - y0 + 6} rx="6" /><g transform={s.turn || undefined} dangerouslySetInnerHTML={{ __html: s.art }} />
        {s.texts.map((t, i) => <text key={i} class={t.kind} x={t.x} y={t.y} text-anchor={t.anchor}>{t.s}</text>)}</g> })}
    </g></svg>
    <div class="sk-zoom"><button type="button" class="btn icon" aria-label="Zoom out" onClick={() => zoom(1 / 1.25)}>-</button><button type="button" class="btn icon" aria-label="Zoom in" onClick={() => zoom(1.25)}>+</button><button type="button" class="btn" title="Show the whole drawing" onClick={() => { touched.current = false; setCam(middle(fitK())) }}>Fit</button></div>
  </div>
}
