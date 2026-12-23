// The wiring area: pointer and keyboard on one side, drawing on the other.
import { effect, untracked } from '@preact/signals'
import type { ComponentChildren } from 'preact'
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import { stepBack, stepForward } from '../app/actions'
import { canvasBridge, say } from '../app/bridge'
import { canRedo, canUndo, project, run, selected } from '../app/store'
import { placeOf, turn } from '../model/geometry'
import { type Pt, type Ref, partOf, splitRef } from '../model/types'
import { probing, stopPicking } from '../instruments/probe'
import { PARTS } from '../parts'
import { atTurn, type ControlDef, turnOf } from '../parts/def'
import { duplicateChosen, rotateChosen } from './actions'
import { Bar, barFocus, Blocked, Empty, Faults, FromTo, Hint, Menu, Panels, Tag, Zoom } from './Beside'
import { type Hit, pick, pickPin } from './hit'
import { startLive } from './live'
import { bend } from './ops'
import { along, simple, toLine } from './route'
import { around, type Box, boxOf, defOf, inside, joinBoxes, middle, onlyButton, pointOf } from './shape'
import { cam, cancel, commit, controlValue, copySelected, deleteSelected, drop, endWire, findPart, fit, hand, hover, mayEdit, menu, outcome, pan, pasteAt, popover, readOnly as onlyLook, resized, reveal, routes, setControl, shown, size, spoken, tell, toWorld, typing, whyNotHere, zoomAt } from './state'
import { Chosen, ChosenWires, drawnBox, Focused, Halo, InHand, Joined, Landing, Lit, Loose, markSize, Parts, Probes, Wires } from './Table'
import { OnTable, Words } from './OnTable'
import { pinName } from './words'
import './editor.css'

/** Movement that still counts as a click, in pixels */
const SLACK = 4
type Grab = { id: string; c: ControlDef; middle: Pt; turn?: [number, number]; stick?: { y: ControlDef; reach: number; deg: number }; last: number; value: number; latch: boolean }
interface Press { x: number; y: number; at: Pt; hit: Hit | null; moved: boolean; shift: boolean; pan: boolean; grab: Grab | null; placed: boolean; /** pin for a meter tip */ touch?: Ref | null }
const sameHit = (a: Hit | null, b: Hit | null) => a === b || !!a && !!b && JSON.stringify(a) === JSON.stringify(b)
const partUnder = (t: EventTarget | null) => (t as Element | null)?.closest?.('[data-part]')?.getAttribute('data-part') ?? null
const inUi = (t: EventTarget | null) => !!(t as Element | null)?.closest?.('.ed-float,.ed-zoom,.ed-hint,.ed-ui')

export default function Canvas({ readOnly = false, explain = true, children }: { readOnly?: boolean; /** false: faults give only the symptom, for Fix and Challenge steps */ explain?: boolean; /** buttons for the empty workspace */ children?: ComponentChildren }) {
  const root = useRef<HTMLDivElement>(null), world = useRef<SVGGElement>(null), marks = useRef<SVGGElement>(null), flow = useRef<SVGGElement>(null), press = useRef<Press | null>(null), space = useRef(false), tabbed = useRef(false), spot = useRef<{ x: number; y: number } | null>(null)
  const [focused, setFocused] = useState<string | null>(null)
  useLayoutEffect(() => { onlyLook.value = readOnly; if (readOnly) cancel() }, [readOnly])

  const local = (e: { clientX: number; clientY: number }) => { const r = root.current!.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top } }
  const page = (at: Pt) => { const r = root.current!.getBoundingClientRect(), c = cam.peek(); return { x: r.left + at[0] * c.k + c.x, y: r.top + at[1] * c.k + c.y } }
  const home = () => root.current?.focus({ preventScroll: true })

  /** The control under a point, if the pointer is on its knob or button */
  const grabAt = (at: Pt, over: string | null, latch: boolean): Grab | null => {
    const p = project.peek(), part = over ? partOf(p, over) : undefined, def = defOf(PARTS, part); if (!part || !def?.grab || def.mount === 'stretch') return null
    const pl = placeOf(p, PARTS, part)
    for (const g of def.grab) {
      const d = turn([g.at[0] - def.anchor[0], g.at[1] - def.anchor[1]], pl.deg), c = def.controls.find(x => x.id === g.control), m: Pt = [pl.x + d[0], pl.y + d[1]]
      if (c && Math.hypot(at[0] - m[0], at[1] - m[1]) <= g.r + 0.15) return { id: part.id, c, middle: m, turn: g.turn, stick: g.stick && { y: def.controls.find(x => x.id === g.stick!.y)!, reach: g.stick.reach, deg: pl.deg }, last: Math.atan2(at[1] - m[1], at[0] - m[0]), value: c.kind === 'slider' ? turnOf(c, Number(controlValue(part.id, c))) : 0, latch }
    }
    // While running the whole button works, so that nobody has to aim
    const c = run.peek() === 'running' ? onlyButton(def) : undefined
    return c ? { id: part.id, c, middle: at, last: 0, value: 0, latch } : null
  }

  const startMove = (q: Press, e: PointerEvent) => {
    const h = q.hit, base = project.peek(), where = { x: e.clientX, y: e.clientY }
    if (!h) { if (readOnly || run.peek() !== 'stopped') q.pan = true; else hand.value = { kind: 'box', a: q.at, b: q.at, also: q.shift ? selected.peek() : [] }; return }
    if (readOnly) { q.pan = true; return }
    if (!mayEdit(where)) { press.current = null; return }
    popover.value = null
    if (h.kind === 'pin') hand.value = { kind: 'wire', from: h.ref, bends: [], to: q.at, over: null, held: true }
    else if (h.kind === 'wire') {
      const w = base.wires.find(x => x.id === h.id)!; selected.value = [w.id]
      if (h.end) hand.value = { kind: 'wire', from: h.end === 'from' ? w.to : w.from, bends: w.bends, to: q.at, over: null, held: true, move: { id: w.id, end: h.end } }
      else {
        const way = routes.peek().get(w.id)!, pts = [way.pts[0], ...(w.bends.length ? w.bends : way.d.includes('Q') && way.pts.length > 8 ? [] : way.pts.slice(1, -1)), way.pts.at(-1)!], near = pts.findIndex((b, i) => i > 0 && i < pts.length - 1 && Math.hypot(b[0] - q.at[0], b[1] - q.at[1]) < 0.8)
        const s = toLine(pts, q.at).i, inner = near < 0 && s > 0 && s < pts.length - 2, piece = !inner ? undefined : pts[s][1] === pts[s + 1][1] ? 1 : pts[s][0] === pts[s + 1][0] ? 0 : undefined
        const i = near > 0 ? near : piece === undefined ? s + 1 : s; if (near < 0 && piece === undefined) pts.splice(i, 0, q.at)
        hand.value = { kind: 'bend', base, id: w.id, pts, i, piece }
      }
    } else {
      const part = partOf(base, h.id)!, def = defOf(PARTS, part), ids = selected.peek().includes(h.id) ? base.parts.filter(x => selected.peek().includes(x.id)).map(x => x.id) : [h.id]
      if (h.pin && def?.mount === 'stretch' && ids.length === 1 && Object.keys(part.leads ?? {}).length === 2) hand.value = { kind: 'lead', base, id: h.id, pin: h.pin, to: q.at }
      else hand.value = { kind: 'carry', base, ids, from: q.at, by: [0, 0], fresh: false, held: true, keys: false, outside: false }
    }
  }
  /** Moves whatever is in the hand to the pointer */
  const follow = (e: PointerEvent) => {
    const h = hand.peek(), l = local(e), at = toWorld(l.x, l.y); if (!h) return
    if (h.kind === 'carry') { if (h.keys) return; const s = size.peek(), over = document.elementFromPoint(e.clientX, e.clientY); hand.value = { ...h, by: [at[0] - h.from[0], at[1] - h.from[1]], outside: h.fresh && (l.x < 0 || l.y < 0 || l.x > s.w || l.y > s.h || !root.current!.contains(over)) } }
    else if (h.kind === 'lead') hand.value = { ...h, to: at }
    else if (h.kind === 'box') { hand.value = { ...h, b: at }; const b = around([h.a, at])!, p = project.peek(); selected.value = [...new Set([...h.also, ...p.parts.filter(x => { const m = middle(boxOf(p, PARTS, x)); return inside(b, m) }).map(x => x.id), ...p.wires.filter(w => routes.peek().get(w.id)?.pts.every(q => inside(b, q))).map(w => w.id)])] }
    else if (h.kind === 'bend') hand.value = { ...h, pts: h.pts.map((b, i): Pt => h.piece === undefined ? i === h.i ? at : b : i !== h.i && i !== h.i + 1 ? b : h.piece ? [b[0], at[1]] : [at[0], b[1]]) }
    else { const over = inUi(document.elementFromPoint(e.clientX, e.clientY)) ? null : pickPin(shown.peek(), PARTS, at); hand.value = { ...h, to: at, over } }
  }
  const useGrab = (g: Grab, at: Pt) => {
    if (g.c.kind === 'slider' && g.stick) {
      const d = turn([at[0] - g.middle[0], at[1] - g.middle[1]], -g.stick.deg), by = Math.max(g.stick.reach, Math.hypot(d[0], d[1]))
      setControl(g.id, g.c, .5 + d[0] / by / 2); setControl(g.id, g.stick.y, .5 + d[1] / by / 2); return
    }
    if (g.c.kind !== 'slider' || !g.turn) return
    const a = Math.atan2(at[1] - g.middle[1], at[0] - g.middle[0]); let d = a - g.last; if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI
    g.last = a; const next = g.value + d * 180 / Math.PI / (g.turn[1] - g.turn[0])
    // Turning past the end does not have to be undone before the knob comes back
    g.value = Math.min(1, Math.max(0, next)); setControl(g.id, g.c, atTurn(g.c, g.value))
  }

  /** A stick that is let go springs back to the middle */
  const spring = (g: Grab | null | undefined) => { if (g?.stick && !g.latch) { setControl(g.id, g.c, .5); setControl(g.id, g.stick.y, .5) } }

  const down = (e: PointerEvent) => {
    if (inUi(e.target)) return
    const l = local(e), at = toWorld(l.x, l.y), h = hand.peek(); home(); delete root.current!.dataset.ring; menu.value = null; if (!h) popover.value = null
    if (e.button === 2) return
    root.current!.setPointerCapture(e.pointerId)
    const q: Press = press.current = { x: e.clientX, y: e.clientY, at, hit: null, moved: false, shift: e.shiftKey, pan: e.button === 1 || space.current, grab: null, placed: false }
    if (q.pan) { e.preventDefault(); root.current!.classList.add('panning'); return }
    if (h) { q.placed = true; if (h.kind === 'carry' && h.keys) return; follow(e); return }
    if (probing.peek()) { const ref = pickPin(project.peek(), PARTS, at); q.pan = true; q.touch = ref; return }
    const over = partUnder(e.target); q.hit = pick(project.peek(), PARTS, routes.peek(), at, over); q.grab = q.hit?.kind === 'wire' && q.hit.end ? null : grabAt(at, over, e.shiftKey)
    // A knob or button works even with a wire lying across it
    if (q.grab) q.hit = { kind: 'part', id: q.grab.id }
    if (q.grab?.c.kind === 'press') setControl(q.grab.id, q.grab.c, q.grab.latch ? !controlValue(q.grab.id, q.grab.c) : true)
  }
  const move = (e: PointerEvent) => {
    spot.current = local(e); const q = press.current
    if (!q) { if (hand.peek()) follow(e); else if (root.current!.contains(e.target as Node)) { const l = local(e), at = toWorld(l.x, l.y), pin = probing.peek() && pickPin(project.peek(), PARTS, at), hit: Hit | null = inUi(e.target) ? null : probing.peek() ? pin ? { kind: 'pin', ref: pin } : null : pick(project.peek(), PARTS, routes.peek(), at, partUnder(e.target)); if (!sameHit(hit, hover.peek())) hover.value = hit } else if (hover.peek()) hover.value = null; return }
    if (!q.moved && Math.hypot(e.clientX - q.x, e.clientY - q.y) <= SLACK) return
    const first = !q.moved; q.moved = true
    if (q.pan) { pan(e.clientX - q.x, e.clientY - q.y); q.x = e.clientX; q.y = e.clientY; return }
    if (q.placed) return follow(e)
    if (q.grab) {
      const l = local(e); if (q.grab.c.kind === 'slider') return useGrab(q.grab, toWorld(l.x, l.y))
      if (run.peek() !== 'stopped' || readOnly) return
      if (q.grab.c.kind === 'press' && !q.grab.latch) setControl(q.grab.id, q.grab.c, false)
      q.grab = null
    }
    if (first && !hand.peek()) { startMove(q, e); if (q.pan) { root.current!.classList.add('panning'); q.x = e.clientX; q.y = e.clientY } }
    if (!q.pan) follow(e)
  }
  const refuse = (why: string | null, e: PointerEvent) => { if (why) { say(why, { x: e.clientX, y: e.clientY }); tell(why) } }
  const up = (e: PointerEvent) => {
    const q = press.current, h = hand.peek(); press.current = null; root.current!.classList.remove('panning')
    if (!q) { if (h?.kind === 'carry' && h.held) { if (h.outside) cancel(); else if (drop()) hand.value = { ...h, held: false } } return }
    if (q.touch !== undefined && !q.moved) return q.touch ? probing.peek()?.done(q.touch) : refuse('Click a hole or a pin', e)
    if (q.pan) return
    if (q.grab) { spring(q.grab); if (q.grab.c.kind === 'press' && !q.grab.latch) setControl(q.grab.id, q.grab.c, false); if (q.grab.c.kind === 'switch') setControl(q.grab.id, q.grab.c, !controlValue(q.grab.id, q.grab.c)); if (!q.moved && run.peek() === 'stopped') choose(q); return }
    if (h?.kind === 'carry' || h?.kind === 'lead') {
      const why = drop(); if (!why) return
      if (h.kind === 'lead' || !h.fresh) hand.value = null
      return refuse(why, e)
    }
    if (h?.kind === 'box') { hand.value = null; const n = selected.peek().length; if (n) tell(`${n} selected`); return }
    if (h?.kind === 'bend') { const ends = simple(h.pts), pts = ends.filter((b, i) => { const a = ends[i - 1], c = ends[i + 1]; return !a || !c || toLine([a, c], b).d > 0.35 }); return commit(bend(h.base, h.id, pts.slice(1, -1))) }
    if (h?.kind === 'wire') {
      const l = local(e), over = h.over
      if (h.held) { if (over === h.from) { hand.value = h.move ? null : { ...h, held: false }; return } if (!over) { hand.value = h.move ? null : { ...h, held: false }; return } }
      if (over) { const why = over === h.from ? 'A wire needs two different ends' : whyNotHere(h, over) ?? endWire(over); if (why) { hand.value = h.move && h.held ? null : { ...h, held: false }; refuse(why, e) } return }
      if (partUnder(document.elementFromPoint(e.clientX, e.clientY)) && !isBase(e)) return refuse('Click a hole or a pin', e)
      if (!h.move) hand.value = { ...h, bends: [...h.bends, toWorld(l.x, l.y).map(v => Math.round(v * 2) / 2) as Pt], held: false }
      return
    }
    if (!q.moved) choose(q, e)
  }
  const isBase = (e: PointerEvent) => { const d = defOf(PARTS, partOf(project.peek(), partUnder(document.elementFromPoint(e.clientX, e.clientY)) ?? '')); return !d || d.mount === 'base' }
  /** A click: start a wire from a pin, or select */
  const choose = (q: Press, e?: PointerEvent) => {
    const h = q.hit
    if (h?.kind === 'pin') { if (e && !mayEdit({ x: e.clientX, y: e.clientY })) return; selected.value = []; hand.value = { kind: 'wire', from: h.ref, bends: [], to: q.at, over: h.ref, held: false }; hover.value = null; return tell(`Wire from ${pinName(project.peek(), PARTS, h.ref)}. Click where it should end.`) }
    if (!h) { if (!q.shift) selected.value = []; return }
    const ids = selected.peek(); selected.value = q.shift ? ids.includes(h.id) ? ids.filter(x => x !== h.id) : [...ids, h.id] : [h.id]
  }
  const hitAt = (e: MouseEvent) => { const l = local(e); return pick(project.peek(), PARTS, routes.peek(), toWorld(l.x, l.y), partUnder(document.elementFromPoint(e.clientX, e.clientY))) }
  const context = (e: MouseEvent) => {
    if (inUi(e.target)) return; e.preventDefault(); if (hand.peek()) return cancel()
    const byKey = (e as PointerEvent).pointerType === '' || e.button !== 2, id = byKey ? focused : (h => h && h.kind !== 'pin' ? h.id : null)(hitAt(e))
    if (id && !selected.peek().includes(id)) selected.value = [id]; else if (!id) selected.value = []
    popover.value = null; hover.value = null; const b = byKey && id ? boxOfId(id) : null, at = b ? page(middle(b)) : { x: e.clientX, y: e.clientY }; menu.value = local({ clientX: at.x, clientY: at.y })
  }
  const double = (e: MouseEvent) => { if (inUi(e.target) || hand.peek() || readOnly) return; const h = hitAt(e); if (h?.kind !== 'part' || !defOf(PARTS, partOf(project.peek(), h.id))?.props.length) return; if (mayEdit({ x: e.clientX, y: e.clientY })) { selected.value = [h.id]; popover.value = 'value' } }
  const all = () => { const p = project.peek(); selected.value = [...p.parts, ...p.wires].map(x => x.id); tell(`${selected.peek().length} selected`) }

  const boxOfId = (id: string): Box | null => { const p = shown.peek(), part = partOf(p, id), r = routes.peek().get(id); return part ? boxOf(p, PARTS, part) : r ? around(r.pts) : null }
  const beside = (): { x: number; y: number } => { const b = joinBoxes(selected.peek().map(boxOfId).filter(x => x !== null)); return page(b ? [(b.x0 + b.x1) / 2, b.y0] : toWorld(size.peek().w / 2, 90)) }
  const key = (e: KeyboardEvent) => {
    if (inUi(e.target)) { if (e.key === 'Escape') { popover.value = null; menu.value = null; home(); e.stopPropagation() } return }
    const h = hand.peek(), k = e.key.length === 1 ? e.key.toLowerCase() : e.key, ctrl = e.ctrlKey || e.metaKey
    const use = (f: () => void) => { e.preventDefault(); e.stopPropagation(); f() }
    if (e.key === ' ') { const c = focused && onlyButton(defOf(PARTS, partOf(project.peek(), focused))); if (c) return use(() => { if (!e.repeat) setControl(focused!, c, true) }); space.current = true; root.current!.classList.add('space'); return e.preventDefault() }
    if (h?.kind === 'carry') {
      const by = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, Pt>)[e.key]
      if (by) return use(() => { hand.value = { ...h, keys: true, outside: false, by: [Math.round(h.by[0]) + by[0], Math.round(h.by[1]) + by[1]] }; const o = outcome.peek()!, b = joinBoxes(o.project.parts.filter(x => h.ids.includes(x.id)).map(x => boxOf(o.project, PARTS, x))); if (b) reveal(b); tell(o.blocked ?? (o.lands.length ? o.lands.map(r => splitRef(r)[1]).join(' and ') : 'On the table')) })
      if (e.key === 'Enter') return use(() => { const why = drop(); if (why) { say(why, page(middle(joinBoxes(outcome.peek()!.project.parts.filter(x => h.ids.includes(x.id)).map(x => boxOf(outcome.peek()!.project, PARTS, x)))!))); tell(why) } else { const id = selected.peek()[0]; requestAnimationFrame(() => document.activeElement === root.current && root.current?.querySelector<SVGGElement>(`[data-part="${CSS.escape(id)}"]`)?.focus({ preventScroll: true })) } })
    }
    if (e.key === 'Escape') return use(() => { if (h) cancel(); else if (probing.peek()) stopPicking(); else if (popover.peek() || menu.peek()) { popover.value = null; menu.value = null } else { selected.value = []; if (focused) home() } })
    if (ctrl && !e.altKey) {
      if (k === 'a') return use(all)
      if (k === 'z') return use(hand.peek() ? cancel : e.shiftKey ? stepForward : stepBack)
      if (k === 'y') return use(stepForward)
      if (k === 'c') return use(copySelected)
      if (k === 'x') return use(() => { if (mayEdit(beside())) { copySelected(); deleteSelected() } })
      if (k === 'v') return use(() => { if (mayEdit(beside())) pasteAt(spot.current && !focused ? toWorld(spot.current.x, spot.current.y) : null) })
      if (k === 'd') return use(() => duplicateChosen(beside()))
      return
    }
    if (e.altKey || h) return
    if (k === 'f') return use(fit)
    if (e.key.startsWith('Arrow')) return use(() => pan(e.key === 'ArrowLeft' ? 60 : e.key === 'ArrowRight' ? -60 : 0, e.key === 'ArrowUp' ? 60 : e.key === 'ArrowDown' ? -60 : 0))
    if (e.key === 'Enter') return use(() => { if (focused && !selected.peek().includes(focused)) selected.value = [focused]; barFocus.value++ })
    if (readOnly) return
    if (k === 'a') return use(() => { findPart.value++ })
    if (k === 'r') return use(() => rotateChosen(beside()))
    if (k === 'w') return use(() => { if (mayEdit(beside())) typing.value = true })
    if (k === 'g') return use(() => { const p = project.peek(), ids = p.parts.filter(x => selected.peek().includes(x.id)).map(x => x.id); if (ids.length && mayEdit(beside())) { hand.value = { kind: 'carry', base: p, ids, from: [0, 0], by: [0, 0], fresh: false, held: false, keys: true, outside: false }; tell('Picked up. Arrow keys move it. Enter drops it. Escape puts it back.') } })
    if (e.key === 'Delete' || e.key === 'Backspace') return use(() => { if (selected.peek().length && mayEdit(beside())) { deleteSelected(); home() } })
  }
  const keyUp = (e: KeyboardEvent) => { if (e.key !== ' ') return; space.current = false; root.current!.classList.remove('space'); const c = focused && onlyButton(defOf(PARTS, partOf(project.peek(), focused))); if (c) setControl(focused!, c, false) }
  const focusIn = (e: FocusEvent) => {
    if (e.target === root.current && tabbed.current) root.current!.dataset.ring = ''; else delete root.current!.dataset.ring
    const el = (e.target as Element).closest('[data-part],[data-wire]'), id = el?.getAttribute('data-part') ?? el?.getAttribute('data-wire') ?? null, keys = !!id && el!.matches(':focus-visible'); setFocused(keys ? id : null)
    if (keys) { if (!hand.peek()) selected.value = [id!]; const b = boxOfId(id!); if (b) reveal(b) }
  }

  useLayoutEffect(() => {
    const el = root.current!, watch = new ResizeObserver(() => resized(el.clientWidth, el.clientHeight)); watch.observe(el); resized(el.clientWidth, el.clientHeight)
    const wheel = (e: WheelEvent) => { if (inUi(e.target) && !(e.target as Element).closest('.ed-tag,.ed-thing')) return; e.preventDefault(); const l = local(e), u = e.deltaMode === 1 ? 24 : 1; if (e.ctrlKey || e.metaKey) zoomAt(Math.exp(-Math.max(-60, Math.min(60, e.deltaY * u)) * 0.006), l.x, l.y); else pan(e.shiftKey && !e.deltaX ? -e.deltaY * u : -e.deltaX * u, e.shiftKey && !e.deltaX ? 0 : -e.deltaY * u) }
    el.addEventListener('wheel', wheel, { passive: false })
    const place = effect(() => { const c = cam.value, t = `translate(${c.x.toFixed(2)} ${c.y.toFixed(2)}) scale(${(c.k / 10).toFixed(4)})`; world.current!.setAttribute('transform', t); marks.current!.setAttribute('transform', t) })
    const opened = effect(() => { project.value; untracked(() => { if (hand.peek()) hand.value = null; if (!canUndo.peek() && !canRedo.peek()) fit(); const p = project.peek(), ids = selected.peek().filter(id => p.parts.some(x => x.id === id) || p.wires.some(x => x.id === id)); if (ids.length !== selected.peek().length) selected.value = ids; hover.value = null }) })
    const look = effect(() => { const h = hand.value, o = hover.value; el.dataset.hand = h ? h.kind : probing.value ? 'wire' : o?.kind === 'pin' ? 'pin' : o ? 'thing' : '' })
    const live = startLive(flow.current!)
    const tab = (e: KeyboardEvent) => { tabbed.current = e.key === 'Tab' }, lost = () => { space.current = false; el.classList.remove('space') }, esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && !el.contains(e.target as Node)) { cancel(); stopPicking() } }
    addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', stop); addEventListener('blur', lost); addEventListener('keydown', esc); addEventListener('keydown', tab, true)
    return () => { watch.disconnect(); el.removeEventListener('wheel', wheel); place(); opened(); look(); live(); removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', stop); removeEventListener('blur', lost); removeEventListener('keydown', esc); removeEventListener('keydown', tab, true); hand.value = null; hover.value = null; menu.value = null; popover.value = null; typing.value = false }
  }, [readOnly])
  const stop = () => { const q = press.current; press.current = null; spring(q?.grab); if (q?.grab?.c.kind === 'press') setControl(q.grab.id, q.grab.c, false); hand.value = null }
  // Undo or Delete can remove the part that has the focus: the keyboard must keep working
  useLayoutEffect(() => {
    let last: Element | null = null; const el = root.current!, seen = (e: FocusEvent) => { last = e.target as Element }
    const gone = new MutationObserver(() => { if (last && !last.isConnected) { last = null; if (document.activeElement === document.body) home() } })
    el.addEventListener('focusin', seen); gone.observe(el, { childList: true, subtree: true })
    return () => { el.removeEventListener('focusin', seen); gone.disconnect() }
  }, [])
  useEffect(() => {
    const boxFor = (t: { ref: string } | { part: string } | { wire: string }): Box | null => { const p = shown.peek(); if ('ref' in t) { const at = pointOf(p, PARTS, t.ref); return at && { x0: at[0], y0: at[1], x1: at[0], y1: at[1] } } return boxOfId('part' in t ? t.part : t.wire) }
    canvasBridge.value = {
      find(t) {
        const k = cam.peek().k, round = (at: Pt, r: number) => { const c = page(at); return { ...c, r, box: { x: c.x - r, y: c.y - r, w: 2 * r, h: 2 * r } } }
        if ('wire' in t) { const r = routes.peek().get(t.wire), m = r && along(r.pts), c = m && round(m.at, Math.max(6, k * 0.55)); if (c && Math.abs(Math.sin(m.deg * Math.PI / 180)) > 0.7) { c.box.y -= 6; c.box.h += 12 }
          return c ? { ...c, way: r.pts.slice(1).map((q, i) => { const a = page(r.pts[i]), z = page(q); return { x: Math.min(a.x, z.x) - 6, y: Math.min(a.y, z.y) - 6, w: Math.abs(a.x - z.x) + 12, h: Math.abs(a.y - z.y) + 12 } }) } : null }
        const p = shown.peek(), part = 'part' in t && partOf(p, t.part), b = part && drawnBox(p, part) || boxFor(t); if (!b) return null; if ('ref' in t) return round(middle(b), markSize(k))
        const w = (b.x1 - b.x0) * k, h = (b.y1 - b.y0) * k; return { ...page(middle(b)), r: Math.max(w, h) / 2, box: { ...page([b.x0, b.y0]), w, h } }
      },
      reveal(ts, look) { const b = joinBoxes(ts.map(boxFor).filter(x => x !== null)); if (b) reveal({ x0: b.x0 - 1, y0: b.y0 - 1, x1: b.x1 + 1, y1: b.y1 + 1 }, look ? 5 : 9) },
    }
    return () => { canvasBridge.value = null }
  }, [])

  return <div class="ed" ref={root} tabIndex={0} role="application" aria-roledescription="circuit" aria-label="Circuit. Tab moves between parts. Press W to add a wire by typing its ends, A to find a part." onPointerDown={down} onMouseDown={e => { if (!inUi(e.target)) e.preventDefault() }} onContextMenu={context} onDblClick={double} onKeyDown={key} onKeyUp={keyUp} onFocusIn={focusIn} onFocusOut={() => setFocused(null)}>
    <svg class="ed-svg"><g ref={world}><Parts /><g class="ed-marks"><Halo /><ChosenWires /></g><Wires /><g ref={flow} class="ed-current" /><g class="ed-marks" aria-hidden="true"><Joined /><Loose /><Landing /><Chosen /><Focused id={focused} /><Probes /><InHand /></g><OnTable /></g></svg>
    <svg class="ed-point" aria-hidden="true"><g ref={marks}><Lit /></g></svg>
    <Empty>{children}</Empty><Faults why={explain} /><Panels /><Bar /><Tag /><Words /><Blocked /><Typing done={home} /><Hint /><Zoom /><Menu all={all} />
    <Said />
  </div>
}
const Typing = ({ done }: { done: () => void }) => typing.value ? <FromTo done={done} /> : null
const Said = () => <p class="ed-said" role="status">{spoken.value}</p>
