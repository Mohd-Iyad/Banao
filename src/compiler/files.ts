import type { Library } from '../libraries/library.ts'
import type { BoardType } from './boards.ts'
import type { CompileResult, CompileStep } from './types.ts'
/** Everything the compiler downloads, with sizes in bytes, so progress is real. A test compares this with the files. */
export const FILES: Record<string, number> = {
  'cc1plus.wasm': 12317564, 'as.wasm': 644074, 'ld.wasm': 1014523, 'objcopy.wasm': 706292, 'ctags.wasm': 295172, 'sysroot.bin.gz': 810306, 'libs/libs.json': 80314,
  'libs/Servo.uno.bin.gz': 9863, 'libs/DHT_sensor_library.uno.bin.gz': 7218, 'libs/Adafruit_Unified_Sensor.uno.bin.gz': 6363, 'libs/Wire.uno.bin.gz': 8038,
}
export const TOTAL = Object.values(FILES).reduce((a, b) => a + b, 0)

export type ToWorker = { load: string } | { id: number; code: string; board: BoardType; libs?: Library[] }
export type FromWorker = { loaded: number } | { ready: true } | { failed: string } | { id: number; step: CompileStep } | { id: number; result: CompileResult } | { id: number; crashed: string }
