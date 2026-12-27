// Asks the worker for hidden copies of a circuit. `stop` ends all of them at once.
import type { Recording } from './behaviour'
import type { Tools } from './hideFault'
import type { Answer, Ask } from './worker'

export function recorder(): { record: Tools['record']; stop(): void } {
  let worker: Worker | null = null, asked = 0
  const waiting = new Map<number, (a: Answer) => void>()
  const stop = () => { worker?.terminate(); worker = null; for (const [id, f] of waiting) f({ id, failed: true }); waiting.clear() }
  return {
    stop,
    record: (project, program, phases, seed) => new Promise<Recording>((done, fail) => {
      if (!worker) {
        worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
        worker.onmessage = (e: MessageEvent<Answer>) => { const f = waiting.get(e.data.id); waiting.delete(e.data.id); f?.(e.data) }
        worker.onerror = stop
      }
      const id = ++asked; waiting.set(id, a => 'recording' in a ? done(a.recording) : fail(new Error('The hidden copy stopped')))
      worker.postMessage({ id, project, program, phases, seed } satisfies Ask)
    }),
  }
}
