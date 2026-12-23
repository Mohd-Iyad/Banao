import type { Source } from '../../sim/circuit/types'
import type { Branch, Kit, MakeModel } from './types'
import { SHAPES, SIGGEN, wave } from '../siggen'
import { clamp, volts } from './say'


export const siggen: MakeModel = () => {
  let kit: Kit, s: Branch<Source>
  let shape = 0, hz = 0, half = 0, middle = 0, on = false
  /** When the wave that is going on would have started, in seconds, and which square it is on */
  let zero = 0, step = 0, turn = 0
  /** The worst moment of this tick, for the short circuit */
  let most = 0, then = 0
  const { top, ohms, most: fastest } = SIGGEN
  const now = () => kit.us * 1e-6, at = (x: number) => clamp(middle + half * wave(shape, x), -top, top)
  const cut = () => on && Math.max(middle + half, half - middle) > top + 1e-9
  /** Square waves jump at their own exact moments, each counted from the start so that nothing adds up */
  const jump = (mine: number) => { if (mine !== turn) return; step++; s.dev.volts = at(step / 2 + .25); kit.touch(); plan() }
  const plan = () => { const mine = turn; kit.after(Math.max(0, (zero + (step + 1) / 2 / hz - now()) * 1e6), () => jump(mine)) }
  const set = () => {
    const t = now(), was = hz ? (t - zero) * hz : 0, go = !!kit.control('on')
    // A new speed goes on from the same place in the wave. Switching on starts a new wave.
    const place = on && go ? was - Math.floor(was) : 0
    shape = clamp(Math.round(kit.control('shape')), 0, SHAPES.length - 1); hz = clamp(kit.control('hz'), 1, fastest); half = clamp(kit.control('height'), 0, 2 * top) / 2; middle = clamp(kit.control('middle'), -top, top); on = go
    zero = t - place / hz; turn++; s.dev.on = on
    if (on && shape === 1) { s.dev.wave = undefined; step = Math.floor(place * 2 + 1e-9); s.dev.volts = at(step / 2 + .25); plan() }
    else s.dev.wave = t => at((t - zero) * hz)
  }
  return {
    build(k) { kit = k; s = k.source('+', '-', 0, ohms); set() },
    control() { set(); kit.touch() },
    /** Seconds to the next moment to look at: a whole number of them fits in each quarter of a wave, so the tops are never missed */
    pace() {
      if (!on || shape === 1) return Infinity
      const n = hz * (hz > 2000 ? 24 : 40), p = (now() - zero) * n
      return (Math.floor(p + 1e-6) + 1 - p) / n
    },
    step() { const i = Math.abs(s.amps); if (i > most) { most = i; then = Math.abs(kit.volts('+') - kit.volts('-')) } return false },
    tick() {
      const i = most, v = then; most = 0
      if (on && i > .02 && v < i * 1.5) kit.trouble({ kind: 'short', level: 'part', symptom: 'The signal generator is short-circuited.', explain: `Its red and black clips are joined with almost nothing in between, so no signal is left. Take out the wire that joins them.` })
      else if (on && s.meanWatts > .5) kit.trouble({ kind: 'too-much-voltage', level: 'part', symptom: 'Electricity is being pushed into the signal generator.', explain: `Something else gives ${volts(kit.meanVolts('+') - kit.meanVolts('-'))} on its red clip. Never join a battery or a supply to the output of a signal generator.` })
    },
    read: () => ({ on, shape, hz, height: 2 * half, middle, cut: cut(), broken: false }),
    main: () => s,
  }
}
