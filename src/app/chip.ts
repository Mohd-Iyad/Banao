// Run on the simulated ESP32 or ESP8266, or on the stand-in chip? The student chooses, on the page "Build it for real".
import { signal } from '@preact/signals'

const KEY = 'banao-chip'
/** On for everybody who did not choose, except on small devices (4 GB of memory or less) and where the browser is asked to save data */
const fits = () => { const n = globalThis.navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } } | undefined; return (n?.deviceMemory ?? 8) > 4 && !n?.connection?.saveData }
const kept = () => { try { const k = localStorage.getItem(KEY); return k ? k === 'on' : fits() } catch { return false } }
export const onChip = signal(kept())
export const setOnChip = (on: boolean) => { onChip.value = on; try { localStorage.setItem(KEY, on ? 'on' : 'off') } catch { /* it still works until the page closes */ } }
/** Megabytes that have arrived for this Run. The first Run waits for about 10, for the ESP8266 6. */
export const chipMb = signal(0)
/** Why the last Run used the stand-in chip after all */
export const chipNote = signal<string | null>(null)
