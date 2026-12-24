// Measures real distances between wires and the triangles of the models, without the map that the router uses
import { existsSync, readFileSync } from 'node:fs'
import { type Mesh, Scene, Triangle, Vector3 } from 'three'
import type { Project } from '../../src/model/types'
import { Circuit } from '../../src/view3d/circuit'
import type { Spot } from '../../src/view3d/camera'
import { fileOf, load } from '../../src/view3d/models'
import type { Stage } from '../../src/view3d/stage'
import { WIRE } from '../../src/view3d/tubes'

const paint = () => ({ uniforms: Object.fromEntries(['uTint', 'uLit', 'uBurn', 'uId'].map(k => [k, { value: { set() {} } }])), dispose() {} })
export async function build(p: Project) {
  for (const t of new Set(p.parts.map(x => x.type))) if (existsSync(`public/models/${fileOf(t)}.glb`)) { const b = readFileSync(`public/models/${fileOf(t)}.glb`); await load(t, b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer) }
  const scene = new Scene(), c = new Circuit({ scene, paint, shadowsOld: false } as unknown as Stage); c.sync(p)
  scene.updateMatrixWorld(true); const tris: { part: string; t: [Vector3, Vector3, Vector3] }[] = [], paths: Spot[][] = []
  scene.traverse(o => {
    const m = o as Mesh; if (!m.isMesh) return; if (m.userData.path) { paths.push(m.userData.path); return }
    let part = '', up: typeof o.parent = o; for (; up; up = up.parent) part ||= up.userData.part ?? ''
    const at = m.geometry.getAttribute('position'), ix = m.geometry.index!, v = (i: number) => new Vector3().fromBufferAttribute(at, ix.getX(i)).applyMatrix4(m.matrixWorld)
    for (let i = 0; i < ix.count; i += 3) tris.push({ part, t: [v(i), v(i + 1), v(i + 2)] })
  })
  return { paths, tris }
}
const fine = (p: Spot[]) => p.flatMap((q, i) => { if (!i) return [q]; const a = p[i - 1], n = Math.max(1, Math.ceil(Math.hypot(q[0] - a[0], q[1] - a[1], q[2] - a[2]) / .15)); return Array.from({ length: n }, (_, k) => a.map((v, j) => v + (q[j] - v) * (k + 1) / n) as Spot) })
const gap = (a: Spot, b: Spot) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
const near = new Vector3(), tri = new Triangle()
/** Deepest contact of each pair, in holes: how far one is inside the other */
export function clashes({ paths, tris }: { paths: Spot[][]; tris: { part: string; t: [Vector3, Vector3, Vector3] }[] }, own = .4) {
  const lines = paths.map(fine), out: { what: string; deep: number; at: number[] }[] = [], grid = new Map<string, typeof tris>(), S = 1
  for (const t of tris) { const xs = t.t.map(v => v.x), ys = t.t.map(v => v.z); for (let x = Math.floor((Math.min(...xs) - .4) / S); x <= Math.floor((Math.max(...xs) + .4) / S); x++) for (let y = Math.floor((Math.min(...ys) - .4) / S); y <= Math.floor((Math.max(...ys) + .4) / S); y++) { const k = x + ' ' + y; const g = grid.get(k); if (g) g.push(t); else grid.set(k, [t]) } }
  lines.forEach((l, i) => {
    const s = l[0], e = l[l.length - 1], worst = new Map<string, { deep: number; at: number[] }>()
    // Just above its own pin a wire is as near to the socket as it must be
    for (const q of l) { if (Math.hypot(q[0] - s[0], q[1] - s[1]) < own || Math.hypot(q[0] - e[0], q[1] - e[1]) < own) continue
      const v = new Vector3(q[0], q[2], q[1]); for (const t of grid.get(Math.floor(q[0] / S) + ' ' + Math.floor(q[1] / S)) ?? []) { tri.set(...t.t); tri.closestPointToPoint(v, near); const deep = WIRE.r - near.distanceTo(v); if (deep > (worst.get(t.part)?.deep ?? .04)) worst.set(t.part, { deep, at: q.map(n => +n.toFixed(1)) }) } }
    for (const [part, w] of worst) out.push({ what: `wire ${i} in ${part}`, ...w })
    for (let j = 0; j < i; j++) { const o = lines[j], pins = [o[0], o[o.length - 1]]; if (pins.some(p => gap(p, s) < .5 || gap(p, e) < .5)) continue
      let deep = .04, at: number[] | null = null; for (const q of l) for (const r of o) { if (Math.abs(q[0] - r[0]) > .72) continue; const d = 2 * WIRE.r - gap(q, r); if (d > deep) { deep = d; at = q.map(n => +n.toFixed(1)) } }
      if (at) out.push({ what: `wire ${i} in wire ${j}`, deep, at }) }
  })
  return out
}
