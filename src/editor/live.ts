// Changes about 30 times a second while running: glowing, turning, and dots on wires. Goes straight to the drawing, without rendering again.
import { effect } from '@preact/signals'
import { controls, frame, project, run } from '../app/store'
import { partOf } from '../model/types'
import type { PartState } from '../parts/def'
import { PARTS } from '../parts'
import { dotsOn } from './current'
import { routes } from './state'
import { arrow } from './route'

const drawings = new Map<string, SVGGElement>(), last = new WeakMap<SVGGElement, PartState>()
export const dress = (id: string, g: SVGGElement) => { drawings.set(id, g); last.delete(g); paint(id) }
export const forget = (id: string) => { drawings.delete(id) }

function stateOf(id: string, type: string): PartState {
  const def = PARTS[type], s: PartState = {}, now = frame.peek()?.parts[id], set = controls.peek()
  for (const k of def.stateKeys) s[k] = 0
  for (const c of def.controls) s[c.id] = set[`${id}.${c.id}`] ?? (c.kind === 'press' ? false : c.default)
  if (now) { if (run.peek() === 'running') Object.assign(s, now); else if (now.broken) s.broken = true }
  return s
}
const same = (a: PartState | undefined, b: PartState) => { if (!a) return false; for (const k in b) if (a[k] !== b[k]) return false; return true }
function paint(id: string) {
  const g = drawings.get(id), part = partOf(project.peek(), id), def = part && Object.hasOwn(PARTS, part.type) ? PARTS[part.type] : null; if (!g || !part || !def?.live) return
  const s = stateOf(id, part.type); if (same(last.get(g), s)) return
  last.set(g, s); def.live(g, s, { ...Object.fromEntries(def.props.map(d => [d.id, d.default])), ...part.props })
}

/** Below this nothing is shown: 0.1 mA */
export const LEAST = 1e-4
/** Drawing units a second: ten times the current is one step faster */
export const dotSpeed = (amps: number) => { const a = Math.abs(amps); return a < LEAST ? 0 : Math.sign(amps) * (10 + 20 * Math.min(4, Math.log10(a / LEAST))) }

const NS = 'http://www.w3.org/2000/svg', GAP = 16
/** Milliseconds between two steps of the dots, so about 30 a second. Each step paints the whole circuit again, which is hard work for a weak computer. */
const REST = 30
const made = (cls: string, d: string) => { const q = document.createElementNS(NS, 'path'); q.setAttribute('class', cls); q.setAttribute('d', d); return q }
/** Wires with nearly the same speed move as one: so many units apart */
const APART = 5
/** The speed of the group for this wire. A wire stays in its group until it clearly belongs to the next one, or its dots would jump. */
export const groupSpeed = (speed: number, now = 0) => !speed ? 0 : now && Math.sign(now) === Math.sign(speed) && Math.abs(speed - now) < APART * .7 ? now : Math.sign(speed) * Math.max(APART, Math.round(Math.abs(speed) / APART) * APART)
interface Group { out: SVGPathElement; dot: SVGPathElement; at: number; d: string }
/** Keeps the dots in `layer` going. Returns how to stop. The dots of all wires with one speed are a single path, so a big circuit changes a few things in each picture, and not one for each wire. */
export function startLive(layer: SVGGElement) {
  const groups = new Map<number, Group>(), arrows = new Map<string, SVGPathElement[]>(), still = matchMedia('(prefers-reduced-motion: reduce)'); let speeds = new Map<string, number>(), raf = 0, then = 0
  const under = layer.appendChild(document.createElementNS(NS, 'g')), over = layer.appendChild(document.createElementNS(NS, 'g'))
  const drop = (speed: number) => { const f = groups.get(speed); f?.out.remove(); f?.dot.remove(); groups.delete(speed) }
  const tick = (now: number) => {
    if (now - then < REST) { raf = requestAnimationFrame(tick); return }
    const dt = Math.min(0.1, (now - then) / 1000); then = now
    for (const [speed, f] of groups) { f.at = (f.at - speed * dt) % GAP; const at = f.at.toFixed(1); f.out.setAttribute('stroke-dashoffset', at); f.dot.setAttribute('stroke-dashoffset', at) }
    raf = groups.size && !still.matches ? requestAnimationFrame(tick) : 0
  }
  /** People who asked for less motion get arrows that stand still */
  const point = (r: typeof routes.value) => {
    for (const [id, all] of arrows) if (!speeds.has(id)) { all.forEach(a => a.remove()); arrows.delete(id) }
    for (const [id, speed] of speeds) {
      const all = arrows.get(id) ?? [0, 1, 2, 3].map(() => over.appendChild(made('ed-arrow', 'M-5 -5.4L6 0L-5 5.4z'))); arrows.set(id, all)
      all.forEach((a, i) => { const to = arrow(r.get(id)!.pts, .15 + i * .25, speed < 0); if (a.getAttribute('transform') !== to) a.setAttribute('transform', to) })
    }
  }
  const stopParts = effect(() => { frame.value; controls.value; run.value; for (const id of drawings.keys()) paint(id) })
  const stopWires = effect(() => {
    const now = run.value === 'running' && dotsOn.value ? frame.value?.wires ?? {} : {}, r = routes.value, next = new Map<string, number>(), lines = new Map<number, string>()
    for (const id in now) { const route = r.get(id), speed = route ? groupSpeed(dotSpeed(now[id]), speeds.get(id)) : 0; if (!speed) continue; next.set(id, speed); lines.set(speed, (lines.get(speed) ?? '') + route!.d) }
    speeds = next
    if (still.matches) { for (const k of [...groups.keys()]) drop(k); return point(r) }
    for (const k of [...groups.keys()]) if (!lines.has(k)) drop(k)
    for (const [k, d] of lines) {
      const f = groups.get(k)
      if (!f) groups.set(k, { out: under.appendChild(made('ed-dot-out', d)), dot: over.appendChild(made('ed-dot', d)), at: 0, d })
      else if (f.d !== d) { f.d = d; f.out.setAttribute('d', d); f.dot.setAttribute('d', d) }
    }
    if (groups.size && !raf) { then = performance.now(); raf = requestAnimationFrame(tick) }
  })
  return () => { stopParts(); stopWires(); cancelAnimationFrame(raf); under.remove(); over.remove() }
}
