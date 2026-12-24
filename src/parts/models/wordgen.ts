import type { Kit, MakeModel } from './types'
import { DATA, ROWS, rowsOf } from '../wordgen'
import { outputs } from './outputs'
import { powered } from './power-check'
import { clamp } from './say'

const OUTS = [...DATA.map(i => `D${i}`), 'CLK']
/** The world counts 16 clock cycles in a microsecond. Moments are kept on whole cycles, so that nothing adds up. */
const whole = (us: number) => Math.round(us * 16) / 16

export const wordgen: MakeModel = () => {
  let kit: Kit, made = false, rows = [0], hz = 2, start = 'yes', live = false
  /** What is on the wires. Row -1 is before the first row, with everything LOW. */
  let row = -1, data = 0, clk = false
  /** The row that comes next, and how many more to play */
  let next = 0, left = 0
  /** A step is going on. It began at `zero` plus `n` steps, in microseconds. `half`: its clock has already gone HIGH. */
  let busy = false, zero = 0, n = 0, half = false
  /** Timers from before a change do nothing. `now`: the exact moment of the timer that is at work. */
  let turn = 0, now = 0
  /** The new row, a moment before it is on the wires */
  let due: (() => void) | null = null
  const power = powered({ name: 'word generator', min: 2, max: 6, signals: OUTS }), outs = outputs('word generator', OUTS, .035, .07)
  const drive = () => { const on = live; return OUTS.reduce((changed, id, i) => outs.set(id, !on ? null : i === 8 ? clk : !!(data >> DATA[i] & 1)) || changed, false) }
  const at = (us: number, what: () => void) => { const mine = turn, then = whole(us); kit.after(Math.max(0, then - now), () => { if (mine !== turn) return; now = then; what(); kit.touch() }) }
  const flush = () => { due?.(); due = null }
  /** The clock goes LOW first and the row changes after it, both at the same moment. So a chip that works on the falling clock still reads the old row. */
  const change = (what: () => void) => { flush(); due = what; kit.after(0, () => { flush(); kit.touch() }) }
  const plan = () => { const each = 1e6 / hz; if (half) at(zero + (n + 1) * each, end); else at(zero + (n + .5) * each, () => { clk = half = true; plan() }) }
  const begin = () => {
    if (next >= rows.length) next = 0
    left--; busy = true; half = clk = false; const to = next++; change(() => { row = to; data = rows[to] }); plan()
  }
  const end = () => { if (left > 0) { n++; begin() } else busy = false }
  const go = (more: number) => { left = more; if (!busy && left > 0) { turn++; zero = now; n = 0; begin() } }
  /** Before the first row */
  const home = () => { turn++; busy = half = clk = false; left = next = 0; change(() => { row = -1; data = 0 }) }
  const clear = () => { turn++; busy = half = clk = false; left = next = data = 0; row = -1; due = null }
  const wake = () => { clear(); go(start === 'yes' ? Infinity : start === 'once' ? rows.length : 0) }
  return {
    build(k) {
      kit = k
      if (!made) { made = true; rows = rowsOf(k.prop('rows')); hz = clamp(+k.prop('hz') || 2, ROWS.slow, ROWS.fast); start = String(k.prop('repeat')) }
      outs.build(k); k.resistor('VCC', 'GND', 100_000); drive()
    },
    react() {
      const on = !outs.burned && power.ok(kit)
      if (on !== live) { live = on; now = whole(kit.us); if (on) wake(); else clear() }
      return drive()
    },
    tick(dt) { if (!outs.burned) power.tick(kit, dt); if (outs.burned || live) outs.tick(dt) },
    control(id) {
      now = whole(kit.us)
      if (id === 'hz') { const was = 1e6 / hz, place = busy ? (now - zero) / was - n : 0; hz = clamp(kit.control('hz') || 2, ROWS.slow, ROWS.fast); if (busy) { zero = now - place * 1e6 / hz; n = 0; turn++; plan() } return }
      if (id === 'rows') { rows = Array.from({ length: clamp(Math.round(kit.control('rows')), 1, ROWS.most) }, (_, i) => rows[i] ?? 0); if (row >= rows.length) home(); return }
      if (/^row\d+$/.test(id)) { const i = +id.slice(3); if (i < rows.length) { rows[i] = kit.control(id) & 255; if (i === row) { data = rows[i]; kit.touch() } } return }
      if (!live) return
      // A step that was asked for while another one is going on waits for its turn, so no clock is ever lost
      if (id === 'step') go(left === Infinity || !busy ? 1 : Math.min(ROWS.most, left + 1))
      else if (id === 'play') { next = 0; go(rows.length) } else if (id === 'repeat') go(Infinity); else if (id === 'stop') left = 0; else if (id === 'home') home()
    },
    read: () => ({ step: row + 1, data, clk, going: left === Infinity ? 2 : busy ? 1 : 0, on: live, broken: outs.burned || power.broken }),
    repair() { outs.repair(); power.repair(); kit.touch() },
  }
}
