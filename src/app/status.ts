import type { CompilerState } from '../compiler/types'
import type { Frame, Speed } from '../sim/protocol'
import { type Making, WORDS } from './making'
import type { RunState } from './store'

export interface Status { text: string; tone: '' | 'busy' | 'live' | 'slow' | 'bad' }
export const clock = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`

/** The words beside Run. `slow` has been checked for a second or so, so the text does not flicker. */
export function statusOf(run: RunState, compiler: CompilerState, frame: Pick<Frame, 't' | 'speed' | 'line'> | null, speed: Speed, slow: boolean, ran: boolean, note: string | null, making: Making | null = null): Status {
  if (run === 'compiling') return { tone: 'busy', text: making && making.stage !== 'wait' ? WORDS[making.stage] : compiler.phase === 'loading' ? `Getting the compiler ready ${compiler.total ? Math.min(99, Math.floor(compiler.loaded / compiler.total * 100)) : 0}%` : compiler.phase === 'failed' ? 'Trying again to get the compiler' : 'Getting your code ready' }
  if (run === 'stopped' && making?.wrong) return { tone: 'bad', text: making.wrong.text }
  if (run === 'stopped') return { tone: note ? 'slow' : '', text: note ?? (ran ? 'Stopped' : 'Ready') }
  if (speed === 'line') return { tone: 'live', text: frame?.line ? `Waiting at line ${frame.line}` : 'Waiting for the next line' }
  const x = frame ? Math.max(0.1, Math.round(frame.speed * 10) / 10) : speed
  if (slow && x < speed) return { tone: 'slow', text: `Running at ${x}x speed` }
  return { tone: 'live', text: `Running ${clock(frame?.t ?? 0)}` }
}
