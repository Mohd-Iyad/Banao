// Python on the simulated ESP32 and the two newer boards, for the tests
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { openChip } from '../../src/compiler/realChip'
import type { ChipFiles } from '../../src/compiler/types'
import type { Project } from '../../src/model/types'
import { openFirmware, pythonProgram, type PythonBoard } from '../../src/python/firmware'
import { boardFiles } from '../../src/python/libs'
import { createWorld, type WorldOptions } from '../../src/sim/world'

const read = (name: string) => new Uint8Array(gunzipSync(readFileSync(`public/esp/${name}`)))
const CHIP: Record<PythonBoard, string> = { esp32: 'chip', esp32s3: 'chip-esp32s3', esp32c3: 'chip-esp32c3' }, opened = new Map<PythonBoard, Promise<{ app: Uint8Array; chip: ChipFiles }>>()
const open = async (board: PythonBoard) => { const chip = await openChip(read(`chip/v2/${CHIP[board]}.pack`)), { app, ...own } = openFirmware(read(`python/v1/${board}.pack`)); return { app, chip: { ...chip, ...own } } }
export async function python(p: Project, code: string, options: WorldOptions = {}) {
  const board = p.parts.find(x => x.type in CHIP)!.type as PythonBoard; if (!opened.has(board)) opened.set(board, open(board)); const { app, chip } = await opened.get(board)!
  return createWorld({ ...p, code: [{ name: 'main.py', text: code }] }, pythonProgram(app, await boardFiles(code), board), { ...options, chip })
}
