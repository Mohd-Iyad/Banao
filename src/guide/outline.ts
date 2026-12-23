// The line round a drawing: a part's own shape, legs included. It is worked out once for each look and kept, as one plain path that is sharp at every zoom and costs nothing to draw.
import type { Pt } from '../model/types'
import type { Box } from '../editor/shape'

/** `d` and `pts` are in drawing units, 10 per hole. `pts` are the corners of `d`. */
export interface Edge { d: string; pts: Pt[] }

/** The line keeps this far from the drawing. Gaps narrower than twice OFF + SHUT, such as between two legs, are closed. */
const OFF = 0.5, SHUT = 3, FINE = 0.08, MOST = 1400, KEEP = 300
type Pen = CanvasRenderingContext2D
let pen: Pen | null = null
const kept = new Map<string, Edge>()

/** Where a grid of ink (0 to 255) crosses one half, as closed loops. Holes go round the other way, so their area is negative. */
export function loops(ink: Uint8ClampedArray, w: number, h: number, step = 1, from = 0): Pt[][] {
  const at = (x: number, y: number) => ink[(y * w + x) * step + from], next = new Map<number, number>(), out: Pt[][] = []
  // Every edge between two neighbours has a number: across 2n, down 2n + 1. A line leaves each crossed edge exactly once, with the ink on its right.
  for (let y = 0; y < h - 1; y++) for (let x = 0; x < w - 1; x++) {
    const a = at(x, y) > 127, b = at(x + 1, y) > 127, c = at(x + 1, y + 1) > 127, d = at(x, y + 1) > 127; if (a === b && b === c && c === d) continue
    const n = y * w + x, top = 2 * n, left = top + 1, right = left + 2, low = top + 2 * w
    if (a && !b) next.set(top, c ? right : d ? low : left); if (b && !c) next.set(right, d ? low : a ? left : top)
    if (c && !d) next.set(low, a ? left : b ? top : right); if (d && !a) next.set(left, b ? top : c ? right : low)
  }
  const place = (e: number): Pt => { const n = e >> 1, x = n % w, y = (n - x) / w, p = at(x, y), q = e & 1 ? at(x, y + 1) : at(x + 1, y), s = (127.5 - p) / (q - p); return e & 1 ? [x, y + s] : [x + s, y] }
  while (next.size) {
    const loop: Pt[] = []; let e: number | undefined = next.keys().next().value
    while (e !== undefined && next.has(e)) { loop.push(place(e)); const n: number = next.get(e)!; next.delete(e); e = n }
    out.push(loop)
  }
  return out
}
export const area = (p: Pt[]) => p.reduce((sum, [x, y], i) => { const [u, v] = p[(i + 1) % p.length]; return sum + x * v - u * y }, 0) / 2

/** The same closed line with fewer corners, never further than `off` from the old one */
export function fewer(p: Pt[], off: number): Pt[] {
  if (p.length < 4) return p
  let far = 0, most = 0; p.forEach((q, i) => { const d = Math.hypot(q[0] - p[0][0], q[1] - p[0][1]); if (d > most) { most = d; far = i } })
  const ring = [...p, p[0]], keep = new Set([0, far]), todo = [[0, far], [far, p.length]]
  while (todo.length) {
    const [a, b] = todo.pop()!, [x, y] = ring[a], dx = ring[b][0] - x, dy = ring[b][1] - y, len = Math.hypot(dx, dy); let worst = off, m = -1
    for (let i = a + 1; i < b; i++) { const u = ring[i][0] - x, v = ring[i][1] - y, d = len ? Math.abs(u * dy - v * dx) / len : Math.hypot(u, v); if (d > worst) { worst = d; m = i } }
    if (m > 0) { keep.add(m); todo.push([a, m], [m, b]) }
  }
  return [...keep].sort((a, b) => a - b).map(i => p[i])
}

const val = (e: Element, k: string) => Number(e.getAttribute(k) ?? 0)
function shapeOf(e: Element): Path2D | null {
  const p = new Path2D()
  if (e.tagName === 'path') return new Path2D(e.getAttribute('d') ?? '')
  if (e.tagName === 'rect') { const w = val(e, 'width'), h = val(e, 'height'); p.roundRect(val(e, 'x'), val(e, 'y'), w, h, Math.min(val(e, 'rx'), w / 2, h / 2)); return p }
  if (e.tagName === 'circle') { p.arc(val(e, 'cx'), val(e, 'cy'), val(e, 'r'), 0, 7); return p }
  if (e.tagName === 'ellipse') { p.ellipse(val(e, 'cx'), val(e, 'cy'), val(e, 'rx'), val(e, 'ry'), 0, 0, 7); return p }
  return null
}
/** Everything that can be seen, a little fatter. What starts hidden (light, sound, scorch marks) does not count, whatever the part is doing now. */
function fatten(c: Pen, e: Element, more: number, pose: Pose) {
  for (const x of e.children) {
    const cls = x.getAttribute('class') ?? '', posed = pose[cls]
    if (x.getAttribute('opacity') === '0' && posed === undefined) continue
    c.save(); let size = 1
    if (posed) { const [deg, u, v] = posed; c.translate(u, v); c.rotate(deg * Math.PI / 180); c.translate(-u, -v) }
    else { const m = (x as SVGGraphicsElement).transform?.baseVal.consolidate()?.matrix; if (m) { c.transform(m.a, m.b, m.c, m.d, m.e, m.f); size = Math.hypot(m.a, m.b) || 1 } }
    const s = shapeOf(x), line = x.getAttribute('stroke'), fill = x.getAttribute('fill')
    if (s && (line && line !== 'none' || fill !== 'none')) { if (fill !== 'none') c.fill(s); c.lineWidth = (line && line !== 'none' ? val(x, 'stroke-width') || 1 : 0) + 2 * more / size; c.stroke(s) }
    if (x.children.length) fatten(c, x, more / size, pose)
    c.restore()
  }
}

/** Pieces that reach outside the body and turn: class, then degrees and the point they turn round */
export type Pose = Record<string, [deg: number, x: number, y: number]>
/** `box`: where the drawing is, in drawing units. The drawing may reach a little outside it. */
export function edgeOf(html: string, box: Box, pose: Pose = {}): Edge | null {
  const key = JSON.stringify(pose) + html, old = kept.get(key); if (old) return old
  pen ??= document.createElement('canvas').getContext('2d', { willReadFrequently: true }); if (!pen) return null
  const c = pen, room = 26, x0 = box.x0 - room, y0 = box.y0 - room, W = box.x1 - box.x0 + 2 * room, H = box.y1 - box.y0 + 2 * room, k = Math.min(3, MOST / Math.max(W, H)), w = Math.ceil(W * k), h = Math.ceil(H * k)
  const g = new DOMParser().parseFromString(`<svg xmlns="http://www.w3.org/2000/svg">${html}</svg>`, 'text/html').querySelector('svg'); if (!g) return null
  c.canvas.width = w; c.canvas.height = h; c.lineJoin = c.lineCap = 'round'; c.setTransform(k, 0, 0, k, -x0 * k, -y0 * k)
  const outer = () => loops(c.getImageData(0, 0, w, h).data, w, h, 4, 3).filter(p => area(p) > 9 * k * k).map(p => p.map(([x, y]): Pt => [(x + 0.5) / k + x0, (y + 0.5) / k + y0]))
  const draw = (all: Pt[][]) => all.map(p => `M${p.map(([x, y]) => `${x.toFixed(2)} ${y.toFixed(2)}`).join('L')}Z`).join('')
  // Fatter than needed, which closes narrow gaps and holes, then the extra is taken off again
  fatten(c, g, OFF + SHUT, pose); const fat = new Path2D(draw(outer()))
  c.clearRect(x0, y0, W, H); c.fill(fat); c.globalCompositeOperation = 'destination-out'; c.lineWidth = 2 * SHUT; c.stroke(fat); c.globalCompositeOperation = 'source-over'
  const lines = outer().map(p => fewer(p, FINE)), edge = { d: draw(lines), pts: lines.flat() }
  if (kept.size >= KEEP) kept.delete(kept.keys().next().value!)
  kept.set(key, edge); return edge
}
