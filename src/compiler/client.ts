import { compiler } from '../app/store'
import { programKey } from './key.ts'
import { createCompiler, type Port } from './queue.ts'
import { unpack, type ReadyFile } from './ready.ts'

const at = (path: string) => new URL(path, document.baseURI).href
let index: Promise<string[]> | null = null
const readIndex = () => index ??= fetch(at('programs/index.json')).then(r => r.json() as Promise<string[]>).catch(() => { index = null; return [] })

const main = createCompiler({
  spawn: () => new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }) as unknown as Port,
  base: at('compiler/v1/'),
  // Only programs for the Uno are compiled ahead of time
  readyMade: async (code, board) => { if (board !== 'uno') return null; const key = programKey(code); return (await readIndex()).includes(key) ? unpack(await (await fetch(at(`programs/${key}.json`))).json() as ReadyFile) : null },
  state: s => { compiler.value = s },
})
/** Waits for the compiler if it has not arrived. If newer code is compiled meanwhile, every caller gets the newest answer. */
export const compile = main.compile
/** Start the download. After a failure, call it again to retry. */
export const preloadCompiler = main.preload
