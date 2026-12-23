// Real compiler, real simulation
import type { BoardType } from '../../src/compiler/boards'
import type { Program } from '../../src/compiler/types'
import { record } from '../../src/extras/behaviour'
import type { Tools } from '../../src/extras/hideFault'
import { nodeCompile } from '../../tools/precompile'

const done = new Map<string, Promise<Program | null>>()
export const compile = (code: string, board: BoardType) => { const key = `${board} ${code}`, p = done.get(key) ?? nodeCompile(code, board).then(r => r.ok ? r.program : null); done.set(key, p); return p }
export const tools: Tools = { compile, record: async (...x) => record(...x) }
