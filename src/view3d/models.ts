// The model files, by part type. Each is downloaded once and kept, so the 3D view opens at once next time and works without internet.
import { type BufferGeometry, Mesh, Quaternion, Vector3 } from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { PARTS } from '../parts'
import type { Spot } from './camera'

/** Metres in the files, hole spacings here */
const HOLE = .00254
export interface Piece { name: string; geometry: BufferGeometry; /** What it turns around */ pivot: Vector3; offset: Vector3; scale: Vector3; turn: Quaternion }
export interface Extras { glow?: Record<string, string | number[]>; stretch?: { width: number; middle: Spot } }
export interface Model { pieces: Piece[]; pins: Map<string, Spot>; extras: Extras; /** Highest point, in holes */ top: number }

const cache = new Map<string, Promise<Model>>(), ready = new Map<string, Model>()
let loader: GLTFLoader | null = null

async function fetchModel(type: string, data?: ArrayBuffer): Promise<Model> {
  loader ??= new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const root = (await (data ? loader.parseAsync(data, '') : loader.loadAsync(`${import.meta.env.BASE_URL}models/${type}.glb`))).scene.children[0], pieces: Piece[] = [], pins = new Map<string, Spot>(), size = 1 / HOLE; let top = 0
  for (const node of root.children) {
    const name = String(node.userData.name ?? node.name), at = node.position.clone().multiplyScalar(size)
    if (name.startsWith('pin_')) { pins.set(name.slice(4), [at.x, at.z, at.y]); continue }
    const m = node.children[0] as Mesh; if (!m?.isMesh) continue
    m.geometry.computeBoundingBox(); m.geometry.computeBoundingSphere()
    pieces.push({ name, geometry: m.geometry, pivot: at, offset: m.position.clone().multiplyScalar(size), scale: m.scale.clone().multiplyScalar(size), turn: m.quaternion.clone() })
    top = Math.max(top, at.y + (m.position.y + m.geometry.boundingBox!.max.y * m.scale.y) * size)
  }
  return { pieces, pins, extras: root.userData as Extras, top }
}
/** `data`: the file itself, if it is already here */
export function load(type: string, data?: ArrayBuffer): Promise<Model> {
  let p = cache.get(type)
  if (!p) { p = fetchModel(type, data); cache.set(type, p); p.then(m => ready.set(type, m), () => cache.delete(type)) }
  return p
}
/** The model if it has already arrived */
export const got = (type: string) => ready.get(type)
/** Gets these models before they are needed. Any other model comes when its part is first drawn. */
export const loadModels = (types: Iterable<string>) => Promise.all([...types].filter(t => t in PARTS).map(t => load(t)))
