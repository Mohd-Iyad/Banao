// The strong stepper motor with two coils, and the driver that moves it with one pulse for each step
import type { Resistor, Source } from '../../sim/circuit/types'
import type { Branch, Kit, MakeModel } from './types'
import { input } from './more-lights'
import { powered } from './power-check'
import { rotor } from './rotor'
import { amps, slow } from './say'

/** A motor for 12 V and 0.4 A. With less than this it is too weak to turn. */
const COIL_OHMS = 30, WEAK = 0.06, HOT = 0.75, STEPS = 200, FASTEST = 1500
export const nema: MakeModel = () => {
  let kit: Kit, a: Branch<Resistor>, b: Branch<Resistor>, was = [0, 0], broken = false, killer = 0
  const shaft = rotor(() => kit.us, () => !broken, FASTEST), heat = slow(2)
  return {
    build(k) { kit = k; a = k.resistor('A+', 'A-', broken ? 1e9 : COIL_OHMS); b = k.resistor('B+', 'B-', broken ? 1e9 : COIL_OHMS) },
    react() {
      const now = [a.amps, b.amps]; if (Math.abs(now[0] - was[0]) < .002 && Math.abs(now[1] - was[1]) < .002) return false
      was = now; if (Math.hypot(...now) < WEAK) shaft.pull(0, 0); else shaft.pull(now[0], now[1]); return false
    },
    tick(dt) {
      if (broken) return kit.trouble({ kind: 'burned', level: 'part', symptom: 'The big stepper motor burned out.', explain: `${amps(killer)} went through one coil. It is made for 0.4 A. Click Replace part, and use 12 V at most.` })
      const most = Math.max(Math.abs(a.meanAmps), Math.abs(b.meanAmps)); if (heat.add(most, dt) > HOT) { broken = true; killer = most; a.dev.ohms = b.dev.ohms = 1e9; kit.touch(); return }
      shaft.check()
      if (shaft.bad) kit.trouble(shaft.bad === 'order' ? { kind: 'pins-swapped', level: 'warn', pin: 'A+', symptom: 'The big stepper motor hums, but does not turn.', explain: 'Its wires are mixed up. A+ and A- belong to one half of the driver, and B+ and B- to the other half.' }
        : { kind: 'pins-swapped', level: 'warn', symptom: 'The big stepper motor cannot keep up.', explain: 'The steps come too fast, so it misses some. Wait longer between two steps.' })
    },
    read() { shaft.move(); return { angle: (shaft.at - .5) / STEPS * 360 % 360, broken } },
    main: () => Math.abs(b.frameAmps) > Math.abs(a.frameAmps) ? b : a,
    repair() { broken = false; heat.clear(); a.dev.ohms = b.dev.ohms = COIL_OHMS; kit.touch() },
  }
}

/** The small screw on the driver is set to this, as the motor above needs it */
const MOST = 0.4, OFF = 1e9, OUTS = ['1A', '1B', '2A', '2B'], MODES = ['MS1', 'MS2', 'MS3']
/** It goes round in 64 parts. A full step is 16 of them. */
const ROUND = 64, HOME = 8
export const a4988: MakeModel = () => {
  let kit: Kit, at = HOME, live = false, feed: Branch<Resistor>, outs: { up: Branch<Source>; down: Branch<Resistor> }[] = []
  const motor = powered({ name: 'step driver', min: 8, max: 35, plus: 'VMOT', from: 'the + of a battery of 9 to 12 V', signals: ['STEP', ...OUTS] }), chip = powered({ name: 'step driver', min: 3, max: 5.5, plus: 'VDD', signals: ['STEP', ...OUTS] })
  const step = input('STEP', 'VDD'), dir = input('DIR', 'VDD'), enable = input('ENABLE', 'VDD'), sleep = input('SLEEP', 'VDD'), reset = input('RESET', 'VDD'), ms = MODES.map(p => input(p, 'VDD'))
  /** Gives each coil its part of the current. The driver switches very fast to keep it there, so it takes less from the battery than the coil gets. */
  function drive(): boolean {
    let changed = false; const turn = at / ROUND * 2 * Math.PI, full = kit.volts('VMOT') - kit.volts('GND') - .3
    ;[Math.cos(turn), Math.sin(turn)].forEach((part, coil) => [0, 1].forEach(end => {
      const o = outs[coil * 2 + end], most = MOST * Math.abs(part), flows = live && most > .01, up = flows && part > 0 === !end, ohms = flows && !up ? .4 : OFF
      if (up && (Math.abs(o.up.dev.limit! - most) > 1e-6 || Math.abs(o.up.dev.volts - full) > .02)) { o.up.dev.limit = most; o.up.dev.volts = full; changed = true }
      if (o.up.dev.on !== up || o.down.dev.ohms !== ohms) { o.up.dev.on = up; o.down.dev.ohms = ohms; changed = true }
    }))
    return changed
  }
  return {
    build(k) {
      kit = k; feed = k.resistor('VMOT', 'GND', 5000); k.resistor('VDD', 'GND', 1000)
      for (const p of ['STEP', 'DIR', 'ENABLE', ...MODES]) k.resistor(p, 'GND', 100_000); k.resistor('SLEEP', 'VDD', 100_000); k.resistor('RESET', 'GND', 1e7)
      outs = OUTS.map(p => { const up = k.source(p, 'GND', 0, .3, MOST); up.dev.on = false; return { up, down: k.resistor(p, 'GND', OFF) } })
    },
    react() {
      const tick = step.look(kit); for (const q of [dir, enable, sleep, reset, ...ms]) q.look(kit)
      const ok = motor.ok(kit) && chip.ok(kit) && sleep.high; if (!ok || !reset.high) at = HOME
      else if (tick > 0) { const by = ms[2].high ? 1 : 16 >> +ms[0].high + 2 * +ms[1].high, from = by === 16 ? HOME : 0, n = (at - from) / by; at = (((dir.high ? Math.floor(n) + 1 : Math.ceil(n) - 1) * by + from) % ROUND + ROUND) % ROUND }
      live = ok && reset.high && !enable.high; return drive()
    },
    tick(dt) {
      motor.tick(kit, dt); if (!motor.broken) chip.tick(kit, dt)
      const v = kit.meanVolts('VMOT') - kit.meanVolts('GND'), watts = outs.reduce((s, o, i) => s + (o.up.dev.on ? -o.up.meanAmps * (kit.meanVolts(OUTS[i]) - kit.meanVolts('GND')) : 0), 0), ohms = v > 1 ? v * v / (v * v / 5000 + Math.max(0, watts)) : 5000
      if (Math.abs(ohms - feed.dev.ohms) > feed.dev.ohms * .05) { feed.dev.ohms = ohms; kit.touch() }
      if (motor.ok(kit) && chip.ok(kit) && !reset.high && kit.used('STEP')) kit.trouble({ kind: 'gate', level: 'warn', pin: 'RESET', symptom: 'The step driver does not move the motor.', explain: 'Its RESET is LOW, so it waits. Connect RESET to SLEEP, the pin beside it, or make it HIGH in the code.' })
    },
    read: () => ({ on: live, broken: motor.broken || chip.broken }),
    main: () => feed,
    repair() { motor.repair(); chip.repair(); at = HOME; kit.touch() },
  }
}
