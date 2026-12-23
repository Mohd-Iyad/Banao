// Writes one compact GLB: 16-bit positions, 8-bit normals and colours, meshopt compression.
import { readFileSync, writeFileSync } from 'node:fs'
import { MeshoptEncoder } from 'meshoptimizer'

/** Goes up when names, units or colours in the files change meaning */
export const CONTRACT = 1
const bytes = s => { const b = Buffer.from(s, 'base64'); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) }

export async function pack(from, to) {
  await MeshoptEncoder.ready
  const raw = JSON.parse(readFileSync(from, 'utf8')), chunks = [], bufferViews = [], accessors = [], meshes = [], nodes = []
  let packed = 0, plain = 0, triangles = 0
  const view = (data, count, size, mode, extra = {}) => {
    const enc = MeshoptEncoder.encodeGltfBuffer(data, count, size, mode)
    const pad = (4 - enc.length % 4) % 4; plain += (4 - plain % 4) % 4
    bufferViews.push({ buffer: 1, byteOffset: plain, byteLength: data.length, ...(mode === 'ATTRIBUTES' ? { byteStride: size } : {}), ...extra,
      extensions: { EXT_meshopt_compression: { buffer: 0, byteOffset: packed, byteLength: enc.length, byteStride: size, count, mode } } })
    chunks.push(enc, new Uint8Array(pad)); packed += enc.length + pad; plain += data.length
    return bufferViews.length - 1
  }
  const add = a => accessors.push(a) - 1

  const root = { name: 'part_' + raw.type, children: [], extras: { part: raw.type, contract: CONTRACT, colours: 'srgb, alpha = shading kind and item number', ...raw.extras } }
  nodes.push(root)
  for (const n of raw.nodes) {
    const P = new Float32Array(bytes(n.position)), N = new Float32Array(bytes(n.normal)), C = new Uint8Array(bytes(n.color)), I = new Uint32Array(bytes(n.index))
    const [map, count] = MeshoptEncoder.reorderMesh(I, true, true)
    triangles += I.length / 3
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]
    for (let i = 0; i < P.length; i++) { lo[i % 3] = Math.min(lo[i % 3], P[i]); hi[i % 3] = Math.max(hi[i % 3], P[i]) }
    const mid = lo.map((v, i) => (v + hi[i]) / 2), half = Math.max(...lo.map((v, i) => (hi[i] - v) / 2), 1e-6)
    const pos = new Int16Array(count * 4), nor = new Int8Array(count * 4), col = new Uint8Array(count * 4), min = [32767, 32767, 32767], max = [-32767, -32767, -32767]
    for (let i = 0; i < map.length; i++) {
      const j = map[i]; if (j === 0xffffffff) continue
      for (let k = 0; k < 3; k++) {
        const v = Math.round((P[i * 3 + k] - mid[k]) / half * 32767); pos[j * 4 + k] = v; min[k] = Math.min(min[k], v); max[k] = Math.max(max[k], v)
        nor[j * 4 + k] = Math.round(N[i * 3 + k] * 127)
      }
      col.set(C.subarray(i * 4, i * 4 + 4), j * 4)
    }
    if (count > 65535) throw new Error(`${raw.type} ${n.name}: too many corners`)
    const u8 = a => new Uint8Array(a.buffer), idx = Uint16Array.from(I)
    const attributes = {
      POSITION: add({ bufferView: view(u8(pos), count, 8, 'ATTRIBUTES', { target: 34962 }), componentType: 5122, normalized: true, count, type: 'VEC3', min: min.map(v => v / 32767), max: max.map(v => v / 32767) }),
      NORMAL: add({ bufferView: view(u8(nor), count, 4, 'ATTRIBUTES', { target: 34962 }), componentType: 5120, normalized: true, count, type: 'VEC3' }),
      COLOR_0: add({ bufferView: view(col, count, 4, 'ATTRIBUTES', { target: 34962 }), componentType: 5121, normalized: true, count, type: 'VEC4' }),
    }
    const indices = add({ bufferView: view(u8(idx), idx.length, 2, 'TRIANGLES', { target: 34963 }), componentType: 5123, count: idx.length, type: 'SCALAR' })
    meshes.push({ name: n.name, primitives: [{ attributes, indices, material: 0 }] })
    // The outer node turns or moves around its pivot; the inner one undoes the 16-bit packing
    nodes.push({ name: n.name + '_mesh', mesh: meshes.length - 1, translation: mid, scale: [half, half, half] })
    nodes.push({ name: n.name, translation: n.pivot, children: [nodes.length - 1] }); root.children.push(nodes.length - 1)
  }
  const near = v => +v.toFixed(6)
  for (const [id, at] of Object.entries(raw.pins)) { nodes.push({ name: 'pin_' + id, translation: at.map(near) }); root.children.push(nodes.length - 1) }

  const json = {
    asset: { version: '2.0', generator: 'Banao tools/blender', copyright: 'Banao contributors, GPL-3.0-only. Made from code, nothing copied.' },
    extensionsUsed: ['KHR_mesh_quantization', 'EXT_meshopt_compression'], extensionsRequired: ['KHR_mesh_quantization', 'EXT_meshopt_compression'],
    scene: 0, scenes: [{ nodes: [0] }], nodes, meshes, materials: [{ name: 'flat', pbrMetallicRoughness: { metallicFactor: 0, roughnessFactor: 1 } }], accessors, bufferViews,
    buffers: [{ byteLength: packed }, { byteLength: plain, extensions: { EXT_meshopt_compression: { fallback: true } } }],
  }
  const text = Buffer.from(JSON.stringify(json)), head = Buffer.concat([text, Buffer.alloc((4 - text.length % 4) % 4, 32)]), body = Buffer.concat(chunks)
  const u32 = (...v) => { const b = Buffer.alloc(v.length * 4); v.forEach((x, i) => b.writeUInt32LE(x, i * 4)); return b }
  const file = Buffer.concat([u32(0x46546c67, 2, 28 + head.length + body.length, head.length, 0x4e4f534a), head, u32(body.length, 0x004e4942), body])
  writeFileSync(to, file)
  return { triangles, bytes: file.length, nodes: raw.nodes.map(n => n.name).filter(n => n !== 'body') }
}
