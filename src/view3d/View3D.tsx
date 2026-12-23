// The circuit in 3D: the wiring view seen from the side. For looking, turning knobs and pressing buttons. Wires are changed in the wiring view.
import { effect } from '@preact/signals'
import { useEffect, useRef, useState } from 'preact/hooks'
import { Raycaster, Vector3 } from 'three'
import { controls, frame, project, run, selected, view } from '../app/store'
import { partName } from '../editor/words'
import { controlValue, setControl } from '../editor/state'
import { lessonParts } from '../lessons/parts'
import { atTurn, type ControlDef, turnOf } from '../parts/def'
import { PARTS } from '../parts'
import { calm } from '../parts/live'
import { axes, between, fit, hold, type Limits, type Look, pan, toTable, zoomAt } from './camera'
import { Circuit } from './circuit'
import { load, loadModels } from './models'
import { Stage } from './stage'
import './view3d.css'

/** Gets the models of the parts in lessons before they are needed. The worker of the finished site stores the others soon after. */
export const preload = async () => loadModels(lessonParts((await import('../lessons/data/index.ts')).LESSONS))

/** Where the viewer was looking from, if they moved. Kept while the wiring view is open. */
let kept: Look | null = null
const STEP = { turn: 10, tilt: 6, move: 60, zoom: 1.25 }
type Held = { kind: 'turn' | 'move'; x: number; y: number } | { kind: 'knob'; id: string; c: ControlDef & { kind: 'slider' }; x: number; y: number; height: number; per: number; angle: number; value: number } | { kind: 'press'; id: string; c: ControlDef }
interface Name { text: string; does: string; x: number; y: number }

/** Everything that is not a page element. Lives as long as the canvas. */
class Viewer {
  private stage: Stage; private circuit: Circuit; private stops: (() => void)[] = []
  private look: Look; private home: Look; private w = 0; private h = 0; private raf = 0; private dirty = true
  /** How simply a moving picture is drawn: 0 sharp, 1 plain, 2 coarse for computers without a graphics card */
  private simple = 0; private last = 0; private count = 0; private settle = 0; private glide: { from: Look; to: Look; start: number } | null = null
  private held: Held | null = null; private touches = new Map<number, { x: number; y: number }>(); private pointer: { x: number; y: number } | null = null
  private ray = new Raycaster(); private gone = false
  /** Where the mouse button went down on a part. A click there brings its card into view in the side panel. */
  private click: { id: string; x: number; y: number } | null = null

  constructor(private canvas: HTMLCanvasElement, private tell: { name(n: Name | null): void; ready(): void; failed(): void; lost(): void }) {
    const css = getComputedStyle(document.documentElement), color = (n: string, or: string) => css.getPropertyValue(n).trim() || or
    this.stage = new Stage(canvas, color('--canvas', '#FBF5E9'), color('--ink', '#141A2C')); this.circuit = new Circuit(this.stage)
    this.look = this.home = fit([], 1, 1)
    const o = new ResizeObserver(() => this.resize()); o.observe(canvas.parentElement!); this.stops.push(() => o.disconnect())
    const on = <K extends keyof HTMLElementEventMap>(k: K, f: (e: HTMLElementEventMap[K]) => void) => { canvas.addEventListener(k, f, { passive: false }); this.stops.push(() => canvas.removeEventListener(k, f)) }
    on('pointerdown', e => this.down(e)); on('pointermove', e => this.move(e)); on('pointerup', e => this.up(e)); on('pointercancel', e => this.up(e)); on('pointerleave', () => { this.pointer = null; this.tell.name(null) })
    on('contextmenu', e => e.preventDefault()); on('wheel', e => { e.preventDefault(); this.to(zoomAt(this.look, Math.exp(-Math.max(-80, Math.min(80, e.deltaMode ? e.deltaY * 30 : e.deltaY)) * .0022), ...this.at(e), this.w, this.h, this.limits)) })
    on('keydown', e => this.key(e)); on('blur', () => this.letGo())
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); if (!this.gone) this.tell.lost() })
    this.resize()
    this.stops.push(effect(() => { project.value; this.sync() }), effect(() => { frame.value; controls.value; run.value; if (this.circuit.live(project.peek())) this.draw() }))
  }

  private get ratio() { return Math.min(2, devicePixelRatio || 1) }
  private get limits(): Limits { const b = this.circuit.box; return { x0: b.x0, y0: b.y0, x1: b.x1, y1: b.y1, k: this.home.k } }
  /** Puts the project's parts and wires in the scene, getting missing models first */
  sync() {
    const missing = this.circuit.sync(project.peek()); this.home = fit(this.circuit.points, this.w, this.h); if (!kept) this.look = this.home; this.draw()
    if (missing.length) Promise.all(missing.map(t => load(t))).then(() => { if (!this.gone) this.sync() }, () => { if (!this.gone) this.tell.failed() })
    else this.tell.ready()
  }
  private resize() {
    const r = this.canvas.parentElement!.getBoundingClientRect(), w = Math.round(r.width), h = Math.round(r.height); if (!w || !h || w === this.w && h === this.h) return
    const by = this.w ? Math.min(w / this.w, h / this.h) : 1
    this.w = w; this.h = h; this.stage.size(w, h, this.ratio); this.home = fit(this.circuit.points, w, h); this.look = kept ? hold({ ...kept, k: kept.k * by }, this.limits) : this.home; this.draw()
  }

  draw() { this.dirty = true; if (!this.raf && !this.gone) this.raf = requestAnimationFrame(this.tick) }
  private tick = (now: number) => {
    this.raf = 0; if (this.gone || !this.w) return
    if (this.glide) { const t = Math.min(1, (now - this.glide.start) / 220), s = t * t * (3 - 2 * t); this.look = between(this.glide.from, this.glide.to, s); this.dirty = true; if (t === 1) this.glide = null }
    // At the coarse level the processor does the drawing, so most of its time is left to the simulation
    const wait = this.simple === 2 && !this.held && !this.glide && run.peek() === 'running' && now - this.last < 80
    if (this.dirty && !wait) {
      this.dirty = false; this.last = now; const sharp = (devicePixelRatio || 1) < 1.75 ? 2 : 1, moving = !!this.held || !!this.glide || run.peek() === 'running', simple = moving ? this.simple : 0
      this.stage.size(this.w, this.h, simple === 2 ? .5 : this.ratio); this.stage.fine = simple ? 1 : sharp; this.stage.setGlows(this.circuit.glows())
      const check = this.count++ % 40 === 2, start = check ? performance.now() : 0
      this.stage.render(this.look, this.circuit.box)
      if (check) {
        const gl = this.stage.renderer.getContext(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); const ms = performance.now() - start
        if (!simple && ms <= 24) this.simple = 0
        else if (ms > (simple ? 40 : 24) && this.simple <= simple && simple < 2) { this.simple = simple + 1; this.count = 1 }
      }
      clearTimeout(this.settle); if (simple) this.settle = window.setTimeout(() => { if (!this.held) this.stillSharp(sharp) }, simple === 2 ? 1000 : 250)
    }
    if (this.pointer && !this.held) this.point(this.pointer)
    if (this.glide || this.dirty) this.raf = requestAnimationFrame(this.tick)
  }
  private stillSharp(fine: number) { if (this.gone) return; this.stage.size(this.w, this.h, this.ratio); this.stage.fine = fine; this.stage.render(this.look, this.circuit.box) }

  private to(next: Look, smooth = false) {
    kept = next; if (smooth && !calm()) this.glide = { from: this.look, to: next, start: performance.now() }; else { this.glide = null; this.look = next }
    this.draw()
  }
  reset() { this.to(this.home, true); kept = null }
  zoom(by: number) { this.to(zoomAt(this.glide?.to ?? this.look, by, this.w / 2, this.h / 2, this.w, this.h, this.limits), true) }

  private at(e: { clientX: number; clientY: number }): [number, number] { const r = this.canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top] }
  private hit(x: number, y: number) {
    const [tx, ty] = toTable(x, y, this.look, this.w, this.h), { into } = axes(this.look), d = new Vector3(into[0], into[2], into[1])
    this.ray.set(new Vector3(tx, 0, ty).addScaledVector(d, -400), d); const h = this.circuit.hit(this.ray); if (!h) return null
    const g = this.circuit.grabAt(project.peek(), h.id, h.at), c = g && PARTS[project.peek().parts.find(p => p.id === h.id)!.type].controls.find(q => q.id === g.grab.control)
    return { id: h.id, grab: g && c ? { ...g, c } : null }
  }
  private point({ x, y }: { x: number; y: number }) {
    this.pointer = null; const h = this.hit(x, y); this.canvas.classList.toggle('can', !!h?.grab)
    this.tell.name(h && { text: partName(project.peek(), PARTS, h.id), does: !h.grab ? '' : h.grab.c.kind === 'slider' ? 'Drag to turn' : 'Click to press', x, y })
  }

  private down(e: PointerEvent) {
    const [x, y] = this.at(e); this.canvas.focus({ preventScroll: true }); this.canvas.setPointerCapture(e.pointerId); this.touches.set(e.pointerId, { x, y }); this.glide = null; this.tell.name(null)
    this.click = null; if (this.touches.size > 1) { this.letGo(); return }
    const on = e.button === 0 ? this.hit(x, y) : null; if (on) this.click = { id: on.id, x, y }
    const grab = e.shiftKey ? null : on?.grab
    if (grab) {
      const id = on!.id, { c } = grab
      if (c.kind === 'slider' && grab.grab.turn) {
        const [from, to] = grab.grab.turn, k = { x: grab.x, y: grab.y, height: grab.height }
        this.held = { kind: 'knob', id, c, ...k, per: 1 / (to - from), angle: this.angle(x, y, k), value: turnOf(c, controlValue(id, c) as number) }; this.canvas.classList.add('moving'); return
      }
      if (c.kind === 'press') { this.held = { kind: 'press', id, c }; setControl(id, c, true); return }
      if (c.kind === 'switch') { setControl(id, c, !controlValue(id, c)); return }
    }
    this.held = { kind: e.button === 0 && !e.shiftKey ? 'turn' : 'move', x, y }; this.canvas.classList.add('moving')
  }
  private angle(x: number, y: number, k: { x: number; y: number; height: number }) { const [tx, ty] = toTable(x, y, this.look, this.w, this.h, k.height); return Math.atan2(tx - k.x, k.y - ty) * 180 / Math.PI }
  private move(e: PointerEvent) {
    const [x, y] = this.at(e), old = this.touches.get(e.pointerId)
    if (old && this.touches.size === 2) { // two fingers: zoom and move
      const other = [...this.touches].find(([id]) => id !== e.pointerId)![1], was = Math.hypot(old.x - other.x, old.y - other.y), now = Math.hypot(x - other.x, y - other.y)
      this.touches.set(e.pointerId, { x, y }); const l = zoomAt(this.look, was > 10 ? now / was : 1, (x + other.x) / 2, (y + other.y) / 2, this.w, this.h, this.limits); this.to(pan(l, (x - old.x) / 2, (y - old.y) / 2, this.w, this.h, this.limits)); return
    }
    const h = this.held; if (!h) { this.pointer = { x, y }; if (!this.raf) this.raf = requestAnimationFrame(this.tick); return }
    if (h.kind === 'knob') {
      const a = this.angle(x, y, h), by = ((a - h.angle + 540) % 360) - 180; h.angle = a; h.value += by * h.per
      setControl(h.id, h.c, atTurn(h.c, Math.min(1, Math.max(0, h.value)))); h.value = Math.min(1.15, Math.max(-.15, h.value))
    } else if (h.kind !== 'press') {
      const dx = x - h.x, dy = y - h.y; h.x = x; h.y = y
      this.to(h.kind === 'turn' ? hold({ ...this.look, turn: this.look.turn + dx * .4, tilt: this.look.tilt + dy * .3 }, this.limits) : pan(this.look, dx, dy, this.w, this.h, this.limits))
    }
  }
  private letGo() { const h = this.held; this.held = null; this.canvas.classList.remove('moving'); if (h?.kind === 'press') setControl(h.id, h.c, false) }
  private up(e: PointerEvent) {
    const q = this.click, [x, y] = this.at(e); this.click = null; if (q && run.peek() !== 'stopped' && Math.hypot(x - q.x, y - q.y) < 5) selected.value = [q.id]
    this.touches.delete(e.pointerId); if (this.held) { this.letGo(); this.draw() }
  }
  private key(e: KeyboardEvent) {
    if (e.ctrlKey || e.metaKey || e.altKey) return
    const l = this.glide?.to ?? this.look, way = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, [number, number]>)[e.key]
    if (way) this.to(e.shiftKey ? pan(l, -way[0] * STEP.move, -way[1] * STEP.move, this.w, this.h, this.limits) : hold({ ...l, turn: l.turn - way[0] * STEP.turn, tilt: l.tilt - way[1] * STEP.tilt }, this.limits), true)
    else if (e.key === '+' || e.key === '=') this.zoom(STEP.zoom); else if (e.key === '-') this.zoom(1 / STEP.zoom); else if (e.key === '0' || e.key === 'Home') this.reset(); else return
    e.preventDefault(); e.stopPropagation()
  }

  close() { this.letGo(); this.gone = true; cancelAnimationFrame(this.raf); clearTimeout(this.settle); for (const s of this.stops) s(); this.stage.dispose() }
}

type Trouble = 'none' | 'download' | 'lost'
function Scene() {
  const canvas = useRef<HTMLCanvasElement>(null), viewer = useRef<Viewer | null>(null), [name, setName] = useState<Name | null>(null), [ready, setReady] = useState(false), [trouble, setTrouble] = useState<Trouble | null>(null), [round, again] = useState(0)
  useEffect(() => {
    try { viewer.current = new Viewer(canvas.current!, { name: setName, ready: () => setReady(true), failed: () => setTrouble('download'), lost: () => { viewer.current?.close(); viewer.current = null; setTrouble('lost') } }) } catch (e) { console.warn(e); setTrouble('none') }
    return () => { viewer.current?.close(); viewer.current = null }
  }, [round])
  if (trouble === 'none' || trouble === 'lost') return <div class="v3-note" role="alert">
    <p>{trouble === 'none' ? 'This computer or browser cannot show 3D pictures. Everything else works, and the wiring view shows the same circuit.' : 'The 3D view stopped, because the computer ran out of room for pictures.'}</p>
    {trouble === 'lost' && <button type="button" class="btn" onClick={() => { setTrouble(null); again(n => n + 1) }}>Show it again</button>}<button type="button" class="btn main" onClick={() => { view.value = '2d' }}>Go to the wiring view</button></div>
  const p = project.value, names = p.parts.map(x => partName(p, PARTS, x.id)).join(', ')
  return <div class="v3">
    <canvas key={round} ref={canvas} tabIndex={0} role="application" aria-label={`3D view of your circuit${names ? `: ${names}` : ', which is empty'}. Arrow keys turn it, plus and minus zoom, zero resets the view.`} />
    {trouble === 'download' ? <div class="v3-note" role="alert"><p>The 3D parts could not be downloaded. Check the internet connection.</p><button type="button" class="btn main" onClick={() => { setTrouble(null); viewer.current?.sync() }}>Try again</button></div>
      : !ready && <p class="v3-wait" role="status">Getting the 3D parts ready...</p>}
    {ready && !p.parts.length && <p class="v3-wait">Nothing to show yet. Add parts in the wiring view.</p>}
    {name && <div class="v3-name" style={{ transform: `translate(${Math.round(name.x + 14)}px, ${Math.round(name.y - 34)}px)` }}>{name.text}{name.does && <span> · {name.does}</span>}</div>}
    <p class="v3-help">Drag to turn. Scroll to zoom. Drag with the right button to move.</p>
    <div class="v3-tools"><button type="button" class="btn icon" aria-label="Zoom out" onClick={() => viewer.current?.zoom(1 / STEP.zoom)}>−</button><button type="button" class="btn icon" aria-label="Zoom in" onClick={() => viewer.current?.zoom(STEP.zoom)}>+</button><button type="button" class="btn" onClick={() => viewer.current?.reset()}>Reset view</button></div>
  </div>
}

/** While it is hidden nothing is kept on the graphics card */
export function View3D({ active = true }: { active?: boolean }) { return active ? <Scene /> : null }
export default View3D
