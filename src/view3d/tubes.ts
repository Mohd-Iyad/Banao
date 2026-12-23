// Wires and legs: round tubes along a path. Plain arrays, so this runs anywhere.
import type { Pt } from '../model/types'
import type { Spot } from './camera'

/** Shading kinds, as in the model files: see tools/blender/kit.py */
export const KIND = { lit: 0, dark: 1 } as const
export interface Tube { path: Spot[]; /** One radius, or one for each point */ r: number | number[]; color: string; dark?: boolean; item: number; sides?: number }
export interface Mesh { position: Float32Array; normal: Float32Array; color: Uint8Array; index: Uint32Array }

const sub = (a: Spot, b: Spot): Spot => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const unit = (a: Spot): Spot => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }
const cross = (a: Spot, b: Spot): Spot => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const dot = (a: Spot, b: Spot) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

/** All the tubes as one mesh, in the renderer's axes: x, up, towards the viewer */
export function mesh(tubes: Tube[]): Mesh {
  const position: number[] = [], normal: number[] = [], color: number[] = [], index: number[] = []
  for (const { path, r, color: hex, dark, item, sides = 7 } of tubes) {
    const n = path.length, rgba = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)).concat((dark ? KIND.dark : KIND.lit) << 6 | item)
    let u: Spot = [1, 0, 0]
    const start = position.length / 3
    path.forEach((p, i) => {
      const t = unit(sub(path[Math.min(i + 1, n - 1)], path[Math.max(i - 1, 0)]))
      if (!i && Math.abs(t[0]) > .9) u = [0, 1, 0]
      const d = dot(u, t); u = unit([u[0] - t[0] * d, u[1] - t[1] * d, u[2] - t[2] * d]); const v = cross(t, u), q = typeof r === 'number' ? r : r[i]
      for (let s = 0; s < sides; s++) {
        const a = s / sides * 2 * Math.PI, c = Math.cos(a), w = Math.sin(a), x = u[0] * c + v[0] * w, y = u[1] * c + v[1] * w, h = u[2] * c + v[2] * w
        position.push(p[0] + x * q, p[2] + h * q, p[1] + y * q); normal.push(x, h, y); color.push(...rgba)
        if (i) { const a0 = start + (i - 1) * sides + s, a1 = start + (i - 1) * sides + (s + 1) % sides, b0 = a0 + sides, b1 = a1 + sides; index.push(a0, b1, a1, a0, b0, b1) }
      }
    })
  }
  return { position: new Float32Array(position), normal: new Float32Array(normal), color: new Uint8Array(color), index: new Uint32Array(index) }
}

/** Radius of a wire, and how tall the plug sleeve is, in holes */
export const WIRE = { r: .36, sleeve: .95 }

/** A wire with a sleeve and a metal pin at both ends */
export function wireTubes(path: Spot[], color: string, dark: boolean): Tube[] {
  const s = path[0], e = path[path.length - 1], r = WIRE.r, sleeve = (p: Spot): Tube => {
    const h = p[2] - WIRE.sleeve; return { path: [.06, .16, .8, .98].map(q => [p[0], p[1], h + q] as Spot), r: [r + .02, r + .12, r + .12, r], color, dark, item: 1, sides: 8 }
  }
  return [{ path, r, color, dark, item: 1 }, sleeve(s), sleeve(e)]
}

/** The metal lead of a resistor and friends: out of one hole, straight through the body at height h, into the other */
export function leadPath(span: number, h: number, deep: number): Spot[] {
  const r = Math.min(.45, span * .3, h * .5), turn = (x: number, way: number): Spot[] => [[x, 0, h - r], [x + way * r * .3, 0, h - r * .3], [x + way * r, 0, h]]
  return [[0, 0, -deep], ...turn(0, 1), ...turn(span, -1).reverse(), [span, 0, -deep]]
}
