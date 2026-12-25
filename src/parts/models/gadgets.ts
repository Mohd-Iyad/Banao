import type { Resistor, Source } from '../../sim/circuit/types'
import { PHONE } from '../gadgets'
import type { Branch, Kit, MakeModel } from './types'
import { powered } from './power-check'
import { rotor } from './rotor'

const COILS = [1, 2, 3, 4], COIL_OHMS = 50, OFF = 1e9
/** Steps for a full turn of the shaft, and the most it can do in a second */
const TURN = 2048, FASTEST = 600

/** Small geared motor (28BYJ-48) on its driver (ULN2003). The coils pull a magnet round, four steps for each round. */
export const stepper: MakeModel = () => {
  let kit: Kit, loads: Branch<Resistor>[] = []
  const on = [false, false, false, false], power = powered({ name: 'stepper motor', min: 4.3, max: 5.5, signals: COILS.map(n => `IN${n}`) }), shaft = rotor(() => kit.us, () => power.ok(kit), FASTEST)
  return {
    build(k) { kit = k; loads = COILS.map((n, i) => { k.resistor(`IN${n}`, 'GND', 10_000); return k.resistor('VCC', 'GND', on[i] ? COIL_OHMS : OFF) }) },
    react() {
      let more = 0, changed = false
      COILS.forEach((n, i) => { const v = kit.volts(`IN${n}`) - kit.volts('GND'), now = !power.broken && (on[i] ? v > 1.3 : v > 1.8); if (now === on[i]) return; on[i] = now; if (now) more++; loads[i].dev.ohms = now ? COIL_OHMS : OFF; changed = true })
      if (changed) shaft.pull(+on[0] - +on[2], +on[1] - +on[3], more); return changed
    },
    tick(dt) {
      power.tick(kit, dt); shaft.check()
      if (shaft.bad && power.ok(kit)) kit.trouble(shaft.bad === 'order' ? { kind: 'pins-swapped', level: 'warn', pin: 'IN2', symptom: 'The stepper motor hums, but does not turn.', explain: 'The coils switch on in the wrong order. In the code, put the pins in this order: IN1, IN3, IN2, IN4.' }
        : { kind: 'pins-swapped', level: 'warn', symptom: 'The stepper motor cannot keep up.', explain: 'The steps come too fast, so it misses some. Use a smaller number in setSpeed: 15 at most.' })
    },
    read() { shaft.move(); return { angle: shaft.at / TURN * 360 % 360, ...Object.fromEntries(COILS.map((n, i) => [`c${n}`, on[i] && power.ok(kit)])), broken: power.broken } },
    main: () => loads.find((_, i) => on[i]) ?? loads[0],
    repair() { power.repair(); kit.touch() },
  }
}

const BIT_US = 1e6 / 9600, LINE = 8
/** The usual Bluetooth module (HC-05), already joined to a phone. It talks at 9600 bits a second. */
export const bluetooth: MakeModel = () => {
  let kit: Kit, talk: Branch<Source>, state: Branch<Source>, high = false, busy = false, sending = false, live = false
  const power = powered({ name: 'Bluetooth module', min: 3.6, max: 6, signals: ['TXD', 'RXD'] }), rows = [''], queue: number[] = []; let fresh = false
  const hear = () => kit.volts('RXD') - kit.volts('GND') > 1.5
  function write(c: number) {
    if (c === 13) return; if (c === 10) { fresh = true; return }
    if (fresh || rows[rows.length - 1].length === LINE) { rows.push(''); if (rows.length > 2) rows.shift(); fresh = false }
    rows[rows.length - 1] += c >= 32 && c < 127 ? String.fromCharCode(c) : '█'
  }
  /** One byte is a LOW bit, 8 bits with the lowest first, and a HIGH bit. A line that just stays LOW says nothing. */
  function listen(bit: number, v: number) { kit.after(bit ? BIT_US : BIT_US * 1.5, () => { const x = hear(); if (bit < 8) return listen(bit + 1, v | +x << bit); busy = false; high = x; if (live && (x || v)) write(x ? v : 0) }) }
  function send() {
    const v = queue.shift(); if (v === undefined || !live) { sending = false; queue.length = 0; return } sending = true
    const bits = v << 1 | 0x600, go = (i: number) => { talk.dev.volts = bits >> i & 1 ? 3.3 : 0; kit.touch(); kit.after(BIT_US, () => i < 10 ? go(i + 1) : send()) }
    go(0)
  }
  return {
    build(k) { kit = k; k.resistor('VCC', 'GND', 125); k.resistor('EN', 'GND', 100_000); talk = k.source('TXD', 'GND', 3.3, 100); state = k.source('STATE', 'GND', 3.3, 1000); talk.dev.on = state.dev.on = live },
    control(id) { const k = PHONE.find(x => x.id === id); if (!k || !live || !kit.control(id)) return; queue.push(k.letter.charCodeAt(0)); if (!sending) send() },
    react() {
      const ok = power.ok(kit), changed = ok !== live
      if (changed) { live = ok; high = false; talk.dev.on = state.dev.on = ok; talk.dev.volts = 3.3; if (!ok) { rows.splice(0, 9, ''); fresh = false } }
      const now = hear(); if (high && !now && !busy && live && kit.used('RXD') && !kit.floating('RXD')) { busy = true; listen(0, 0) } if (!busy) high = now
      return changed
    },
    tick(dt) { power.tick(kit, dt) },
    read: () => ({ ...Object.fromEntries(PHONE.map(k => [k.id, !!kit.control(k.id)])), said: rows.map(r => r.padEnd(LINE)).join(''), on: live, broken: power.broken }),
    main: () => talk,
    repair() { power.repair(); kit.touch() },
  }
}
