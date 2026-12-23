import { useSignal } from '@preact/signals'
import { useLayoutEffect, useRef } from 'preact/hooks'
import { MOST_SERIES, steadyAxis, toSeries, type Axis, type Series } from './serial'
import { useSerial } from './useSerial'

/** Colour and line style of each series. The styles differ too, so colour is never the only signal. */
const COLOURS = ['--action', '--w-green', '--w-orange', '--w-violet'], DASHES = [[], [9, 4], [2, 4], [12, 4, 2, 4]]
const nice = (v: number) => String(Number(v.toFixed(2)))
const GAP = 8

export function SerialGraph() {
  const canvas = useRef<HTMLCanvasElement>(null), box = useRef<HTMLDivElement>(null)
  const legend = useSignal<{ name: string; slot: number; value: number }[]>([]), names = useSignal(0), empty = useSignal(true), about = useSignal(''), held = useSignal<{ x: number; rows: { name: string; slot: number; value: number }[] } | null>(null)
  const s = useRef({ text: '', slots: new Map<string, number>(), inks: new Map<string, string>(), axis: null as Axis | null, at: null as number | null, told: -Infinity, plot: { left: 0, right: 0, count: 0, series: [] as Series[] } })
  const slotOf = (name: string) => { const { slots } = s.current; if (!slots.has(name)) slots.set(name, slots.size); return slots.get(name)! }

  const draw = (text = s.current.text) => {
    const c = canvas.current, me = s.current; if (!c) return
    if (!text) { me.slots.clear(); me.axis = null; me.at = null }
    me.text = text
    const found = toSeries(text), series = found.series.filter(x => slotOf(x.name) < MOST_SERIES), w = c.clientWidth, h = c.clientHeight, dpr = window.devicePixelRatio || 1
    empty.value = !series.length
    if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr) }
    const g = c.getContext('2d')!, { inks } = me, ink = (name: string) => { if (!inks.has(name)) inks.set(name, getComputedStyle(c).getPropertyValue(name)); return inks.get(name)! }
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h); if (!series.length || w < 40 || h < 24) return

    let lo = Infinity, hi = -Infinity
    for (const x of series) for (const [, v] of x.points) { if (v < lo) lo = v; if (v > hi) hi = v }
    const axis = me.axis = steadyAxis(me.axis, lo, hi), foot = h > 110 ? 20 : 0, top = GAP, bottom = h - GAP - foot
    const y = (v: number) => bottom - (v - axis.lo) / (axis.hi - axis.lo) * (bottom - top)
    g.font = `13px ${ink('font-family')}`; g.fillStyle = ink('--ink2'); g.textBaseline = 'middle'; g.textAlign = 'right'
    const every = Math.ceil(17 / Math.max(1, (bottom - top) / Math.max(1, axis.ticks.length - 1))), ticks = axis.ticks.filter((_, i) => i % every === 0)
    const left = Math.max(...ticks.map(v => g.measureText(nice(v)).width)) + 14, right = w - 10, last = Math.max(found.count - 1, 1), x = (i: number) => left + i / last * (right - left)
    g.strokeStyle = ink('--edge'); g.lineWidth = 1
    for (const v of ticks) { const at = Math.round(y(v)) + 0.5; g.beginPath(); g.moveTo(left, at); g.lineTo(right, at); g.stroke(); g.fillText(nice(v), left - 8, Math.min(h - 7, Math.max(7, y(v)))) }
    if (foot) { g.textAlign = 'left'; g.fillText('older', left, h - 11); g.textAlign = 'right'; g.fillText('newest', right, h - 11) }

    g.lineWidth = 2; g.lineJoin = 'round'
    for (const one of series) {
      const slot = slotOf(one.name); g.strokeStyle = g.fillStyle = ink(COLOURS[slot]); g.setLineDash(DASHES[slot]); g.beginPath()
      one.points.forEach(([i, v], n) => n ? g.lineTo(x(i), y(v)) : g.moveTo(x(i), y(v))); g.stroke()
      if (one.points.length === 1) { g.beginPath(); g.arc(x(one.points[0][0]), y(one.points[0][1]), 4, 0, 7); g.fill() }
    }
    g.setLineDash([]); me.plot = { left, right, count: found.count, series }
    if (me.at !== null) point(g, x, y, top, bottom, ink); else held.value = null

    const t = performance.now()
    if (t - me.told > 150) {
      me.told = t; names.value = found.series.length
      legend.value = series.map(o => ({ name: o.name, slot: slotOf(o.name), value: o.points.at(-1)![1] })).sort((a, b) => a.slot - b.slot)
      about.value = 'Graph of the printed numbers. ' + series.map(o => { const v = o.points.map(p => p[1]); return `${o.name || 'Number'}: newest ${nice(v.at(-1)!)}, lowest ${nice(Math.min(...v))}, highest ${nice(Math.max(...v))}.` }).join(' ')
    }
  }
  const point = (g: CanvasRenderingContext2D, x: (i: number) => number, y: (v: number) => number, top: number, bottom: number, ink: (n: string) => string) => {
    const { plot, at } = s.current, i = Math.max(0, Math.min(plot.count - 1, Math.round((at! - plot.left) / (plot.right - plot.left) * (plot.count - 1))))
    g.strokeStyle = ink('--control'); g.lineWidth = 1; g.beginPath(); g.moveTo(Math.round(x(i)) + 0.5, top); g.lineTo(Math.round(x(i)) + 0.5, bottom); g.stroke()
    const rows = plot.series.flatMap(o => { const near = o.points.reduce((a, p) => Math.abs(p[0] - i) < Math.abs(a[0] - i) ? p : a); if (Math.abs(near[0] - i) > 2) return []
      g.beginPath(); g.arc(x(near[0]), y(near[1]), 5, 0, 7); g.fillStyle = ink('--canvas'); g.fill(); g.beginPath(); g.arc(x(near[0]), y(near[1]), 4, 0, 7); g.fillStyle = ink(COLOURS[slotOf(o.name)]); g.fill()
      return [{ name: o.name, slot: slotOf(o.name), value: near[1] }] })
    held.value = { x: x(i), rows }
  }
  useSerial(draw)
  useLayoutEffect(() => { const seen = new ResizeObserver(() => draw()); seen.observe(canvas.current!); return () => seen.disconnect() }, [])

  const look = (x: number | null) => { s.current.at = x; draw() }
  const keys = (e: KeyboardEvent) => {
    const { plot, at } = s.current, step = (plot.right - plot.left) / Math.max(1, plot.count - 1), move = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0
    if (move) { e.preventDefault(); look(Math.max(plot.left, Math.min(plot.right, (at ?? plot.right) + move))) } else if (e.key === 'Escape' && at !== null) look(null)
  }
  const key = (slot: number) => <svg width="22" height="8" aria-hidden="true"><line x1="0" x2="22" y1="4" y2="4" stroke={`var(${COLOURS[slot]})`} stroke-width="2.5" stroke-dasharray={DASHES[slot].join(' ')} /></svg>
  const list = legend.value, named = list.some(l => l.name)
  return <div class="serial-graph">
    {!empty.value && named && <ul class="serial-legend">{list.map(l => <li key={l.name}>{key(l.slot)}{l.name} <b>{nice(l.value)}</b></li>)}{names.value > MOST_SERIES && <li>First {MOST_SERIES} of {names.value} shown</li>}</ul>}
    <div class="serial-plot" ref={box}>
      <canvas ref={canvas} role="img" aria-label={about.value} tabIndex={empty.value ? -1 : 0} onPointerMove={e => look(e.offsetX)} onPointerLeave={() => look(null)} onBlur={() => look(null)} onKeyDown={keys} />
      {held.value && held.value.rows.length > 0 && <div class="serial-tip" style={held.value.x > (box.current?.clientWidth ?? 0) / 2 ? { right: `${(box.current?.clientWidth ?? 0) - held.value.x + 10}px` } : { left: `${held.value.x + 10}px` }}>{held.value.rows.map(r => <div key={r.name}>{key(r.slot)}<b>{nice(r.value)}</b> {r.name}</div>)}</div>}
      {empty.value && <p class="serial-empty">No numbers yet. The graph draws the numbers your code prints, for example with <code>Serial.println(value)</code></p>}
    </div>
  </div>
}
