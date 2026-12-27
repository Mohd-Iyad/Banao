// Shared by the scripts that make public/esp. See README.md in this folder.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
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
/** Name of a board in the pack, and the first letters of its files. The two newer boards have a list of their own, so nobody else downloads it. */
export const BOARDS = { esp32dev: 'esp32', nodemcu: 'esp8266', 'esp32-s3': 'esp32s3', 'esp32-c3': 'esp32c3' }, NEWER = ['esp32-s3', 'esp32-c3']
const riscv = board => board === 'esp32-c3', TOOLS = join(homedir(), 'AppData/Local/Arduino15/packages/esp32/tools')
/** A program of GNU Binutils that reads files for this board, such as nm */
export const binutil = (board, name) => join(TOOLS, riscv(board) ? `esp-rv32/${readdirSync(join(TOOLS, 'esp-rv32'))[0]}/bin/riscv32-esp-elf-${name}.exe` : `esp-x32/2507/bin/xtensa-esp32-elf-${name}.exe`)
