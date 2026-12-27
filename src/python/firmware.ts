// MicroPython for a simulated board: the official firmware, as it goes on a real one. tools/micropython makes the file.
import type { EspBoard } from '../compiler/boards'
import type { ChipFiles, Program } from '../compiler/types'
import { chipFiles } from '../compiler/realChip'
import { boardFiles } from './libs'

/** Megabytes at the first Run: MicroPython and the chip. tests/python/files.test.ts keeps this true. */
export const PYTHON_SIZE = 2
export type PythonBoard = Exclude<EspBoard, 'esp8266'>
/** Where a few functions begin in this very firmware, in the order of CALLS (src/compiler/elf.ts): the settings of the Wi-Fi, for its password, and looking at
 * the clock and at a pin, where the chip may rest. tools/micropython/README.md says how they were found, for another version. */
export const CALLS_AT: Record<PythonBoard, [place: number, address: number][]> = {
  esp32: [[16, 0x401bd2e0], [18, 0x400831b4], [19, 0x400f7224], [20, 0x40161fb8]],
  esp32s3: [[16, 0x420f8c28], [18, 0x4037745c], [19, 0x420285bc], [20, 0x420a2004]],
  esp32c3: [[16, 0x420fc734], [18, 0x403819be], [19, 0x42029dc0], [20, 0x420a25ec]],
}
const HOW_MANY = 40

/** Three lengths of 4 bytes, then the first program of the board, the table of parts, and MicroPython */
export function openFirmware(file: Uint8Array): Pick<ChipFiles, 'boot' | 'table'> & { app: Uint8Array } {
  const v = new DataView(file.buffer, file.byteOffset); let at = 12
  const [boot, table, app] = [0, 1, 2].map(i => { const n = v.getUint32(i * 4, true); at += n; return file.slice(at - n, at) })
  return { boot, table, app }
}
const firmware = new Map<PythonBoard, Promise<ReturnType<typeof openFirmware>>>()
async function load(board: PythonBoard, onBytes: (n: number) => void) {
  const r = await fetch(new URL(`esp/python/v1/${board}.pack`, document.baseURI)); if (!r.ok || !r.body) throw new Error(`${board}.pack: ${r.status}`)
  let got = 0; const counted = r.body.pipeThrough(new TransformStream<Uint8Array<ArrayBuffer>, Uint8Array<ArrayBuffer>>({ transform(b, c) { onBytes(got += b.length); c.enqueue(b) } }))
  return openFirmware(new Uint8Array(await new Response(counted.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()))
}
export type ForPython = { program: Program; chip: ChipFiles } | { failed: true }
/** The program for the chip: MicroPython, and the code as main.py */
export const pythonProgram = (app: Uint8Array, files: NonNullable<NonNullable<Program['app']>['python']>, board: PythonBoard = 'esp32'): Program => {
  const calls = Array<number>(HOW_MANY).fill(0); for (const [i, at] of CALLS_AT[board]) calls[i] = at
  return { bytes: new Uint8Array(), lines: [], flashUsed: 0, ramUsed: 0, app: { bytes: app, map: { loop: 0, calls, lines: [] }, python: files } }
}
export async function forPython(code: string, type: string, onBytes: (n: number) => void): Promise<ForPython> {
  const board = type as PythonBoard, mine = firmware.get(board) ?? load(board, onBytes); firmware.set(board, mine); mine.catch(() => { if (firmware.get(board) === mine) firmware.delete(board) })
  try {
    const [{ boot, table, app }, chip, files] = await Promise.all([mine, chipFiles(board), boardFiles(code)])
    return { program: pythonProgram(app, files, board), chip: { ...chip as ChipFiles, boot, table } }
  } catch (e) { console.error('MicroPython:', e); return { failed: true } }
}
