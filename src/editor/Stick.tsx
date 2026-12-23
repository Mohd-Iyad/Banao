// Keeps floating boxes beside things on the table while the view moves, inside the canvas and off each other, without rendering again.
import { effect, signal, untracked } from '@preact/signals'
import type { ComponentChildren } from 'preact'
import { useLayoutEffect, useRef } from 'preact/hooks'
import { findRoom, hits, type Spot } from './room'
import type { Box } from './shape'
import { cam, size } from './state'

/** Where the pointer went down last. A box that opens keeps clear of it, so that a second click cannot press a button by accident. */
let pressed: { x: number; y: number; cam: unknown } | null = null
if (typeof document !== 'undefined') document.addEventListener('pointerdown', e => {
  const t = e.target as Element | null, ed = t?.closest?.('.ed'); if (!ed || t!.closest('.ed-float,.ed-zoom,.ed-hint,.ed-ui')) { if (!ed) pressed = null; return }
  const o = ed.getBoundingClientRect(); pressed = { x: e.clientX - o.left, y: e.clientY - o.top, cam: cam.peek() }
}, true)

interface Item { el: HTMLElement; box: () => Box | null; side: 'above' | 'below'; gap: number; rank: number; avoid?: () => Box[] }
const items = new Set<Item>(), changed = signal(0), bump = () => { changed.value = changed.peek() + 1 }
/** Cards that do not follow the circuit, and what a card opens beside itself. They have their place already. */
const fixed = (el: HTMLElement, which: string): Spot[] => {
  const ed = el.closest('.ed'), o = ed?.getBoundingClientRect(); if (!ed || !o) return []
  return [...ed.querySelectorAll(which)].map(e => { const r = e.getBoundingClientRect(); return { x: r.left - o.left, y: r.top - o.top, w: r.width, h: r.height } }).filter(r => r.w > 0)
}

function place(i: Item, taken: Spot[], c: { x: number; y: number; k: number }, s: { w: number; h: number }): Spot | null {
  const b = i.box(); if (!b) return null
  const w = i.el.offsetWidth, h = i.el.offsetHeight
  const near = () => findRoom({ x: b.x0 * c.k + c.x, y: b.y0 * c.k + c.y, w: (b.x1 - b.x0) * c.k, h: (b.y1 - b.y0) * c.k }, w, h, i.side, i.gap, taken, s)
  if (i.rank > 8 && !i.avoid) return near()
  const x = Math.max(8, Math.min(s.w - w - 8, (b.x0 + b.x1) / 2 * c.k + c.x - w / 2))
  if (i.avoid) {
    // The side that hides least of the circuit
    const l = b.x0 * c.k + c.x, r = b.x1 * c.k + c.x, t = b.y0 * c.k + c.y, u = b.y1 * c.k + c.y, mid = (t + u) / 2 - h / 2, parts = i.avoid()
    const spots: Spot[] = [{ x, y: t - i.gap - h, w, h }, { x: r + i.gap, y: mid, w, h }, { x: l - i.gap - w, y: mid, w, h }, { x, y: u + i.gap, w, h }]
    const hidden = (a: Spot) => parts.reduce((sum, p) => { const ow = Math.min(a.x + w, p.x1 * c.k + c.x) - Math.max(a.x, p.x0 * c.k + c.x), oh = Math.min(a.y + h, p.y1 * c.k + c.y) - Math.max(a.y, p.y0 * c.k + c.y); return ow > 0 && oh > 0 ? sum + ow * oh : sum }, 0)
    const best = spots.filter(a => a.x >= 8 && a.y >= 8 && a.x + w <= s.w - 8 && a.y + h <= s.h - 52 && !taken.some(o => hits(a, o))).map((a, n) => ({ a, cost: hidden(a) + n })).sort((p, q) => p.cost - q.cost)[0]
    if (best) return best.a
  }
  const go = (side: 'above' | 'below'): Spot | null => {
    const at: Spot = { x, y: side === 'above' ? b.y0 * c.k + c.y - i.gap - h : b.y1 * c.k + c.y + i.gap, w, h }
    for (let n = 0; n < 8; n++) { const o = taken.find(t => hits(at, t)); if (!o) break; at.y = side === 'above' ? o.y - h - 6 : o.y + o.h + 6 }
    return at.y >= 8 && at.y + h <= s.h - 8 ? at : null
  }
  const other = i.side === 'above' ? 'below' : 'above', found = go(i.side) ?? go(other)
  return found ?? near()
}
effect(() => {
  changed.value; const c = cam.value, s = size.value, all = [...items].sort((a, b) => a.rank - b.rank), taken = all.length ? fixed(all[0].el, '.ed-zoom, .ed-hint, .ed-fromto') : []
  let label = false
  if (pressed && pressed.cam === c) taken.push({ x: pressed.x - 16, y: pressed.y - 16, w: 32, h: 32 })
  for (const i of all) {
    if (i.rank > 8 && !label) { label = true; taken.push(...fixed(i.el, '.ed-pop, .ed-pin ul')) }
    const at = place(i, taken, c, s); i.el.style.visibility = at ? 'visible' : 'hidden'; if (!at) continue
    taken.push(at)
    i.el.style.transform = `translate(${Math.round(at.x)}px,${Math.round(at.y)}px)`
  }
})
/** rank: lower ones choose their place first, and stay where they are. Without one it is a label that comes and goes: it takes the free place nearest to its thing. */
export function Stick({ box, side, gap = 12, rank = 9, avoid, cls, children, ...more }: { avoid?: () => Box[]; box: () => Box | null; side: 'above' | 'below'; gap?: number; rank?: number; cls: string; children: ComponentChildren; [k: string]: unknown }) {
  const el = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => { const i: Item = { el: el.current!, box, side, gap, rank, avoid }; items.add(i); untracked(bump); return () => { items.delete(i) } })
  return <div ref={el} class={`ed-float ${cls}`} {...more}>{children}</div>
}
