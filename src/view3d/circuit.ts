// The project as 3D things. sync() changes only what is different from last time.
import { BufferAttribute, BufferGeometry, Group, type Intersection, Mesh, type Object3D, type Raycaster, Vector3 } from 'three'
import { type Place, placeOf, refPos, turn } from '../model/geometry'
import { type Part, type Project, type Ref, partOf, splitRef, type Wire, type WireColor } from '../model/types'
import type { PartDef, PartState } from '../parts/def'
import { PARTS } from '../parts'
import { METAL } from '../parts/palette'
import type { Spot } from './camera'
import { LOOKS, type Puppet, type Stroke } from './looks'
import { printed } from './looks'
import { got, type Model } from './models'
import { type Glow, type Paint, rgb, type Stage } from './stage'
import { propsOf, same, stateOf } from './state'
import { leadPath, mesh as tubeMesh, type Tube, wireTubes } from './tubes'
import { type Ask, Heights, waysOf } from './ways'

export const WIRE_COLOR: Record<WireColor, string> = { black: '#2B3040', red: '#BA3627', orange: '#E57800', yellow: '#FBDC79', green: '#21886E', blue: '#7FACFE', violet: '#8865A0', white: '#FFFFFF' }
/** Legs reach this far into a hole. A part that is not plugged in stands on them. */
const LEG = .6
/** Pieces that turn while the circuit runs */
const SWEEPS = ['state_horn', 'state_shaft']
const defOf = (type: string): PartDef | undefined => Object.hasOwn(PARTS, type) ? PARTS[type] : undefined
const number = (s: string) => { let n = 7; for (const c of s) n = (n * 31 + c.charCodeAt(0)) % 9973; return n }

function geometry(tubes: Tube[]) {
  const m = tubeMesh(tubes), g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(m.position, 3)); g.setAttribute('normal', new BufferAttribute(m.normal, 3)); g.setAttribute('color', new BufferAttribute(m.color, 4, true)); g.setIndex(new BufferAttribute(m.index, 1))
  return g
}

/** How high the ground under a part is: the top of the breadboard it is plugged into, or the table */
export function floorOf(p: Project, part: Part): number {
  const def = defOf(part.type); if (!def || def.mount === 'base') return 0
  for (const hole of Object.values(part.leads ?? {})) { const h = heightOf(p, hole); if (h !== null) return h }
  return LEG
}
/** How high a pin or hole is, where a wire plugs in */
function heightOf(p: Project, r: Ref): number | null {
  const [id, pin] = splitRef(r), part = partOf(p, id), def = part && defOf(part.type); if (!part || !def) return null
  const lead = part.leads?.[pin]; if (def.mount !== 'base' && lead && splitRef(lead)[0] !== id) return heightOf(p, lead)
  return floorOf(p, part) + (got(part.type)?.pins.get(pin)?.[2] ?? 0)
}
export const spotOf = (p: Project, r: Ref): Spot | null => { const at = refPos(p, PARTS, r); return at && [at[0], at[1], heightOf(p, r) ?? 0] }

class PartView implements Puppet {
  readonly group = new Group()
  private inner = new Group()
  private pieces = new Map<string, Object3D>(); private paints = new Map<string, Paint>(); private rest = new Map<string, number>(); private home = new Map<string, Vector3>()
  private lead?: Mesh; private screen?: Mesh; private drawn = ''; private last?: PartState; private key = ''
  glows: { at: Vector3; size: number; color: Vector3; amount: number }[] = []
  constructor(readonly id: string, readonly type: string, readonly def: PartDef, readonly model: Model, private stage: Stage) {
    const n = number(id)
    for (const p of model.pieces) {
      const g = new Group(), paint = stage.paint(n), m = new Mesh(p.geometry, paint)
      m.position.copy(p.offset); m.scale.copy(p.scale); m.quaternion.copy(p.turn); g.position.copy(p.pivot); g.add(m); g.name = p.name; this.inner.add(g)
      this.pieces.set(p.name, g); this.paints.set(p.name, paint); this.rest.set(p.name, p.pivot.y); this.home.set(p.name, p.pivot.clone())
    }
    this.inner.position.set(-def.anchor[0], 0, -def.anchor[1]); this.group.add(this.inner); this.group.userData.part = id
  }
  /** True if it moved */
  place(pl: Place, floor: number): boolean {
    const key = `${pl.x} ${pl.y} ${pl.deg} ${pl.span} ${floor}`; if (key === this.key) return false; this.key = key
    this.group.position.set(pl.x, floor, pl.y); this.group.rotation.y = -pl.deg * Math.PI / 180
    const s = this.model.extras.stretch
    if (s && pl.span !== undefined) {
      // The body sits in the middle and gets smaller when the ends are close together, as in the 2D drawing
      const size = Math.max(.42, Math.min(1, (pl.span * 10 - 6) / s.width)), [x, y, h] = s.middle.map(v => v / 10)
      this.inner.scale.setScalar(size); this.inner.position.set(pl.span / 2 - x * size, h - h * size, -y * size)
      this.lead?.geometry.dispose(); const g = geometry([{ path: leadPath(pl.span, h, LEG), r: .13, color: METAL[0], item: 60, sides: 6 }])
      if (this.lead) this.lead.geometry = g; else { this.lead = new Mesh(g, this.stage.paint(number(this.id))); this.group.add(this.lead) }
    }
    return true
  }
  /** True if anything looks different */
  live(state: PartState, part: Part, force: boolean): boolean {
    if (!force && same(this.last, state)) return false
    this.last = state; this.glows = []; this.group.updateMatrixWorld()
    for (const [, p] of this.paints) p.uniforms.uBurn.value = state.broken ? 1 : 0
    if (this.lead) (this.lead.material as Paint).uniforms.uBurn.value = state.broken ? .4 : 0
    if (this.def.body?.print && !this.drawn) this.strokes([printed(this.def.body.print, this.def.pins.length)])
    LOOKS[this.type]?.(this, state, propsOf(part, this.def)); return true
  }
  turn(piece: string, degrees: number) { const o = this.pieces.get(piece); if (o) o.rotation.y = -degrees * Math.PI / 180 }
  sink(piece: string, by: number) { const o = this.pieces.get(piece); if (o) o.position.y = this.rest.get(piece)! - by }
  slide(piece: string, by: number, down = 0) { const o = this.pieces.get(piece), h = this.home.get(piece); if (o && h) { o.position.x = h.x + by / 10; o.position.z = h.z + down / 10 } }
  show(piece: string, on: boolean) { const o = this.pieces.get(piece); if (o) o.visible = on }
  tint(piece: string, color: string) { const c = rgb(color); this.paints.get(piece)?.uniforms.uTint.value.set(c.x, c.y, c.z, 1) }
  light(piece: string, color: string | Vector3, amount: number) { const c = typeof color === 'string' ? rgb(color) : color; this.paints.get(piece)?.uniforms.uLit.value.set(c.x, c.y, c.z, amount) }
  glow(at: number[] | string, color: string | Vector3, amount: number) {
    if (amount < .02) return
    const spot = typeof at === 'string' ? this.pieces.get(at)?.position.clone() : new Vector3(at[0] / 10, at[2] / 10, at[1] / 10); if (!spot) return
    this.glows.push({ at: this.inner.localToWorld(spot), size: typeof at === 'string' ? 1.4 : 2.9, color: typeof color === 'string' ? rgb(color) : color, amount: Math.min(1, amount) })
  }
  strokes(lines: Stroke[]) {
    const key = JSON.stringify(lines), host = this.pieces.get('state_display'); if (key === this.drawn || !host) return; this.drawn = key
    // The same item number as the display under it, so no ink line goes round each stroke
    const paint = (host.children[0] as Mesh).geometry.getAttribute('color'), item = Math.round(paint.getW(0) * 255) & 63
    const position: number[] = [], color: number[] = [], index: number[] = []
    for (const l of lines) for (const [, a, b, way, len] of l.d.matchAll(/M(\S+) ([\d.]+)([hv])([\d.]+)/g)) {
      const s = l.size ?? 3.2, x = +a - s / 2, y = +b - s / 2, w = way === 'h' ? +len + s : s, h = way === 'v' ? +len + s : s, n = position.length / 3
      for (const [px, py] of [[x, y], [x + w, y], [x + w, y + h], [x, y + h]]) { position.push(px / 10 - host.position.x, .03, py / 10 - host.position.z); color.push(...[1, 3, 5].map(i => parseInt(l.color.slice(i, i + 2), 16)), 2 << 6 | item) }
      index.push(n, n + 2, n + 1, n, n + 3, n + 2)
    }
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(position), 3)); g.setAttribute('color', new BufferAttribute(new Uint8Array(color), 4, true)); g.setIndex(index)
    g.setAttribute('normal', new BufferAttribute(new Float32Array(position.map((_, i) => i % 3 === 1 ? 1 : 0)), 3))
    if (this.screen) { this.screen.geometry.dispose(); this.screen.geometry = g } else { this.screen = new Mesh(g, this.stage.paint(number(this.id))); host.add(this.screen) }
  }
  /** Presses the shape of this part into the map that the wires use. An arm or fan takes the whole circle it can turn in. */
  press(map: Heights) {
    this.group.updateMatrixWorld(true); const v = new Vector3()
    this.group.traverse(o => {
      if (!(o as Mesh).isMesh || o === this.screen) return
      const m = o as Mesh, at = m.geometry.getAttribute('position'), index = m.geometry.index, n = index ? index.count : at.count, turns = SWEEPS.includes(m.parent?.name ?? '') && (this.type === 'servo' || this.type === 'nema' || this.type === 'motor')
      const spot = Array.from({ length: at.count }, (_, i): Spot => { v.fromBufferAttribute(at, i).applyMatrix4(m.matrixWorld); return [v.x, v.z, v.y] })
      if (turns) { const c = new Vector3().setFromMatrixPosition(m.parent!.matrixWorld), r = Math.max(...spot.map(q => Math.hypot(q[0] - c.x, q[1] - c.z))), h = Math.max(...spot.map(q => q[2])), rim = (k: number): Spot => [c.x + r * Math.cos(k * Math.PI / 8), c.z + r * Math.sin(k * Math.PI / 8), h]; for (let k = 0; k < 16; k++) map.triangle([c.x, c.z, h], rim(k), rim(k + 1)) }
      else for (let i = 0; i < n; i += 3) { const [a, b, c] = [0, 1, 2].map(k => spot[index ? index.getX(i + k) : i + k]); map.triangle(a, b, c) }
    })
  }
  free() { this.group.removeFromParent(); this.lead?.geometry.dispose(); this.screen?.geometry.dispose(); for (const m of [...this.paints.values(), this.lead?.material, this.screen?.material]) (m as Paint | undefined)?.dispose() }
}

export interface Box { x0: number; y0: number; x1: number; y1: number; top: number }

export class Circuit {
  private laid = ''; private parts = new Map<string, PartView>(); private wires = new Map<string, { mesh: Mesh; key: string }>()
  box: Box = { x0: 0, y0: 0, x1: 30, y1: 45, top: 4 }
  /** Outer points of everything, for fitting the picture */
  points: Spot[] = []
  constructor(private stage: Stage) {}

  /** Returns the kinds of part whose model has not arrived yet */
  sync(p: Project): string[] {
    const missing = new Set<string>(), live = new Set<string>(); let moved = false
    this.points = []
    for (const part of p.parts) {
      const def = defOf(part.type); if (!def) continue
      const model = got(part.type); if (!model) { missing.add(part.type); continue }
      live.add(part.id); let v = this.parts.get(part.id)
      if (v && v.type !== part.type) { v.free(); v = undefined }
      if (!v) { v = new PartView(part.id, part.type, def, model, this.stage); this.parts.set(part.id, v); this.stage.scene.add(v.group); moved = true }
      const pl = placeOf(p, PARTS, part), floor = floorOf(p, part); moved = v.place(pl, floor) || moved; v.live(stateOf(part, def), part, true)
      const [w, h] = def.size, [ax, ay] = def.anchor, y0 = def.mount === 'stretch' ? -1 : -ay, corners = def.mount === 'stretch' ? [[0, y0], [pl.span!, y0], [0, 1], [pl.span!, 1]] : [[-ax, y0], [w - ax, y0], [-ax, h - ay], [w - ax, h - ay]]
      for (const c of corners) { const [x, y] = turn([c[0], c[1]], pl.deg); this.points.push([pl.x + x, pl.y + y, 0], [pl.x + x, pl.y + y, floor + model.top]) }
    }
    for (const [id, v] of this.parts) if (!live.has(id)) { v.free(); this.parts.delete(id); moved = true }
    const kept = new Set<string>()
    // The ways depend on each other and on the parts, so they are all found again, but only when something has changed its place
    const asks = p.wires.map((w): Ask | null => { const a = spotOf(p, w.from), b = spotOf(p, w.to); return a && b && { a, b, bends: w.bends } }), laid = JSON.stringify([asks, p.wires.map(w => [w.id, w.color])])
    if (moved || laid !== this.laid) {
      this.laid = laid; const all = [...this.points, ...asks.flatMap(q => q ? [q.a, q.b, ...q.bends] : [])], xs = all.map(q => q[0]), ys = all.map(q => q[1])
      const map = new Heights({ x0: Math.min(0, ...xs), y0: Math.min(0, ...ys), x1: Math.max(0, ...xs), y1: Math.max(0, ...ys) }); for (const v of this.parts.values()) v.press(map); map.settle()
      waysOf(map, asks).forEach((path, i) => { if (this.wire(p.wires[i], path)) moved = true })
    }
    for (const w of p.wires) { const mine = this.wires.get(w.id); if (mine) { kept.add(w.id); for (const q of mine.mesh.userData.path as Spot[]) this.points.push(q) } }
    for (const [id, w] of this.wires) if (!kept.has(id)) { this.drop(w.mesh); this.wires.delete(id); moved = true }
    const xs = this.points.map(q => q[0]), ys = this.points.map(q => q[1])
    if (xs.length) this.box = { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys), top: Math.max(...this.points.map(q => q[2])) + 2 }
    if (moved) this.stage.shadowsOld = true
    return [...missing]
  }
  private drop(m: Mesh) { m.removeFromParent(); m.geometry.dispose(); (m.material as Paint).dispose() }
  private wire(w: Wire, path: Spot[] | null): boolean {
    const old = this.wires.get(w.id), key = JSON.stringify([path, w.color]); if (old?.key === key) return false
    if (old) { this.drop(old.mesh); this.wires.delete(w.id) }
    if (!path) return !!old
    const m = new Mesh(geometry(wireTubes(path, WIRE_COLOR[w.color], w.color === 'black')), this.stage.paint(number(w.id) + 3)); m.userData.path = path
    this.stage.scene.add(m); this.wires.set(w.id, { mesh: m, key }); return true
  }

  /** New state from the simulation or the controls. True if the picture must be drawn again. */
  live(p: Project): boolean {
    let changed = false
    for (const part of p.parts) {
      const v = this.parts.get(part.id); if (!v || !v.live(stateOf(part, v.def), part, false)) continue
      changed = true; if (['servo', 'button', 'switch'].includes(part.type)) this.stage.shadowsOld = true
    }
    return changed
  }
  glows(): Glow[] { return [...this.parts.values()].flatMap(v => v.glows) }
  /** The part under the pointer */
  hit(ray: Raycaster): { id: string; at: Vector3 } | null {
    const hits: Intersection[] = ray.intersectObjects([...this.parts.values()].map(v => v.group), true)
    for (const h of hits) { let o: Object3D | null = h.object, seen = true, id = ''; for (; o; o = o.parent) { seen &&= o.visible; id ||= o.userData.part ?? '' } if (seen && id) return { id, at: h.point } }
    return null
  }
  /** A control of this part near a table point, with the height it is at */
  grabAt(p: Project, id: string, at: Vector3) {
    const part = partOf(p, id), v = this.parts.get(id); if (!part || !v?.def.grab) return null
    const pl = placeOf(p, PARTS, part), [x, y] = turn([at.x - pl.x, at.z - pl.y], -pl.deg)
    for (const g of v.def.grab) if (Math.hypot(x + v.def.anchor[0] - g.at[0], y + v.def.anchor[1] - g.at[1]) <= g.r * 1.15) {
      const d = turn([g.at[0] - v.def.anchor[0], g.at[1] - v.def.anchor[1]], pl.deg); return { grab: g, x: pl.x + d[0], y: pl.y + d[1], height: at.y, deg: pl.deg }
    }
    return null
  }
}
