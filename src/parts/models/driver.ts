import type { Resistor, Source } from '../../sim/circuit/types'
import type { Branch, Kit, MakeModel } from './types'
import { amps, slow, volts } from './say'

/** Motor driver with two halves. Each output is switched to the battery or to GND by a strong transistor. Its old kind of transistor keeps almost a volt for itself, so a motor gets about 2 V less than the battery gives. */
const KEEPS = { is: 1e-14, n: 1, rs: 0.05 }, CLOSED = 0.4, OPEN = 1e9, MOST_AMPS = 2
const SIDES = [{ on: 'ENA', pairs: [['IN1', 'OUT1'], ['IN2', 'OUT2']] }, { on: 'ENB', pairs: [['IN3', 'OUT3'], ['IN4', 'OUT4']] }] as const
export const l298n: MakeModel = () => {
  let kit: Kit, five: Branch<Source>, broken = false, killer = 0
  let outs: { input: string; enable: string; name: string; up: Branch<Resistor>; down: Branch<Resistor>; high: boolean; live: boolean }[] = []
  const heat = slow(0.5), v = (pin: string) => kit.volts(pin) - kit.volts('GND')
  const awake = () => !broken && v('12V') > 4.5 && v('5V') > 4
  return {
    build(k) {
      kit = k; five = k.source('5V', 'GND', 5, 0.5, 0.5); five.dev.on = false; k.resistor('12V', 'GND', 1500); outs = []
      for (const { on, pairs } of SIDES) {
        k.resistor(on, k.used(on) ? 'GND' : '5V', 20_000)
        for (const [input, name] of pairs) {
          k.resistor(input, 'GND', 20_000)
          const top = k.node(), low = k.node(); k.diode('12V', top, KEEPS); k.diode(name, low, KEEPS)
          outs.push({ input, enable: on, name, up: k.resistor(top, name, OPEN), down: k.resistor(low, 'GND', OPEN), high: false, live: false })
          k.diode(name, '12V', { is: 1e-9, n: 1.5, rs: 0.1 }); k.diode('GND', name, { is: 1e-9, n: 1.5, rs: 0.1 })
        }
      }
    },
    react() {
      let changed = false
      // Its own 5 V supply starts when the battery has enough
      const own = !broken && v('12V') > (five.dev.on ? 6.5 : 7); if (own !== five.dev.on) { five.dev.on = own; changed = true }
      const ok = awake()
      for (const o of outs) {
        const live = ok && v(o.enable) > (o.live ? 1.3 : 1.7), high = v(o.input) > (o.high ? 1.3 : 1.7); if (live === o.live && high === o.high) continue
        o.live = live; o.high = high; o.up.dev.ohms = live && high ? CLOSED : OPEN; o.down.dev.ohms = live && !high ? CLOSED : OPEN; changed = true
      }
      return changed
    },
    tick(dt) {
      if (broken) return kit.trouble({ kind: 'burned', level: 'part', symptom: 'The motor driver burned out.', explain: `${amps(killer)} went through it. It can take about 2 A. Click Replace part, and look for wires that touch.` })
      const most = Math.max(...outs.map(o => Math.max(Math.abs(o.up.meanAmps), Math.abs(o.down.meanAmps)))), battery = kit.meanVolts('12V') - kit.meanVolts('GND')
      if (heat.add(most, dt) > MOST_AMPS || battery > 36) { broken = true; killer = most; for (const o of outs) o.up.dev.ohms = o.down.dev.ohms = OPEN; five.dev.on = false; kit.touch(); return }
      if (outs.some(o => kit.used(o.name) || kit.used(o.input)) && !awake() && battery > -0.5) kit.trouble({ kind: 'unpowered', level: 'warn', pin: '12V', symptom: 'The motor driver does not work.', explain: battery < 0.5 ? 'It has no power for the motors. Connect 12V to the + of a battery and GND to its -.' : `It is only getting ${volts(battery)}. It needs a battery of 7 to 12 V.` })
      if (battery < -0.5) kit.trouble({ kind: 'reversed', level: 'part', pin: '12V', symptom: 'The motor driver does not work.', explain: 'Its battery is the wrong way round. Connect 12V to the + and GND to the -.' })
    },
    read: () => ({ on: awake(), broken }),
    main: () => outs.reduce<Branch<Resistor>>((a, o) => Math.abs(o.up.frameAmps) > Math.abs(a.frameAmps) ? o.up : a, outs[0].up),
    repair() { broken = false; heat.clear(); for (const o of outs) o.live = false; kit.touch() },
  }
}
