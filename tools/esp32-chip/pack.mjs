// node tools/esp32-chip/pack.mjs <chip.wasm> <rom.elf> <bootloader.bin> <partitions.bin> <boot_app0.bin> [chip-esp32s3.pack]
// Puts the simulated ESP32, and what a real board has in it before a program, into public/esp/chip/v2/chip.pack, or the file with that name
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'
const parts = process.argv.slice(2, 7).map(f => readFileSync(f)); if (parts.length !== 5) throw new Error('five files, please: see the top of this file')
const sizes = Buffer.alloc(20); parts.forEach((p, i) => sizes.writeUInt32LE(p.length, i * 4))
const pack = gzipSync(Buffer.concat([sizes, ...parts]), { level: 9 }); writeFileSync(join(import.meta.dirname, '../../public/esp/chip/v2', process.argv[7] ?? 'chip.pack'), pack)
console.log(parts.map(p => p.length).join(' + '), '->', pack.length)
