// Decides what is compiled when: waiting for the download, newest code first, and starting again after a hang.
import { TOTAL, type FromWorker, type ToWorker } from './files.ts'
import type { CodeProblem, CompileResult, CompilerState, Program } from './types.ts'

export interface Port { postMessage(m: ToWorker): void; terminate(): void; onmessage: ((e: MessageEvent<FromWorker>) => void) | null; onerror: ((e: ErrorEvent) => void) | null }
export interface Options {
  spawn(): Port
  /** Address of public/compiler/v1/ */
  base: string
  /** A program compiled ahead of time for exactly this code */
  readyMade(code: string): Promise<Program | null>
  state(s: CompilerState): void
  /** Longest compile, and longest wait without one new byte, in ms */
  hang?: number
  stall?: number
}
const trouble = (title: string, help: string, raw: string): CompileResult => ({ ok: false, problems: [{ line: 1, title, help, raw } satisfies CodeProblem] })

export function createCompiler({ spawn, base, readyMade, state, hang = 20_000, stall = 60_000 }: Options) {
  let port: Port | null = null, phase: CompilerState['phase'] = 'idle', why = '', timer: ReturnType<typeof setTimeout> | undefined
  let id = 0, answer: ((r: CompileResult) => void) | null = null
  let wanted: string | null = null, waiting: ((r: CompileResult) => void)[] = [], busy = false
  /** Called when something changes that a waiting compile cares about */
  let wake = () => {}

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
      else if (m.id === id) 'result' in m ? answer?.(m.result) : restart(m.crashed, 'The compiler stopped while reading this code.')
    }
    port.postMessage({ load: base })
    port.onerror = e => { const text = e.message || 'The compiler could not start.'; if (phase === 'ready') restart(text, 'The compiler stopped while reading this code.'); else fail(text) }
  }
  function restart(raw: string, title: string) {
    const reply = answer; answer = null; close(); phase = 'idle'; preload()
    reply?.(trouble(title, 'Banao started it again. Check your last change, then click Run.', raw))
  }

  const inWorker = (code: string) => new Promise<CompileResult>(done => {
    const late = setTimeout(() => restart(`no answer after ${hang / 1000} seconds`, 'The compiler took too long, so Banao stopped it.'), hang)
    answer = r => { clearTimeout(late); answer = null; done(r) }
    port!.postMessage({ id: ++id, code })
  })

  async function build(code: string): Promise<CompileResult | null> {
    if (phase !== 'ready') {
      const program = await readyMade(code).catch(() => null); if (program) return { ok: true, program }
      preload()
      while ((phase as string) !== 'ready' && phase !== 'failed' && wanted === null) await new Promise<void>(r => { wake = r })
      if (wanted !== null) return null
      if (phase === 'failed') return trouble('The Arduino compiler has not arrived.', 'Check the internet connection, then click Run again.', why)
    }
    return inWorker(code)
  }
  async function work() {
    busy = true; let result: CompileResult | null = null
    while (wanted !== null) { const code = wanted; wanted = null; result = await build(code) }
    busy = false; const all = waiting; waiting = []; for (const done of all) done(result!)
  }
  /** Compile this code. If newer code is asked for first, this gives the answer for the newer code. */
  const compile = (code: string) => new Promise<CompileResult>(done => { wanted = code; waiting.push(done); if (busy) wake(); else void work() })
  return { compile, preload }
}
