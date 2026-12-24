// The switches and the clock for logic chips
import type { Kit, MakeModel, Model } from './types'
import { BITS, BOARD_VOLTS } from '../logic-inputs'
import { outputs } from './outputs'
import { powered } from './power-check'
import { clamp } from './say'

/** Limits of the outputs of these boards */
const ONE_AMPS = 0.025, ALL_AMPS = 0.1
/** Outputs that follow the hand. `ids`: an output and the switch that works it. */
const switches = (name: string, ids: [out: string, control: string][], shown: (i: number) => string): MakeModel => (): Model => {
  let kit: Kit; const all = ids.map(([out]) => out), power = powered({ name, ...BOARD_VOLTS, signals: all }), outs = outputs(name, all, ONE_AMPS, ALL_AMPS)
  const live = () => !outs.burned && power.ok(kit), high = (i: number) => !!kit.control(ids[i][1])
  return {
    build(k) { kit = k; outs.build(k); k.resistor('VCC', 'GND', 100_000) },
    react() { const on = live(); return all.reduce((c, p, i) => outs.set(p, on ? high(i) : null) || c, false) },
    control() { kit.touch() },
    tick(dt) { if (!outs.burned) power.tick(kit, dt); if (outs.burned || live()) outs.tick(dt) },
    read: () => ({ ...Object.fromEntries(ids.flatMap(([, c], i) => [[c, high(i)], [shown(i), live() && high(i)]])), broken: outs.burned || power.broken }),
    repair() { outs.repair(); power.repair(); kit.touch() },
  }
}
export const hilo = switches('HIGH or LOW switch', [['OUT', 'high']], () => 'on')
export const switches8 = switches('board with eight switches', BITS.map(i => [`D${i}`, `d${i}`]), i => `on${BITS[i]}`)

/** Faster than this, the eye sees a light that is half as bright */
const FLICKER = 20
export const clock: MakeModel = () => {
  let kit: Kit, hz = 1, zero = -1, half = 0, turn = 0, high = false
  const power = powered({ name: 'clock', ...BOARD_VOLTS, signals: ['OUT'] }), outs = outputs('clock', ['OUT'], ONE_AMPS, ALL_AMPS), live = () => !outs.burned && power.ok(kit)
  const show = () => outs.set('OUT', live() ? high : null)
  /** Every edge has its own exact moment, counted from the start, so nothing adds up. The first half of a pulse is LOW. */
  const plan = () => { const mine = turn; kit.after(Math.max(0, zero + (half + 1) * 5e5 / hz - kit.us), () => { if (mine !== turn) return; half++; high = half % 2 === 1; show(); kit.touch(); plan() }) }
  const stop = () => { turn++; zero = -1; half = 0; high = false }
  return {
    build(k) { kit = k; hz = clamp(Number(k.prop('hz')) || 1, 0.5, 1000); outs.build(k); k.resistor('VCC', 'GND', 100_000); turn++; if (zero >= 0) plan() },
    react() {
      if (!live()) { if (zero >= 0) stop() } else if (zero < 0) { zero = kit.us; plan() }
      return show()
    },
    tick(dt) { if (!outs.burned) power.tick(kit, dt); if (outs.burned || live()) outs.tick(dt) },
    read: () => ({ on: !live() ? 0 : hz > FLICKER ? 0.5 : +high, broken: outs.burned || power.broken }),
    repair() { outs.repair(); power.repair(); kit.touch() },
  }
}
