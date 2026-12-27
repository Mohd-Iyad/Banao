// Python on the simulated ESP32, for the tests
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { openChip } from '../../src/compiler/realChip'
import type { ChipFiles } from '../../src/compiler/types'
import type { Project } from '../../src/model/types'
import { openFirmware, pythonProgram } from '../../src/python/firmware'
import { boardFiles } from '../../src/python/libs'
import { createWorld, type WorldOptions } from '../../src/sim/world'

const read = (name: string) => new Uint8Array(gunzipSync(readFileSync(`public/esp/${name}`)))
const chip = await openChip(read('chip/v2/chip.pack')), { app, boot, table } = openFirmware(read('python/v1/esp32.pack')), files: ChipFiles = { ...chip, boot, table }
export async function python(p: Project, code: string, options: WorldOptions = {}) {
  const project = { ...p, code: [{ name: 'main.py', text: code }] }, program = pythonProgram(app, await boardFiles(code))
  return createWorld(project, program, { ...options, chip: files })
}
