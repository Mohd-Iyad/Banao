// Where the 3D view is looking from. Table coordinates as in the wiring view: x to the right, y towards the viewer, h up. 1 = one hole.
export type Spot = [x: number, y: number, h: number]
/** x, y: the point on the table in the middle of the picture. turn: degrees round to the left. tilt: degrees above the table. k: pixels per hole. */
export interface Look { x: number; y: number; turn: number; tilt: number; k: number }

export const OPENING = { turn: 20, tilt: 55 }
/** Never below the table edge, never quite straight down (the picture would spin) */
export const TILT = { min: 18, max: 89 }
const rad = (d: number) => d * Math.PI / 180

/** Unit steps on the screen and into it, each as [x, y, h] */
export function axes({ turn, tilt }: Pick<Look, 'turn' | 'tilt'>) {
  const a = rad(turn), e = rad(tilt), s = Math.sin(a), c = Math.cos(a)
  return { right: [c, s, 0] as Spot, up: [Math.sin(e) * s, -Math.sin(e) * c, Math.cos(e)] as Spot, into: [Math.cos(e) * s, -Math.cos(e) * c, -Math.sin(e)] as Spot }
}
const dot = (a: Spot, b: Spot) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

/** Table point -> pixels from the top left of a picture w by h */
export function toScreen(p: Spot, look: Look, w: number, h: number): [number, number] {
  const { right, up } = axes(look), d: Spot = [p[0] - look.x, p[1] - look.y, p[2]]
  return [w / 2 + dot(d, right) * look.k, h / 2 - dot(d, up) * look.k]
}
/** Pixels -> the table point at height `height` under them */
export function toTable(px: number, py: number, look: Look, w: number, h: number, height = 0): [number, number] {
  const { right, up, into } = axes(look), u = (px - w / 2) / look.k, v = (h / 2 - py) / look.k
  const from: Spot = [look.x + right[0] * u + up[0] * v, look.y + right[1] * u + up[1] * v, up[2] * v], t = (height - from[2]) / into[2]
  return [from[0] + into[0] * t, from[1] + into[1] * t]
}

/** The look from this direction that shows all the points, with room at the edges */
export function fit(points: Spot[], w: number, h: number, dir: Pick<Look, 'turn' | 'tilt'> = OPENING, room = { x: 40, top: 64, bottom: 56 }): Look {
  if (!points.length || !w || !h) return { x: 15, y: 25, ...dir, k: 12 }
  const { right, up } = axes(dir), u = points.map(p => dot(p, right)), v = points.map(p => dot(p, up))
  const u0 = Math.min(...u), u1 = Math.max(...u), v0 = Math.min(...v), v1 = Math.max(...v)
  const k = Math.min(48, Math.max(50, w - 2 * room.x) / Math.max(4, u1 - u0), Math.max(50, h - room.top - room.bottom) / Math.max(4, v1 - v0))
  const flat: Look = { x: 0, y: 0, ...dir, k }, um = (u0 + u1) / 2, vm = (v0 + v1) / 2 + (room.top - room.bottom) / 2 / k
  const [x, y] = toTable(w / 2 + um * k, h / 2 - vm * k, flat, w, h); return { ...flat, x, y }
}

export interface Limits { x0: number; y0: number; x1: number; y1: number; k: number }
/** Keeps the circuit in reach: the middle of the picture stays over it, and zoom stays useful */
export const hold = (l: Look, m: Limits): Look => ({
  x: Math.min(m.x1, Math.max(m.x0, l.x)), y: Math.min(m.y1, Math.max(m.y0, l.y)), turn: ((l.turn + 180) % 360 + 360) % 360 - 180,
  tilt: Math.min(TILT.max, Math.max(TILT.min, l.tilt)), k: Math.min(Math.max(60, m.k * 6), Math.max(m.k * .5, l.k)),
})
/** Zoom so that the table point under the pointer stays under it */
export function zoomAt(l: Look, by: number, px: number, py: number, w: number, h: number, m: Limits): Look {
  const next = hold({ ...l, k: l.k * by }, m), a = toTable(px, py, l, w, h), b = toTable(px, py, next, w, h)
  return hold({ ...next, x: next.x + a[0] - b[0], y: next.y + a[1] - b[1] }, m)
}
export const pan = (l: Look, dx: number, dy: number, w: number, h: number, m: Limits): Look => {
  const a = toTable(w / 2, h / 2, l, w, h), b = toTable(w / 2 + dx, h / 2 + dy, l, w, h); return hold({ ...l, x: l.x + a[0] - b[0], y: l.y + a[1] - b[1] }, m)
}
/** Part of the way from one look to another, the short way round */
export const between = (a: Look, b: Look, t: number): Look => {
  const mix = (p: number, q: number) => p + (q - p) * t, round = ((b.turn - a.turn + 540) % 360) - 180
  return { x: mix(a.x, b.x), y: mix(a.y, b.y), turn: a.turn + round * t, tilt: mix(a.tilt, b.tilt), k: a.k * (b.k / a.k) ** t }
}
