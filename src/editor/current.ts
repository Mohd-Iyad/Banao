// When the moving dots on the wires may be shown. In a very big circuit they take most of the computer's power, so there somebody has to ask for them twice.
import { computed, effect, signal } from '@preact/signals'
import { mode, project, table } from '../app/store'
import { showCurrent } from './state'

/** With more wires than this the dots stay off by themselves. They come back at `SLACK` wires fewer, so nothing changes to and fro at the limit. */
export const MOST_WIRES = 150, SLACK = 10
export const tooBig = (wires: number, was: boolean) => wires > (was ? MOST_WIRES - SLACK : MOST_WIRES)
export const big = signal(false)
effect(() => { big.value = mode.value === 'advanced' && tooBig(project.value.wires.length, big.peek()) })
/** Somebody read the warning and wants the dots all the same. Ends with this circuit, or when the dots are switched off. */
export const anyway = signal(false)
effect(() => { table.value; anyway.value = false })
effect(() => { if (!big.value) anyway.value = false })
export const dotsOn = computed(() => showCurrent.value && (!big.value || anyway.value))
/** Somebody pressed the switch. False if the circuit is too big, and nothing has changed yet. */
export function pressCurrent(): boolean {
  if (dotsOn.peek()) { showCurrent.value = false; anyway.value = false; return true }
  if (big.peek()) return false
  showCurrent.value = true; return true
}
export const showAnyway = () => { anyway.value = true; showCurrent.value = true }
