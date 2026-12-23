// One compile, from code to program or problems. Used by the worker in the browser and by tools/precompile.ts in Node.
import { lineMap, ramUsed, readHex, readSections } from './elf.ts'
import { explain, missingLibrary, silentMistakes, tooBig } from './explain.ts'
import type { CompileResult, Program } from './types.ts'

/** public/compiler/v1/compiler.js */
export interface Toolchain {
  preload(): Promise<unknown>
  compile(board: 'uno', sketch: { files: { name: string; content: string }[] }): Promise<{ hex: string; elf: Uint8Array; times: Record<string, number>; libraries: string[] }>
}
export type RawResult = { program: Program; times: Record<string, number> } | { log: string } | { missing: string }

export async function buildRaw(tools: Toolchain, code: string): Promise<RawResult> {
  try {
    const { hex, elf, times } = await tools.compile('uno', { files: [{ name: 'sketch.ino', content: code }] })
    const bytes = readHex(hex), sections = readSections(elf)
    return { program: { bytes, lines: lineMap(sections, code.split('\n').length), flashUsed: bytes.length, ramUsed: ramUsed(sections) }, times }
  } catch (e) {
    if (e && typeof e === 'object' && 'log' in e) return { log: String(e.log) }
    const missing = String(e).match(/libs\/(\w+)\.uno\.bin\.gz: 404/)?.[1]
    if (missing) return { missing }
    throw e
  }
}
export function toResult(code: string, r: RawResult): CompileResult {
  if ('missing' in r) return { ok: false, problems: [missingLibrary(code, r.missing)] }
  if ('log' in r) return { ok: false, problems: explain(code, r.log) }
  const big = tooBig(code, r.program.flashUsed, r.program.ramUsed); if (big) return { ok: false, problems: [big] }
  const warnings = silentMistakes(code).map(p => ({ ...p, soft: true }))
  return { ok: true, program: r.program, ...(warnings.length ? { warnings } : {}) }
}
export const build = async (tools: Toolchain, code: string) => toResult(code, await buildRaw(tools, code))
