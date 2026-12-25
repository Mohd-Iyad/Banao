// Shared by the scripts that make public/esp. See README.md in this folder.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { brotliDecompressSync } from 'node:zlib'
/** Folder with the downloads and everything made on the way */
export const HERE = resolve(process.env.BANAO_ESP ?? join(import.meta.dirname, '../../.scratch/node_modules/esp')), PACK = join(HERE, 'pack'), base = 'http://pack/'
export const plain = name => { const f = join(PACK, name); return existsSync(`${f}.br`) ? brotliDecompressSync(readFileSync(`${f}.br`)) : existsSync(f) ? readFileSync(f) : null }
export const json = name => JSON.parse(plain(name))
/** Reads the pack from the disk. `over`: files that are ours. `got`: hears the names. */
export const reader = (over = new Map(), got = () => {}) => async url => {
  const name = url.slice(base.length), b = over.get(name) ?? plain(name); if (!b) return new Response('', { status: 404 }); got(name)
  return new Response(b, { headers: { 'content-type': name.endsWith('.wasm') ? 'application/wasm' : 'x/x' } })
}
export const walk = dir => readdirSync(dir, { recursive: true, withFileTypes: true }).filter(f => f.isFile()).map(f => join(f.parentPath, f.name))
/** arduino-wasm as one file for Node, made by build.mjs */
export const whole = new URL(`file:///${join(HERE, 'whole.mjs').replaceAll('\\', '/')}`).href
