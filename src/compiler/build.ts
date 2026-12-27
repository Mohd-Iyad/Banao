// One compile, from code to program or problems. Used by the worker in the browser and by tools/precompile.ts in Node.
import { allMistakes } from './all.ts'
import { headersOf, includesOf, type Library, rootOf, usedBy } from '../libraries/library.ts'
import { avrMistakes } from './avr.ts'
import { type BoardType, is32, isEsp, type Prepared, widen } from './boards.ts'
import { lineMap, memoryOf, ramUsed, readHex, readSections } from './elf.ts'
import { espMistakes } from './esp.ts'
import { silentMistakes, tooBig } from './explain.ts'
import { glideHeaders } from './headers/glide.ts'
import { cardHeaders } from './headers/card.ts'
import { gearHeaders } from './headers/gear.ts'
import { espHeaders, usesTasks } from './headers/esp.ts'
import { LCD } from './headers/lcd.ts'
import { driverHeaders } from './headers/drivers.ts'
import { measureHeaders } from './headers/measure.ts'
import { megaHeaders } from './headers/mega.ts'
import { moduleHeaders } from './headers/modules.ts'
import { moreHeaders } from './headers/more.ts'
import { shineHeaders } from './headers/shine.ts'
import { useStd } from './headers/std.ts'
import { OLED } from './headers/oled.ts'
import { u8g2Headers } from './headers/u8g2.ts'
import { screenMistakes } from './screens.ts'
import type { CompileResult, CompileStep, Program } from './types.ts'

/** public/compiler/v1/compiler.js */
export interface Toolchain {
  preload(): Promise<unknown>
  compile(board: BoardType, sketch: { files: { name: string; content: string }[]; /** Added libraries. `root`: the folder where #include looks */ own?: { name: string; root: string; files: Record<string, string> }[]; onStep?(s: CompileStep): void }): Promise<{ hex: string; elf: Uint8Array; times: Record<string, number>; libraries: string[] }>
}
export type RawResult = { program: Program; times: Record<string, number> } | { log: string } | { missing: string }

export async function buildRaw(tools: Toolchain, code: string, board: BoardType = 'uno', onStep?: (s: CompileStep) => void, libs: Library[] = []): Promise<RawResult> {
  if (isEsp(board)) {
    // First with sums as on an ESP. Code that this does not fit is compiled without, and so are mistakes, to point at the right place.
    const r = await run(tools, code, board, widen(code, true), onStep, libs); if (!('log' in r)) return r
  }
  return run(tools, code, board, isEsp(board) ? widen(code) : null, onStep, libs)
}
/** Tasks get a turn each time loop() ends */
const withTurns = (code: string) => { const m = /\bvoid\s+(loop)\s*\(\s*(?:void)?\s*\)\s*\{/.exec(code); return m ? `${code.slice(0, m.index)}${m[0].replace('loop', 'bzLoop')}${code.slice(m.index + m[0].length).trimEnd()}\nvoid loop() { bzLoop(); yield(); }\n` : code }

/** A real library, 260 KB of text, so it only travels when a sketch asks for it */
const bigHeaders = async (code: string): Promise<Record<string, string>> => /ArduinoJson\.h/.test(code) ? { 'ArduinoJson.h': (await import('./vendor/ArduinoJson.h?raw')).default } : {}

async function run(tools: Toolchain, sketch: string, board: BoardType, wide: Prepared | null, onStep: ((s: CompileStep) => void) | undefined, libs: Library[]): Promise<RawResult> {
  // Banao's own headers come when the sketch asks for them, or a library that it uses
  const used = usedBy(sketch, libs), code = [sketch, ...includesOf(used).map(h => `#include <${h}>`)].join('\n')
  const beside: Record<string, string> = { ...(isEsp(board) ? espHeaders(board, code) : board === 'mega' ? megaHeaders() : {}), ...(/LiquidCrystal_I2C/.test(code) ? { 'LiquidCrystal_I2C.h': LCD } : {}), ...(/Adafruit_(SSD1306|GFX|PCD8544)/.test(code) ? OLED : {}), ...u8g2Headers(code), ...moreHeaders(code), ...moduleHeaders(code), ...shineHeaders(code), ...gearHeaders(code), ...cardHeaders(code), ...glideHeaders(code), ...measureHeaders(code), ...driverHeaders(code), ...(await bigHeaders(code)) }
  for (const h of used.flatMap(headersOf)) delete beside[h]
  try {
    const { hex, elf, times } = await tools.compile(isEsp(board) && is32(board) ? 'esp32' : board, { files: [{ name: 'sketch.ino', content: !wide ? sketch : useStd(usesTasks(sketch) ? withTurns(wide.code) : wide.code) }, ...Object.entries(beside).map(([name, content]) => ({ name, content }))], ...(used.length && { own: used.map(l => ({ name: l.name, root: rootOf(l), files: l.files })) }), onStep })
    const bytes = readHex(hex), sections = readSections(elf)
    return { program: { bytes, lines: lineMap(sections, sketch.split('\n').length), flashUsed: bytes.length, ramUsed: ramUsed(sections), memory: memoryOf(elf, sections) }, times }
  } catch (e) {
    if (e && typeof e === 'object' && 'log' in e) return { log: wide ? narrow(String(e.log), wide.column) : String(e.log) }
    const missing = String(e).match(/libs\/(\w+)\.(?:uno|mega)\.bin\.gz: 404/)?.[1]
    if (missing) return { missing }
    throw e
  }
}
/** Put the student's own columns and the word int back into the compiler's messages */
const narrow = (log: string, column: (line: number, col: number) => number) => log.split('\n').map(row => {
  const m = row.match(/^(\S*sketch\.ino):(\d+):(\d+): (.*)$/); if (!m) return row
  return `${m[1]}:${m[2]}:${column(+m[2], +m[3])}: ${m[4].replace(/\blong int\b/g, 'int').replace(/\bbz([A-Z])(?=\w)/g, (_, c: string) => c.toLowerCase())}`
}).join('\n')

export async function build(tools: Toolchain, code: string, board: BoardType = 'uno', onStep?: (s: CompileStep) => void, libs: Library[] = []): Promise<CompileResult> {
  let steps = onStep // only the first compile is shown
  const { problems, last } = await allMistakes(code, {
    board, first: c => [...(isEsp(board) ? espMistakes(c, board) : avrMistakes(c, board)), ...screenMistakes(c)],
    compile: c => { const tell = steps; steps = undefined; return buildRaw(tools, c, board, tell, libs) },
  })
  if (problems.length || !last || !('program' in last)) return { ok: false, problems }
  const { program } = last, big = tooBig(code, program.flashUsed, program.ramUsed, board); if (big) return { ok: false, problems: [big] }
  const warnings = silentMistakes(code).map(p => ({ ...p, soft: true }))
  return { ok: true, program, ...(warnings.length ? { warnings } : {}) }
}
