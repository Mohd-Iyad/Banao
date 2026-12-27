// What happens between clicking Run and the circuit starting. The steps come from the compiler itself; they are only kept on the screen long enough to be seen.
import { signal } from '@preact/signals'
import type { Told } from '../compiler/queue'
import type { CodeProblem } from '../compiler/types'

export type Stage = 'wait' | Told | 'chip' | 'python' | 'start'
export interface Making { stage: Stage; /** The code has a mistake, so nothing was started */ wrong?: { line: number; text: string } }
export const making = signal<Making | null>(null)

export const WORDS: Record<Stage, string> = {
  wait: 'Getting your code ready', check: 'Reading your code', build: 'Checking and building', join: 'Adding the libraries', made: 'This code is already built', chip: 'Building for the simulated board', python: 'Getting MicroPython ready', start: 'Starting the circuit',
}
/** Shortest time on the screen, in ms: long enough to read each step, about two and a half seconds in all */
const HOLD: Record<Stage, number> = { wait: 0, check: 650, build: 750, join: 550, made: 900, chip: 300, python: 300, start: 550 }

/** Somebody who has seen the steps once does not need to wait for them again */
const AGAIN = .35
let seen = false

/** Shows the steps of one Run, one after the other. `mine`: this Run is still the newest one. */
export function presenter(mine: () => boolean) {
  let line = Promise.resolve(), last: Stage = 'wait'
  making.value = { stage: 'wait' }
  return {
    step(stage: Stage) {
      if (stage === last) return; last = stage
      line = line.then(async () => { if (!mine()) return; making.value = { stage }; await new Promise(r => setTimeout(r, HOLD[stage] * (seen ? AGAIN : 1))); if (stage === 'start') seen = true })
    },
    /** All steps so far have been on the screen */
    shown: () => line,
    wrong(list: CodeProblem[]) {
      const first = Math.min(...list.map(p => p.line))
      making.value = { stage: last, wrong: { line: first, text: list.length === 1 ? `Found a mistake on line ${first}` : `Found ${list.length} mistakes. The first is on line ${first}` } }
    },
  }
}
