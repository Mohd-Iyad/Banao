// node tools/micropython/build.mjs: makes public/esp/python/v1/esp32.pack from the official firmware of MicroPython, unchanged
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { HERE } from '../esp/common.mjs'

const NAME = 'ESP32_GENERIC-20260824-v1.29.0.bin', SUM = 'e67ad6015a0a504c1fec9aa9bbf589d0432ed28e62546f4f8dd8a147f8bd95f6', kept = join(HERE, 'micropython', NAME)
if (!existsSync(kept)) {
  const r = await fetch(`https://micropython.org/resources/firmware/${NAME}`); if (!r.ok) throw new Error(`${NAME}: ${r.status}`)
  mkdirSync(dirname(kept), { recursive: true }); writeFileSync(kept, Buffer.from(await r.arrayBuffer()))
}
const fw = readFileSync(kept), sum = createHash('sha256').update(fw).digest('hex'); if (sum !== SUM) throw new Error(`${NAME} is not the file it should be: ${sum}`)
/** The file begins at 0x1000 of the flash memory: the first program of the board, the table of parts at 0x8000, and MicroPython at 0x10000 */
const parts = [fw.subarray(0, 0x7000), fw.subarray(0x7000, 0x7c00), fw.subarray(0xf000)], sizes = Buffer.alloc(12); parts.forEach((p, i) => sizes.writeUInt32LE(p.length, i * 4))
const out = join(import.meta.dirname, '../../public/esp/python/v1/esp32.pack'); mkdirSync(dirname(out), { recursive: true })
const pack = gzipSync(Buffer.concat([sizes, ...parts]), { level: 9 }); writeFileSync(out, pack); console.log(parts.map(p => p.length).join(' + '), '->', pack.length)
