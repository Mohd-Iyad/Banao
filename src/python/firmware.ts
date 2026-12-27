// MicroPython for a simulated board: the official firmware, as it goes on a real one. tools/micropython makes the file.
import type { ChipFiles, Program } from '../compiler/types'
import { chipFiles } from '../compiler/realChip'
import { boardFiles } from './libs'

/** Megabytes at the first Run: MicroPython and the chip. tests/python/files.test.ts keeps this true. */
export const PYTHON_SIZE = 2
/** Where a few functions begin in this very firmware, in the order of CALLS (src/compiler/elf.ts): the settings of the Wi-Fi, for its password, and looking at
 * the clock and at a pin, where the chip may rest. tools/micropython/README.md says how they were found, for another version. */
export const CALLS_AT: [place: number, address: number][] = [[16, 0x401bd2e0], [18, 0x400831b4], [19, 0x400f7224], [20, 0x40161fb8]]
const HOW_MANY = 40

/** Three lengths of 4 bytes, then the first program of the board, the table of parts, and MicroPython */
export function openFirmware(file: Uint8Array): Pick<ChipFiles, 'boot' | 'table'> & { app: Uint8Array } {
  const v = new DataView(file.buffer, file.byteOffset); let at = 12
  const [boot, table, app] = [0, 1, 2].map(i => { const n = v.getUint32(i * 4, true); at += n; return file.slice(at - n, at) })
  return { boot, table, app }
}
let firmware: Promise<ReturnType<typeof openFirmware>> | null = null
async function load(onBytes: (n: number) => void) {
  const r = await fetch(new URL('esp/python/v1/esp32.pack', document.baseURI)); if (!r.ok || !r.body) throw new Error(`esp32.pack: ${r.status}`)
  let got = 0; const counted = r.body.pipeThrough(new TransformStream<Uint8Array<ArrayBuffer>, Uint8Array<ArrayBuffer>>({ transform(b, c) { onBytes(got += b.length); c.enqueue(b) } }))
  return openFirmware(new Uint8Array(await new Response(counted.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()))
}
export type ForPython = { program: Program; chip: ChipFiles } | { failed: true }
/** The program for the chip: MicroPython, and the code as main.py */
export const pythonProgram = (app: Uint8Array, files: NonNullable<NonNullable<Program['app']>['python']>): Program => {
  const calls = Array<number>(HOW_MANY).fill(0); for (const [i, at] of CALLS_AT) calls[i] = at
  return { bytes: new Uint8Array(), lines: [], flashUsed: 0, ramUsed: 0, app: { bytes: app, map: { loop: 0, calls, lines: [] }, python: files } }
}
export async function forPython(code: string, onBytes: (n: number) => void): Promise<ForPython> {
  const mine = firmware ??= load(onBytes); mine.catch(() => { if (firmware === mine) firmware = null })
  try {
    const [{ boot, table, app }, chip, files] = await Promise.all([mine, chipFiles('esp32'), boardFiles(code)])
    return { program: pythonProgram(app, files), chip: { ...chip as ChipFiles, boot, table } }
  } catch (e) { console.error('MicroPython:', e); return { failed: true } }
}
