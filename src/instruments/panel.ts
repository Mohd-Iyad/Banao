// When the side panel with the sensors is there. The panel itself is in SensorPanel.tsx.
import { effect, signal } from '@preact/signals'
import { run, type RunState } from '../app/store'
import type { Project } from '../model/types'
import { PARTS } from '../parts'

/** Parts with something to turn, press or switch */
export const withControls = (p: Project) => p.parts.filter(x => Object.hasOwn(PARTS, x.type) && PARTS[x.type].controls.length)
/** It opens when the circuit runs, stays while the code is made ready again, and goes on Stop */
export const stays = (was: boolean, now: RunState) => now === 'running' || now === 'compiling' && was

export const working = signal(false)
effect(() => { working.value = stays(working.peek(), run.value) })
/** The student closed it. It stays closed until they open it again. */
export const closed = signal(false)
/** The part whose card is pointed at */
export const atCard = signal<string | null>(null)
