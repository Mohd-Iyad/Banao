// node tools/micropython/build.mjs: makes public/esp/python/v1/*.pack from the official firmware of MicroPython, unchanged
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { HERE } from '../esp/common.mjs'

/** The file of each board, its checksum, and where in the flash memory it begins */
const VERSION = '20260824-v1.29.0', BOARDS = {
  esp32: ['ESP32_GENERIC', 'e67ad6015a0a504c1fec9aa9bbf589d0432ed28e62546f4f8dd8a147f8bd95f6', 0x1000],
  esp32s3: ['ESP32_GENERIC_S3', '1dd9dcd27ba2d6a1cb7f7b49a063f46d3d807d68b0151161233920228285e300', 0],
  esp32c3: ['ESP32_GENERIC_C3', 'bf72ed9eb88ad3a8f49d02c3d371f9ea34c90a8a303aeb9e324d8efd4a2a655a', 0],
}
for (const [board, [firmware, SUM, begin]] of Object.entries(BOARDS)) {
  const NAME = `${firmware}-${VERSION}.bin`, kept = join(HERE, 'micropython', NAME)
  if (!existsSync(kept)) {
    const r = await fetch(`https://micropython.org/resources/firmware/${NAME}`); if (!r.ok) throw new Error(`${NAME}: ${r.status}`)
    mkdirSync(dirname(kept), { recursive: true }); writeFileSync(kept, Buffer.from(await r.arrayBuffer()))
  }
  const fw = readFileSync(kept), sum = createHash('sha256').update(fw).digest('hex'); if (sum !== SUM) throw new Error(`${NAME} is not the file it should be: ${sum}`)
  // The first program of the board, the table of parts at 0x8000, and MicroPython at 0x10000
  const parts = [fw.subarray(0, 0x8000 - begin), fw.subarray(0x8000 - begin, 0x8c00 - begin), fw.subarray(0x10000 - begin)], sizes = Buffer.alloc(12); parts.forEach((p, i) => sizes.writeUInt32LE(p.length, i * 4))
  const out = join(import.meta.dirname, `../../public/esp/python/v1/${board}.pack`); mkdirSync(dirname(out), { recursive: true })
  const pack = gzipSync(Buffer.concat([sizes, ...parts]), { level: 9 }); writeFileSync(out, pack); console.log(board, parts.map(p => p.length).join(' + '), '->', pack.length)
}
