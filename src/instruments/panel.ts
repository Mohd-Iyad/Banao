// When the side panel with the sensors is there. The panel itself is in SensorPanel.tsx.
import { effect, signal } from '@preact/signals'
import { run, type RunState } from '../app/store'
import type { Part, Project } from '../model/types'
import { codeOf } from '../model/code'
import { PARTS } from '../parts'
import type { PartDef } from '../parts/def'

/** The touch pins of an ESP32, T0 to T9 */
const TOUCH = [4, 0, 2, 15, 13, 12, 14, 27, 33, 32]
const TOUCHED: PartDef = { ...PARTS.esp32, controls: TOUCH.map((pin, i) => ({ id: `touch${pin}`, name: `finger on pin ${pin} (T${i})`, kind: 'press' as const, short: String(pin) })), grab: TOUCH.map((pin, i) => ({ control: `touch${pin}`, at: [i % 5, i / 5 | 0], r: 1 })) }
/** The part with its knobs and buttons. An ESP32 has fingers on its pins when the code feels for them. */
export const operated = (p: Project, x: Part): PartDef | undefined => x.type === 'esp32' && /\btouch(Read|Attach\w+|Sleep\w+)\s*\(/.test(codeOf(p, x.id)) ? TOUCHED : Object.hasOwn(PARTS, x.type) ? PARTS[x.type] : undefined
/** Parts with something to turn, press or switch */
export const withControls = (p: Project) => p.parts.filter(x => operated(p, x)?.controls.length)
/** It opens when the circuit runs, stays while the code is made ready again, and goes on Stop */
export const stays = (was: boolean, now: RunState) => now === 'running' || now === 'compiling' && was

export const working = signal(false)
effect(() => { working.value = stays(working.peek(), run.value) })
/** The student closed it. It stays closed until they open it again. */
export const closed = signal(false)
/** The part whose card is pointed at */
export const atCard = signal<string | null>(null)
