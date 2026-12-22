import type { SimApi } from './protocol'
const nothing = () => {}
/** Placeholder until the simulation worker is connected */
export const sim: SimApi = { run: nothing, stop: nothing, restart: nothing, speed: nothing, nextLine: nothing, control: nothing, serial: nothing, replacePart: nothing, scope: nothing, ammeter: nothing,
  measure: async () => ({ ok: false, why: 'Not ready yet' }), check: async () => ({ ok: true }), inspect: async () => [] }
