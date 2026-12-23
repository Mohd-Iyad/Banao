// Changes about 30 times a second while running: glowing, turning, and dots on wires. Goes straight to the drawing, without rendering again.
import { effect } from '@preact/signals'
import { controls, frame, project, run } from '../app/store'
import { partOf } from '../model/types'
import type { PartState } from '../parts/def'
import { PARTS } from '../parts'
import { routes, showCurrent } from './state'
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
interface Flow { g: SVGGElement; paths: SVGPathElement[]; d: string; at: number; speed: number }
/** Keeps the dots in `layer` going. Returns how to stop. */
export function startLive(layer: SVGGElement) {
  const flows = new Map<string, Flow>(), still = matchMedia('(prefers-reduced-motion: reduce)'); let raf = 0, then = 0
  const clear = (id: string) => { flows.get(id)?.g.remove(); flows.delete(id) }
  const tick = (now: number) => {
    const dt = Math.min(0.1, (now - then) / 1000); then = now
    for (const f of flows.values()) { f.at = (f.at - f.speed * dt) % GAP; for (const q of f.paths) q.style.strokeDashoffset = f.at.toFixed(1) }
    raf = flows.size && !still.matches ? requestAnimationFrame(tick) : 0
  }
  const stopParts = effect(() => { frame.value; controls.value; run.value; for (const id of drawings.keys()) paint(id) })
  const stopWires = effect(() => {
    const now = run.value === 'running' && showCurrent.value ? frame.value?.wires ?? {} : {}, r = routes.value
    for (const id of [...flows.keys()]) if (!dotSpeed(now[id] ?? 0) || !r.has(id)) clear(id)
    for (const id in now) {
      const speed = dotSpeed(now[id]), route = r.get(id); if (!speed || !route) continue
      let f = flows.get(id)
      if (!f || f.d !== route.d || still.matches && Math.sign(f.speed) !== Math.sign(speed)) {
        clear(id); const g = document.createElementNS(NS, 'g'), paths: SVGPathElement[] = []
        if (still.matches) for (const share of [0.15, 0.4, 0.65, 0.9]) { const a = document.createElementNS(NS, 'path'); a.setAttribute('d', 'M-5 -5.4L6 0L-5 5.4z'); a.setAttribute('class', 'ed-arrow'); a.setAttribute('transform', arrow(route.pts, share, speed < 0)); g.append(a) }
        else for (const cls of ['ed-dot-out', 'ed-dot']) { const q = document.createElementNS(NS, 'path'); q.setAttribute('d', route.d); q.setAttribute('class', cls); g.append(q); paths.push(q) }
        layer.append(g); flows.set(id, f = { g, paths, d: route.d, at: f?.at ?? 0, speed })
      }
      f.speed = speed
    }
    if (flows.size && !raf && !still.matches) { then = performance.now(); raf = requestAnimationFrame(tick) }
  })
  return () => { stopParts(); stopWires(); cancelAnimationFrame(raf); for (const id of [...flows.keys()]) clear(id) }
}
