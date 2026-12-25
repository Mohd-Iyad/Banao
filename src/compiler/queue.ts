// Decides what is compiled when: waiting for the download, newest code first, and starting again after a hang.
import type { Library } from '../libraries/library.ts'
import type { BoardType } from './boards.ts'
import { TOTAL, type FromWorker, type ToWorker } from './files.ts'
import type { CodeProblem, CompileResult, CompilerState, CompileStep, Program } from './types.ts'

export interface Port { postMessage(m: ToWorker): void; terminate(): void; onmessage: ((e: MessageEvent<FromWorker>) => void) | null; onerror: ((e: ErrorEvent) => void) | null }
/** What really happens to the code, as it happens. 'made': it was compiled ahead of time. */
export type Told = CompileStep | 'made'
export interface Options {
  spawn(): Port
  /** Address of public/compiler/v1/ */
  base: string
  /** A program compiled ahead of time for exactly this code and board */
  readyMade(code: string, board: BoardType): Promise<Program | null>
  state(s: CompilerState): void
  /** Longest compile, and longest wait without one new byte, in ms */
  hang?: number
  stall?: number
}
const trouble = (title: string, help: string, raw: string): CompileResult => ({ ok: false, problems: [{ line: 1, title, help, raw, ours: true } satisfies CodeProblem] })

interface Job { code: string; board: BoardType; /** Added libraries that the code uses */ libs?: Library[] }

export function createCompiler({ spawn, base, readyMade, state, hang = 60_000, stall = 60_000 }: Options) {
  let port: Port | null = null, phase: CompilerState['phase'] = 'idle', why = '', timer: ReturnType<typeof setTimeout> | undefined
  let id = 0, answer: ((r: CompileResult) => void) | null = null
  let wanted: Job | null = null, now: Job | null = null, waiting: (Job & { done(r: CompileResult): void; onStep?(s: Told): void })[] = [], busy = false
  /** Called when something changes that a waiting compile cares about */
  let wake = () => {}

  /** Tells those who asked for exactly this code. Others only get the answer. */
  const tell = (s: Told) => { for (const w of waiting) if (w.code === now?.code && w.board === now.board) w.onStep?.(s) }
  const show = (s: CompilerState) => { phase = s.phase; state(s); wake() }
  const close = () => { clearTimeout(timer); if (port) { port.onmessage = port.onerror = null; port.terminate(); port = null } }
  const fail = (text: string) => { close(); why = text; show({ phase: 'failed', why: text }) }
  const watch = () => { clearTimeout(timer); timer = setTimeout(() => fail('The download stopped.'), stall) }

  function preload() {
    if (phase === 'loading' || phase === 'ready') return
    close(); port = spawn(); show({ phase: 'loading', loaded: 0, total: TOTAL }); watch()
    port.onmessage = ({ data: m }) => {
      if ('loaded' in m) { if (phase === 'loading') { watch(); show({ phase: 'loading', loaded: m.loaded, total: TOTAL }) } }
      else if ('ready' in m) { clearTimeout(timer); show({ phase: 'ready' }) }
      else if ('failed' in m) fail(m.failed)
      else if (m.id === id) { if ('step' in m) tell(m.step); else if ('result' in m) answer?.(m.result); else restart(m.crashed, 'The compiler stopped while reading this code.') }
    }
    port.postMessage({ load: base })
    port.onerror = e => { const text = e.message || 'The compiler could not start.'; if (phase === 'ready') restart(text, 'The compiler stopped while reading this code.'); else fail(text) }
  }
  function restart(raw: string, title: string) {
    const reply = answer; answer = null; close(); phase = 'idle'; preload()
    reply?.(trouble(title, 'Banao started it again. Check your last change, then click Run.', raw))
  }

  const inWorker = ({ code, board, libs }: Job) => new Promise<CompileResult>(done => {
    const late = setTimeout(() => restart(`no answer after ${hang / 1000} seconds`, 'The compiler took too long, so Banao stopped it.'), hang)
    answer = r => { clearTimeout(late); answer = null; done(r) }
    port!.postMessage({ id: ++id, code, board, ...(libs?.length && { libs }) })
  })

  async function build(job: Job): Promise<CompileResult | null> {
    if (phase !== 'ready') {
      const program = job.libs?.length ? null : await readyMade(job.code, job.board).catch(() => null); if (program) { tell('made'); return { ok: true, program } }
      preload()
      while ((phase as string) !== 'ready' && phase !== 'failed' && wanted === null) await new Promise<void>(r => { wake = r })
      if (wanted !== null) return null
      if (phase === 'failed') return trouble('The Arduino compiler has not arrived.', 'Check the internet connection, then click Run again.', why)
    }
    return inWorker(job)
  }
  async function work() {
    busy = true; let result: CompileResult | null = null
    while (wanted !== null) { now = wanted; wanted = null; result = await build(now) }
    busy = false; const all = waiting; waiting = []; for (const w of all) w.done(result!)
  }
  /** Compile this code. If newer code is asked for first, this gives the answer for the newer code. */
  const compile = (code: string, board: BoardType = 'uno', onStep?: (s: Told) => void, libs?: Library[]) => new Promise<CompileResult>(done => { wanted = { code, board, libs }; waiting.push({ code, board, done, onStep }); if (busy) wake(); else void work() })
  return { compile, preload }
}
