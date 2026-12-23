// Real compiler, real simulation
import type { Program } from '../../src/compiler/types'
import { record } from '../../src/extras/behaviour'
import type { Tools } from '../../src/extras/hideFault'
import { nodeCompile } from '../../tools/precompile'

const done = new Map<string, Promise<Program | null>>()
export const compile = (code: string) => { const p = done.get(code) ?? nodeCompile(code).then(r => r.ok ? r.program : null); done.set(code, p); return p }
export const tools: Tools = { compile, record: async (...x) => record(...x) }
