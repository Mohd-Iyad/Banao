// A still picture of a whole circuit, as vector lines. For the gallery and for paper.
import { useMemo } from 'preact/hooks'
import { routeAll } from '../editor/route'
import { around, boxOf, defOf, joinBoxes, UNKNOWN } from '../editor/shape'
import { dist, placeOf } from '../model/geometry'
import type { Part, Project, Pt } from '../model/types'
import { PARTS } from '../parts'

const X = (n: number) => Math.round(n * 100) / 10
function place(p: Project, part: Part) {
  const pl = placeOf(p, PARTS, part), d = defOf(PARTS, part), [ax, ay] = !d || d.mount === 'stretch' ? [0, 0] : d.anchor
  const html = d ? d.draw({ ...Object.fromEntries(d.props.map(x => [x.id, x.default])), ...part.props }, pl.span) : `<rect width="${UNKNOWN[0] * 10}" height="${UNKNOWN[1] * 10}" rx="4" fill="none" stroke="#847353" stroke-width="1.5" />`
  return { html, at: `translate(${X(pl.x)} ${X(pl.y)}) rotate(${Math.round(pl.deg * 100) / 100}) translate(${-X(ax)} ${-X(ay)})` }
}
/** Where a number fits on a wire: on its longest straight piece, away from numbers that are already there */
function spot(pts: Pt[], used: Pt[]): Pt {
  const all: { at: Pt; len: number }[] = []
  for (let i = 1; i < pts.length; i++) { const [a, b] = [pts[i - 1], pts[i]], len = dist(a, b); for (const k of [0.5, 0.35, 0.65, 0.2, 0.8]) all.push({ at: [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k], len: len - Math.abs(k - 0.5) }) }
  const room = (at: Pt) => Math.min(2.4, ...used.map(u => dist(u, at)))
  return all.sort((x, y) => room(y.at) - room(x.at) || y.len - x.len)[0].at
}

export function Drawing({ project: p, numbers, label }: { project: Project; /** wire id -> its number in the list */ numbers?: Map<string, number>; label?: string }) {
  const pic = useMemo(() => {
    const routes = routeAll(p, PARTS), base = (x: Part) => { const d = defOf(PARTS, x); return !d || d.mount === 'base' ? 0 : 1 }
    const wires = p.wires.flatMap(w => { const r = routes.get(w.id); return r ? [{ w, r }] : [] }), box = joinBoxes([...p.parts.map(x => boxOf(p, PARTS, x)), ...wires.map(({ r }) => around(r.pts)!)]) ?? { x0: 0, y0: 0, x1: 10, y1: 10 }
    const used: Pt[] = [], tags = numbers ? wires.map(({ w, r }) => { const at = spot(r.pts, used); used.push(at); return { n: numbers.get(w.id), at } }) : []
    return { parts: [...p.parts].sort((a, b) => base(a) - base(b)).map(x => ({ id: x.id, ...place(p, x) })), wires, tags, view: `${X(box.x0 - 1)} ${X(box.y0 - 1)} ${X(box.x1 - box.x0 + 2)} ${X(box.y1 - box.y0 + 2)}` }
  }, [p, numbers])
  return <svg class="ex-drawing" viewBox={pic.view} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : 'true'}>
    {pic.parts.map(x => <g key={x.id} transform={x.at} dangerouslySetInnerHTML={{ __html: x.html }} />)}
    <g fill="none" stroke-linecap="round" stroke-linejoin="round">{pic.wires.map(({ w, r }) => <g key={w.id}><path d={r.d} stroke="#141A2C" stroke-width="5.4" /><path d={r.d} stroke={`var(--w-${w.color})`} stroke-width="3" />
      {[r.pts[0], r.pts.at(-1)!].map((q, i) => <circle key={i} cx={X(q[0])} cy={X(q[1])} r="3.4" fill={`var(--w-${w.color})`} stroke="#141A2C" stroke-width="1.4" />)}</g>)}</g>
    {pic.tags.map(({ n, at }) => <g key={n} transform={`translate(${X(at[0])} ${X(at[1])})`}><circle r="8" fill="#FFFFFF" stroke="#141A2C" stroke-width="1.4" /><text y="3.6" text-anchor="middle" font-size="10" font-weight="700" fill="#141A2C">{n}</text></g>)}
  </svg>
}
